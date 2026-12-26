// Autenticação com as contas do SISC (DHIS2).
//
// O utilizador entra com o nome de utilizador e a palavra-passe do SISC. O servidor confirma-os
// directamente no SISC (GET /api/me com as credenciais do utilizador) e NÃO guarda a
// palavra-passe: cria apenas uma sessão assinada (cookie HttpOnly) com o nome, o âmbito
// (nacional ou as províncias do utilizador) e a validade.
//
// Os dados continuam a ser lidos com a conta de serviço do credenciais.env; a sessão serve
// para controlar quem entra e que províncias pode ver.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROGRAMAS, provincias } from './dhis2.js'

const BASE = (process.env.DB_HOST || '').replace(/\/+$/, '')
const COOKIE = 'sisc_sessao'
const DURACAO = 8 * 60 * 60 * 1000 // 8 horas (renovada com o uso)
const MAX_FALHAS = 5 // tentativas falhadas por utilizador…
const MAX_FALHAS_IP = 20 // …e por endereço IP (vários colegas podem partilhar o mesmo IP)
const JANELA_FALHAS = 5 * 60 * 1000 // …em 5 minutos (e bloqueio até 5 min)

// ---------------------------------------------------------------------------
// Segredo das sessões: SESSAO_SEGREDO no ambiente, ou um ficheiro local gerado uma vez
// (fora do git), para as sessões sobreviverem a reinícios do servidor.
// ---------------------------------------------------------------------------
function lerSegredo() {
  if (process.env.SESSAO_SEGREDO && process.env.SESSAO_SEGREDO.length >= 32) {
    return process.env.SESSAO_SEGREDO
  }
  const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '.sessao-segredo')
  try {
    const s = fs.readFileSync(f, 'utf8').trim()
    if (s.length >= 32) return s
  } catch {
    /* ainda não existe */
  }
  const s = crypto.randomBytes(48).toString('base64url')
  fs.writeFileSync(f, s, { mode: 0o600 })
  return s
}
const SEGREDO = lerSegredo()

const assinar = (dados) => crypto.createHmac('sha256', SEGREDO).update(dados).digest('base64url')

function criarToken(sessao) {
  const corpo = Buffer.from(JSON.stringify(sessao)).toString('base64url')
  return `${corpo}.${assinar(corpo)}`
}

function lerToken(token) {
  const [corpo, assinatura] = String(token || '').split('.')
  if (!corpo || !assinatura) return null
  const esperado = assinar(corpo)
  const a = Buffer.from(assinatura)
  const b = Buffer.from(esperado)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const s = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'))
    return s.exp > Date.now() ? s : null
  } catch {
    return null
  }
}

