// Cliente da API DHIS2 do SISC. As credenciais ficam apenas no servidor.
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
dotenv.config({ path: path.join(raiz, 'credenciais.env'), quiet: true })

const BASE = (process.env.DB_HOST || '').replace(/\/+$/, '')
if (!BASE || !process.env.DB_USER || !process.env.DB_PASSWORD) {
  throw new Error('credenciais.env incompleto: defina DB_HOST, DB_USER e DB_PASSWORD.')
}
const AUTH =
  'Basic ' + Buffer.from(`${process.env.DB_USER}:${process.env.DB_PASSWORD}`).toString('base64')

const RAIZ_OU = 'LJX5GuypkKy' // MOÇAMBIQUE
const NOVO = 'Op_Lep_PatientType_New'

// Mapeamento dos dois programas de lepra existentes no SISC
export const PROGRAMAS = {
  trk: {
    id: 'fL5suJoAQ7o', // Registro de Lepra [TRK]
    stage: 'QVZPSAK5Rwh',
    classificacao: 'QVZPSAK5Rwh.ZfSwBJ2B6st',
    tipoCaso: 'QVZPSAK5Rwh.MfsMbJTYTNQ',
    deformidade: 'QVZPSAK5Rwh.XTf0jXZOOHY',
    sexo: 'OSAFRDZ9iTg', // atributo
    idade: 'DfvRVjawLxX', // atributo
  },
  evt: {
    id: 'zahRMerQV5h', // Registo de Lepra (eventos)
    stage: 'Po4lKEBp5PE',
    classificacao: 'Po4lKEBp5PE.ZfSwBJ2B6st',
    tipoCaso: 'Po4lKEBp5PE.MfsMbJTYTNQ',
    deformidade: 'Po4lKEBp5PE.XTf0jXZOOHY',
    sexo: 'Po4lKEBp5PE.IYu4V0Jfegt',
    idade: 'Po4lKEBp5PE.EmiGgc10kQO',
  },
}

const cache = new Map()
const TTL = 10 * 60 * 1000

export async function get(caminho, { cacheavel = true } = {}) {
  const url = `${BASE}/api/${caminho}`
  const hit = cacheavel && cache.get(url)
  if (hit && Date.now() - hit.t < TTL) return hit.v
  const res = await fetch(url, { headers: { Authorization: AUTH, Accept: 'application/json' } })
  if (!res.ok) {
    const corpo = await res.text().catch(() => '')
    const err = new Error(`SISC respondeu ${res.status}: ${corpo.slice(0, 300)}`)
    err.status = 502
    throw err
  }
  const v = await res.json()
  if (cacheavel) cache.set(url, { t: Date.now(), v })
  return v
}

export function limparCache() {
  cache.clear()
}

// nomes de províncias com a acentuação correcta (o DHIS2 guarda-os sem acentos)
const ACENTOS = { Zambezia: 'Zambézia', 'Maputo Provincia': 'Maputo Província' }

export function tituloOU(nome) {
  return titulo(nome)
}

function titulo(nome) {
  const t = nome
    .toLowerCase()
    .replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase())
    .replace(/\bDe\b|\bDo\b|\bDa\b/g, (m) => m.toLowerCase())
  return ACENTOS[t] || t
}

const SEXO = { M: 'M', F: 'F', MALE: 'M', FEMALE: 'F' }
const DEFORMIDADE = {
  ops_lepDesability_max_0: 0,
  ops_lepDesability_total_0: 0,
  ops_lepDesability_total_1: 1,
  ops_lepDesability_total_2: 2,
}
const CLASSIFICACAO = { Op_Lep_Classif_MB: 'MB', Op_Lep_Classif_PB: 'PB' }

/** Número de eventos de admissão (casos novos) por ano em cada programa. */
export async function contagemPorAno(anos) {
  const out = {}
  for (const [src, p] of Object.entries(PROGRAMAS)) {
    const q =
      `analytics/events/aggregate/${p.id}.json?dimension=pe:${anos.join(';')}` +
      `&filter=ou:${RAIZ_OU}&filter=${p.tipoCaso}:EQ:${NOVO}&stage=${p.stage}` +
      `&outputType=EVENT&skipMeta=true`
    const j = await get(q)
    for (const [ano, v] of j.rows || []) {
      out[ano] ??= { trk: 0, evt: 0 }
      out[ano][src] = Number(v)
    }
  }
  return out
}

export async function provincias() {
  const j = await get(
    `organisationUnits.json?paging=false&filter=level:eq:2&fields=id,name&order=name:asc`,
  )
  return j.organisationUnits.map((o) => ({ id: o.id, nome: titulo(o.name) }))
}

/**
 * Desvio (ms) entre a hora local do servidor DHIS2 e UTC. O DHIS2 devolve datas sem fuso;
 * subtrair este valor converte-as para UTC. Arredondado a 15 min; por omissão UTC+2 (Maputo).
 */
