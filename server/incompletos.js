// Rastreio dos casos novos com dados incompletos (classificação, idade, sexo, grau de deformidade)
// ou com idade improvável: identifica o NID do paciente, a unidade sanitária, o distrito, a
// província e o utilizador que introduziu o registo, para o gestor de dados poder informar o
// supervisor provincial de lepra.
import { PROGRAMAS, deslocamentoServidor, get } from './dhis2.js'
import { GRUPO_SUPERVISORES, caminhos, localizar, lotes, nomesProvDist } from './monitoria.js'
import { IDADE_MAX_PLAUSIVEL, IDADE_MIN_PLAUSIVEL } from '../src/lib/lepra.js'

const NOVO = 'Op_Lep_PatientType_New'
const RAIZ_OU = 'LJX5GuypkKy'
const ATR_NID = 'xywMS0v80TB' // atributo "NID" do programa de lepra (tracker)
const ATR_NOME = 'lAYaoOw89to' // atributo "Nome"
const ATR_APELIDO = 'jDs6o4rTDyZ' // atributo "Apelido"

export const PROBLEMAS = {
  classificacao: 'Sem classificação MB/PB',
  idade: 'Sem idade',
  sexo: 'Sem sexo',
  deformidade: 'Sem grau de deformidade',
  idadeImprovavel: 'Idade improvável',
}

/** Casos novos de um ano, com os campos avaliados e o NID (consulta de eventos do analytics). */
async function casosDoAno(ano) {
  const p = PROGRAMAS.trk
  const dims = [p.classificacao, p.sexo, p.idade, p.deformidade, ATR_NID, ATR_NOME, ATR_APELIDO]
  const base =
    `analytics/events/query/${p.id}.json?stage=${p.stage}&dimension=pe:${ano}&dimension=ou:${RAIZ_OU}` +
    `&dimension=${p.tipoCaso}:EQ:${NOVO}` +
    dims.map((d) => `&dimension=${d}`).join('') +
    '&pageSize=5000'
  const out = []
  for (let page = 1; ; page++) {
    const j = await get(`${base}&page=${page}`)
    const h = j.headers.map((x) => x.name)
    const col = (id) => h.indexOf(id.split('.').pop())
    const c = Object.fromEntries(
      Object.entries({
        psi: 'psi',
        data: 'eventdate',
        ou: 'ou',
        us: 'ouname',
        classificacao: p.classificacao,
        sexo: p.sexo,
        idade: p.idade,
        deformidade: p.deformidade,
        nid: ATR_NID,
        nome: ATR_NOME,
        apelido: ATR_APELIDO,
      }).map(([k, id]) => [k, col(id)]),
    )
    for (const r of j.rows)
      out.push(Object.fromEntries(Object.entries(c).map(([k, i]) => [k, r[i]])))
    if (page >= (j.metaData?.pager?.pageCount || 1)) break
  }
  return out.map((r) => ({ ...r, ano }))
}

/** Problemas de qualidade de um caso (lista de chaves de PROBLEMAS). */
function problemasDe(r) {
  const out = []
  if (!r.classificacao) out.push('classificacao')
  if (r.idade === '' || r.idade == null) out.push('idade')
  else {
    const a = Number(r.idade)
    if (a < IDADE_MIN_PLAUSIVEL || a >= IDADE_MAX_PLAUSIVEL) out.push('idadeImprovavel')
  }
  if (!r.sexo) out.push('sexo')
  if (!r.deformidade) out.push('deformidade')
  return out
}

const nomeUser = (i) => (i ? `${i.firstName || ''} ${i.surname || ''}`.trim() : '')

/** Supervisores provinciais de lepra activos, agrupados por província. */
export async function supervisoresPorProvincia(nomes) {
  const grupo = await get(
    `users.json?filter=userGroups.id:eq:${GRUPO_SUPERVISORES}&paging=false` +
      '&fields=firstName,surname,phoneNumber,userCredentials[username,disabled],organisationUnits[path]',
  )
  const supervisores = {}
  for (const u of grupo.users || []) {
    if (u.userCredentials?.disabled) continue
    const provs = new Set(
      (u.organisationUnits || []).map(
        (o) => localizar(o.path.split('/').filter(Boolean), nomes).provincia,
      ),
    )
    for (const pv of provs) {
      if (pv === '—') continue
      ;(supervisores[pv] ||= []).push({
        nome: nomeUser(u) || u.userCredentials?.username,
        username: u.userCredentials?.username,
        telefone: u.phoneNumber || '',
      })
    }
  }
  return supervisores
}