function lerCookie(req, nome) {
  for (const parte of String(req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=')
    if (i > 0 && parte.slice(0, i).trim() === nome)
      return decodeURIComponent(parte.slice(i + 1).trim())
  }
  return null
}

const seguro = (req) => req.secure || req.headers['x-forwarded-proto'] === 'https'

function gravarCookie(req, res, sessao) {
  const partes = [
    `${COOKIE}=${encodeURIComponent(criarToken(sessao))}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.floor((sessao.exp - Date.now()) / 1000)}`,
  ]
  if (seguro(req)) partes.push('Secure')
  res.setHeader('Set-Cookie', partes.join('; '))
}

function apagarCookie(req, res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${seguro(req) ? '; Secure' : ''}`,
  )
}

// ---------------------------------------------------------------------------
// Limite de tentativas falhadas (protege as contas do SISC contra adivinhação)
// ---------------------------------------------------------------------------
const falhas = new Map()
function bloqueado(chave) {
  const f = falhas.get(chave)
  if (!f) return 0
  if (Date.now() - f.inicio > JANELA_FALHAS) {
    falhas.delete(chave)
    return 0
  }
  const limite = chave.startsWith('ip:') ? MAX_FALHAS_IP : MAX_FALHAS
  return f.n >= limite ? Math.ceil((f.inicio + JANELA_FALHAS - Date.now()) / 60000) : 0
}
function registarFalha(chave) {
  const f = falhas.get(chave)
  if (!f || Date.now() - f.inicio > JANELA_FALHAS) falhas.set(chave, { n: 1, inicio: Date.now() })
  else f.n++
}

// ---------------------------------------------------------------------------
// Login no SISC
// ---------------------------------------------------------------------------
class ErroAuth extends Error {
  constructor(msg, status = 401) {
    super(msg)
    this.status = status
  }
}

async function validarNoSisc(username, password) {
  const auth = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64')
  let r
  try {
    r = await fetch(
      `${BASE}/api/me.json?fields=id,username,firstName,surname,authorities,programs,` +
        'userCredentials[username,disabled],organisationUnits[id,level,path,name]',
      { headers: { Authorization: auth, Accept: 'application/json' }, redirect: 'manual' },
    )
  } catch {
    throw new ErroAuth(
      'Não foi possível contactar o SISC. Tente novamente dentro de instantes.',
      503,
    )
  }
  if (r.status === 401 || r.status === 302) {
    throw new ErroAuth('Nome de utilizador ou palavra-passe incorrectos.')
  }
  if (!r.ok) throw new ErroAuth(`O SISC respondeu com erro (${r.status}).`, 502)
  const me = await r.json().catch(() => null)
  if (!me?.id) throw new ErroAuth('Nome de utilizador ou palavra-passe incorrectos.')
  return me
}

/** Âmbito geográfico: null = nacional; senão a lista de províncias do utilizador. */
async function ambitoDe(me) {
  const ous = me.organisationUnits || []
  if (ous.some((o) => o.level === 1)) return null
  const provs = await provincias()
  const porId = Object.fromEntries(provs.map((p) => [p.id, p.nome]))
  const nomes = new Set()
  for (const o of ous) {
    const ids = String(o.path || '')
      .split('/')
      .filter(Boolean)
    if (porId[ids[1]]) nomes.add(porId[ids[1]])
  }
  return [...nomes].sort((a, b) => a.localeCompare(b, 'pt'))
}

export async function entrar(req, res) {
  const username = String(req.body?.username || '')
    .trim()
    .slice(0, 100)
  const password = String(req.body?.password || '').slice(0, 200)
  if (!username || !password) {
    return res.status(400).json({ erro: 'Indique o nome de utilizador e a palavra-passe.' })
  }
  const chave = username.toLowerCase()
  const minutos = bloqueado(chave) || bloqueado(`ip:${req.ip}`)
  if (minutos) {
    return res.status(429).json({
      erro: `Demasiadas tentativas falhadas. Aguarde ${minutos} min antes de tentar de novo.`,
      minutos,
    })
  }
  try {
    const me = await validarNoSisc(username, password)
    const superUser = (me.authorities || []).includes('ALL')
    if (!superUser && !(me.programs || []).includes(PROGRAMAS.trk.id)) {
      throw new ErroAuth(
        'A sua conta do SISC não tem acesso ao programa de lepra. Contacte o gestor de dados.',
        403,
      )
    }
    const ambito = await ambitoDe(me)
    if (ambito && ambito.length === 0) {
      throw new ErroAuth(
        'A sua conta do SISC não está associada a nenhuma província. Contacte o gestor de dados.',
        403,
      )
    }
    falhas.delete(chave)
    const sessao = {
      u: me.userCredentials?.username || me.username || username,
      n: `${me.firstName || ''} ${me.surname || ''}`.trim() || username,
      p: ambito, // null = nacional
      exp: Date.now() + DURACAO,
    }
    gravarCookie(req, res, sessao)
    console.log(`[auth] entrada: ${sessao.u} (${ambito ? ambito.join(', ') : 'nacional'})`)
    res.json({ utilizador: publico(sessao) })
  } catch (e) {
    if (e.status === 401) {
      registarFalha(chave)
      registarFalha(`ip:${req.ip}`)
    }
    if (!(e instanceof ErroAuth)) console.error(e)
    const corpo = { erro: e.message }
    if (e.status === 401) corpo.restantes = Math.max(0, MAX_FALHAS - (falhas.get(chave)?.n || 0))
    res.status(e.status || 500).json(corpo)
  }
}

export function sair(req, res) {
  apagarCookie(req, res)
  res.json({ ok: true })
}

const publico = (s) => ({
  username: s.u,
  nome: s.n,
  nacional: !s.p,
  provincias: s.p || [],
  expira: new Date(s.exp).toISOString(),
})

export function sessaoActual(req, res) {
  if (!req.sessao) return res.status(401).json({ erro: 'Sessão não iniciada.' })
  res.json({ utilizador: publico(req.sessao) })
}

/** Middleware: lê a sessão; renova-a quando passou metade da validade. */
export function lerSessao(req, res, next) {
  const s = lerToken(lerCookie(req, COOKIE))
  if (s) {
    req.sessao = s
    if (s.exp - Date.now() < DURACAO / 2) {
      s.exp = Date.now() + DURACAO
      gravarCookie(req, res, s)
    }
  }
  next()
}

/** Middleware: exige sessão válida. */
export function exigirSessao(req, res, next) {
  if (!req.sessao) {
    return res.status(401).json({ erro: 'Sessão expirada ou não iniciada. Entre de novo.' })
  }
  next()
}

/**
 * Província efectiva de um pedido, respeitando o âmbito do utilizador: um utilizador
 * provincial nunca vê "Nacional" nem outras províncias.
 */
export function provinciaPermitida(req, pedida) {
  const permitidas = req.sessao?.p
  if (!permitidas) return pedida
  return permitidas.includes(pedida) ? pedida : permitidas[0]
}

/** Províncias que o utilizador pode ver (null = todas). */
export const provinciasPermitidas = (req) => req.sessao?.p || null