let desvioCache = null
export async function deslocamentoServidor() {
  if (desvioCache && Date.now() - desvioCache.t < TTL) return desvioCache.v
  const j = await get('system/info.json?fields=serverDate', { cacheavel: false })
  const t = Date.parse(String(j.serverDate || '').replace(/([+-]\d{2}:?\d{2}|Z)$/, '') + 'Z')
  const q = 15 * 60 * 1000
  const v = Number.isFinite(t) ? Math.round((t - Date.now()) / q) * q : 2 * 60 * 60 * 1000
  desvioCache = { t: Date.now(), v }
  return v
}

export async function infoSistema() {
  const j = await get('system/info.json', { cacheavel: false })
  // O DHIS2 devolve datas sem fuso horário, na hora local do servidor (Maputo, UTC+2).
  // Deduz-se o desvio comparando a hora do servidor com a hora actual (arredondado a 15 min)
  // e converte-se para ISO com fuso, para que nenhum navegador as interprete mal.
  const agora = Date.now()
  const semFuso = (s) =>
    s ? Date.parse(String(s).replace(/([+-]\d{2}:?\d{2}|Z)$/, '') + 'Z') : NaN
  const q = 15 * 60 * 1000
  const servidor = semFuso(j.serverDate)
  const desvio = Number.isFinite(servidor)
    ? Math.round((servidor - agora) / q) * q
    : 2 * 60 * 60 * 1000
  const iso = (s) => {
    const t = semFuso(s)
    return Number.isFinite(t) ? new Date(t - desvio).toISOString() : null
  }
  return {
    sistema: j.systemName,
    versao: j.version,
    ultimaActualizacaoAnalytics: iso(j.lastAnalyticsTableSuccess),
    dataServidor: iso(j.serverDate),
    verificadoEm: new Date(agora).toISOString(),
  }
}

/**
 * Casos novos agregados por mês × província × classificação × sexo × deformidade × idade.
 * Devolve linhas compactas (ver src/lib/lepra.js).
 */
export async function casosNovos(src, anos) {
  if (anos.length === 0) return []
  const p = PROGRAMAS[src]
  // períodos mensais (ex.: 202401…202412) para permitir a evolução mensal
  const meses = anos.flatMap((a) =>
    Array.from({ length: 12 }, (_, i) => `${a}${String(i + 1).padStart(2, '0')}`),
  )
  const q =
    `analytics/events/aggregate/${p.id}.json?dimension=pe:${meses.join(';')}` +
    `&dimension=ou:${RAIZ_OU};LEVEL-2` +
    `&dimension=${p.classificacao}&dimension=${p.sexo}&dimension=${p.deformidade}&dimension=${p.idade}` +
    `&filter=${p.tipoCaso}:EQ:${NOVO}&stage=${p.stage}&outputType=EVENT`
  const j = await get(q)
  const idx = Object.fromEntries(j.headers.map((h, i) => [h.name, i]))
  const col = (dim) => idx[dim.split('.').pop()]
  const items = j.metaData.items
  return (j.rows || []).map((r) => {
    const idade = r[col(p.idade)]
    return {
      y: r[idx.pe].slice(0, 4),
      m: Number(r[idx.pe].slice(4, 6)),
      p: titulo(items[r[idx.ou]]?.name || r[idx.ou]),
      c: CLASSIFICACAO[r[col(p.classificacao)]] ?? null,
      s: SEXO[r[col(p.sexo)]] ?? null,
      a: idade === '' || idade == null ? null : Number(idade),
      d: DEFORMIDADE[r[col(p.deformidade)]] ?? null,
      n: Number(r[idx.value]),
      src,
    }
  })
}

/**
 * Decide que programa usar para cada ano.
 *  auto – tracker quando tem dados nesse ano, caso contrário o programa de eventos
 *  trk / evt – apenas um programa
 *  ambos – soma dos dois (atenção: duplica casos, os eventos foram migrados para o tracker)
 */
export async function dados(anos, fonte = 'auto') {
  const contagem = await contagemPorAno(anos)
  const fontesPorAno = {}
  for (const a of anos) {
    const c = contagem[a] || { trk: 0, evt: 0 }
    if (fonte === 'trk') fontesPorAno[a] = ['trk']
    else if (fonte === 'evt') fontesPorAno[a] = ['evt']
    else if (fonte === 'ambos') fontesPorAno[a] = ['trk', 'evt']
    else fontesPorAno[a] = c.trk > 0 ? ['trk'] : c.evt > 0 ? ['evt'] : []
  }
  const pedidos = {}
  for (const [a, fs] of Object.entries(fontesPorAno))
    for (const f of fs) (pedidos[f] ??= []).push(a)
  const partes = await Promise.all(Object.entries(pedidos).map(([f, as]) => casosNovos(f, as)))
  return { rows: partes.flat(), fontesPorAno, contagem }
}