/** Quem criou cada evento (sem cache: dados de rastreio sempre actuais). */
export async function autoresDosEventos(ids, desvio) {
  const paraISO = (s) => {
    if (!s) return null
    const t = Date.parse(String(s).replace(/([+-]\d{2}:?\d{2}|Z)$/, '') + 'Z')
    return Number.isFinite(t) ? new Date(t - desvio).toISOString() : null
  }
  const out = new Map()
  for (const l of lotes(ids, 100)) {
    const j = await get(
      `events.json?event=${l.join(';')}&skipPaging=true` +
        '&fields=event,created,storedBy,createdByUserInfo[username,firstName,surname]',
      { cacheavel: false },
    )
    for (const e of j.events || []) {
      const c = e.createdByUserInfo
      out.set(e.event, {
        username: c?.username || e.storedBy || '(desconhecido)',
        utilizador: nomeUser(c) || c?.username || e.storedBy || '(desconhecido)',
        registadoEm: paraISO(e.created),
      })
    }
  }
  return out
}

export async function registosIncompletos({ anos, provincia = 'ALL' }) {
  const [casos, nomes, desvio] = await Promise.all([
    Promise.all(anos.map(casosDoAno)).then((x) => x.flat()),
    nomesProvDist(),
    deslocamentoServidor(),
  ])
  const paraISO = (s) => {
    if (!s) return null
    const t = Date.parse(String(s).replace(/([+-]\d{2}:?\d{2}|Z)$/, '') + 'Z')
    return Number.isFinite(t) ? new Date(t - desvio).toISOString() : null
  }

  const comProblema = casos
    .map((r) => ({ ...r, problemas: problemasDe(r) }))
    .filter((r) => r.problemas.length)

  // localização (província / distrito)
  const paths = await caminhos([...new Set(comProblema.map((r) => r.ou))])
  const sel = comProblema
    .map((r) => ({ ...r, ...localizar(paths[r.ou], nomes) }))
    .filter((r) => provincia === 'ALL' || r.provincia === provincia)

  // quem introduziu cada registo (sem cache: dados de rastreio sempre actuais)
  const eventos = new Map()
  for (const l of lotes(
    sel.map((r) => r.psi),
    100,
  )) {
    const j = await get(
      `events.json?event=${l.join(';')}&skipPaging=true` +
        '&fields=event,created,lastUpdated,storedBy,createdByUserInfo[username,firstName,surname],' +
        'lastUpdatedByUserInfo[username,firstName,surname]',
      { cacheavel: false },
    )
    for (const e of j.events || []) eventos.set(e.event, e)
  }
  const nomeDe = (i) => (i ? `${i.firstName || ''} ${i.surname || ''}`.trim() : '')

  const supervisores = await supervisoresPorProvincia(nomes)

  const registos = sel
    .map((r) => {
      const e = eventos.get(r.psi)
      const criador = e?.createdByUserInfo
      return {
        id: r.psi,
        ano: r.ano,
        nid: r.nid || '',
        paciente: [r.nome, r.apelido]
          .map((x) => String(x || '').trim())
          .filter(Boolean)
          .join(' '),
        dataCaso: r.data ? String(r.data).slice(0, 10) : null,
        provincia: r.provincia,
        distrito: r.distrito,
        unidade: r.us || '',
        problemas: r.problemas,
        idade: r.idade === '' ? null : Number(r.idade),
        username: criador?.username || e?.storedBy || '(desconhecido)',
        utilizador: nomeDe(criador) || criador?.username || e?.storedBy || '(desconhecido)',
        registadoEm: paraISO(e?.created),
        alteradoEm: paraISO(e?.lastUpdated),
      }
    })
    .sort(
      (a, b) =>
        a.provincia.localeCompare(b.provincia, 'pt') ||
        a.distrito.localeCompare(b.distrito, 'pt') ||
        String(b.dataCaso).localeCompare(String(a.dataCaso)),
    )

  const contagem = Object.fromEntries(Object.keys(PROBLEMAS).map((k) => [k, 0]))
  for (const r of registos) for (const k of r.problemas) contagem[k]++
  const provs = [...new Set(registos.map((r) => r.provincia))]
  return {
    anos,
    provincia,
    geradoEm: new Date().toISOString(),
    problemas: PROBLEMAS,
    contagem,
    registos,
    supervisores: Object.fromEntries(provs.map((p) => [p, supervisores[p] || []])),
  }
}
