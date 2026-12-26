// Monitoria do registo de casos de lepra no SISC: quem introduziu os casos (por província e
// distrito) e quando os utilizadores acederam ao sistema pela última vez.
import { PROGRAMAS, deslocamentoServidor, get, tituloOU } from './dhis2.js'

const NOVO = 'Op_Lep_PatientType_New'
const RAIZ_OU = 'LJX5GuypkKy'
// Grupo de utilizadores dos supervisores de lepra (incluídos mesmo sem registos no período)
export const GRUPO_SUPERVISORES = 'j5VIdHzZafz' // LEPRA Supervisores - Nivel provincial
export const DIAS_INACTIVO = 30

export const lotes = (lista, n) =>
  Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n))

/** Registos de admissão do tracker (todas as categorias de doente) com data do caso nos anos. */
async function eventosDoAno(ano) {
  const p = PROGRAMAS.trk
  const tipo = p.tipoCaso.split('.').pop()
  const j = await get(
    `events.json?program=${p.id}&programStage=${p.stage}&orgUnit=${RAIZ_OU}&ouMode=DESCENDANTS` +
      `&startDate=${ano}-01-01&endDate=${ano}-12-31&skipPaging=true` +
      `&fields=orgUnit,created,storedBy,createdByUserInfo[username,firstName,surname],` +
      `dataValues[dataElement,value]`,
  )
  return (j.events || []).map((e) => ({
    ou: e.orgUnit,
    criado: e.created,
    user: e.createdByUserInfo?.username || e.storedBy || '(desconhecido)',
    nome: e.createdByUserInfo
      ? `${e.createdByUserInfo.firstName || ''} ${e.createdByUserInfo.surname || ''}`.trim()
      : '',
    novo: e.dataValues?.some((v) => v.dataElement === tipo && v.value === NOVO) || false,
  }))
}

/** Províncias (nível 2) e distritos (nível 3): id → nome. */
export async function nomesProvDist() {
  const j = await get(
    'organisationUnits.json?filter=level:in:[2,3]&fields=id,name,level&paging=false',
  )
  const m = {}
  for (const o of j.organisationUnits) m[o.id] = { nome: tituloOU(o.name), nivel: o.level }
  return m
}

/** Caminho (path) das unidades organizacionais, em lotes. */
export async function caminhos(ids) {
  const out = {}
  for (const l of lotes(ids, 150)) {
    const j = await get(
      `organisationUnits.json?filter=id:in:[${l.join(',')}]&fields=id,path&paging=false`,
    )
    for (const o of j.organisationUnits) out[o.id] = o.path.split('/').filter(Boolean)
  }
  return out
}

/** Localização (província / distrito) a partir de um path. */
export function localizar(path, nomes) {
  // path: /MOÇAMBIQUE/PROVÍNCIA/DISTRITO/US/COMUNIDADE
  return {
    provincia: nomes[path?.[1]]?.nome || '—',
    distrito: nomes[path?.[2]]?.nome || '—',
  }
}

const CAMPOS_USER =
  'id,firstName,surname,userCredentials[username,lastLogin,disabled],' +
  'organisationUnits[id,level,path],userGroups[id]'

export async function monitoria({ anos, provincia = 'ALL' }) {
  const [eventos, nomes, desvio] = await Promise.all([
    Promise.all(anos.map(eventosDoAno)).then((x) => x.flat()),
    nomesProvDist(),
    deslocamentoServidor(),
  ])
  const paraISO = (s) => {
    if (!s) return null
    const t = Date.parse(String(s).replace(/([+-]\d{2}:?\d{2}|Z)$/, '') + 'Z')
    return Number.isFinite(t) ? new Date(t - desvio).toISOString() : null
  }

  // localização dos registos
  const ous = [...new Set(eventos.map((e) => e.ou))]
  const paths = await caminhos(ous)

  // agregação: província × distrito × utilizador
  const chave = (a, b, c) => `${a}\u0000${b}\u0000${c}`
  const agg = new Map()
  const porUser = new Map()
  for (const e of eventos) {
    const loc = localizar(paths[e.ou], nomes)
    if (provincia !== 'ALL' && loc.provincia !== provincia) continue
    const k = chave(loc.provincia, loc.distrito, e.user)
    const a = agg.get(k) || {
      provincia: loc.provincia,
      distrito: loc.distrito,
      username: e.user,
      total: 0,
      novos: 0,
      ultimoRegisto: null,
    }
    a.total++
    if (e.novo) a.novos++
    const criado = paraISO(e.criado)
    if (criado && (!a.ultimoRegisto || criado > a.ultimoRegisto)) a.ultimoRegisto = criado
    agg.set(k, a)
    const u = porUser.get(e.user) || { nome: e.nome, total: 0, novos: 0, ultimoRegisto: null }
    u.total++
    if (e.novo) u.novos++
    if (criado && (!u.ultimoRegisto || criado > u.ultimoRegisto)) u.ultimoRegisto = criado
    porUser.set(e.user, u)
  }

  // utilizadores: os que registaram casos + supervisores de lepra (mesmo sem registos)
  const grupo = await get(
    `users.json?filter=userGroups.id:eq:${GRUPO_SUPERVISORES}&paging=false&fields=${CAMPOS_USER}`,
  )
  const users = new Map(grupo.users.map((u) => [u.userCredentials?.username, u]))
  const emFalta = [...porUser.keys()].filter((u) => !users.has(u) && !u.startsWith('('))
  for (const l of lotes(emFalta, 80)) {
    const j = await get(
      `users.json?filter=userCredentials.username:in:[${l.join(',')}]&paging=false&fields=${CAMPOS_USER}`,
    )
    for (const u of j.users) users.set(u.userCredentials?.username, u)
  }

  // localização atribuída a cada utilizador (primeira unidade com província)
  const agora = Date.now()
  const utilizadores = []
  for (const username of new Set([...users.keys(), ...porUser.keys()])) {
    const u = users.get(username)
    const reg = porUser.get(username)
    const ouUser = (u?.organisationUnits || []).sort((a, b) => a.level - b.level)
    const loc = ouUser.length ? localizar(ouUser[0].path.split('/').filter(Boolean), nomes) : null
    const provsUser = [
      ...new Set(ouUser.map((o) => localizar(o.path.split('/').filter(Boolean), nomes).provincia)),
    ]
    // âmbito provincial: só utilizadores dessa província ou com registos nela
    if (provincia !== 'ALL' && !reg && !provsUser.includes(provincia)) continue
    const ultimoAcesso = paraISO(u?.userCredentials?.lastLogin)
    const dias = ultimoAcesso ? Math.floor((agora - Date.parse(ultimoAcesso)) / 86400000) : null
    utilizadores.push({
      username,
      nome: (u ? `${u.firstName || ''} ${u.surname || ''}`.trim() : reg?.nome) || username,
      provincia: loc?.provincia || '—',
      distrito: ouUser[0]?.level >= 3 ? loc.distrito : '—',
      nivel:
        ouUser[0]?.level === 2
          ? 'Provincial'
          : ouUser[0]?.level >= 3
            ? 'Distrital'
            : ouUser[0]?.level === 1
              ? 'Nacional'
              : '—',
      supervisorLepra: (u?.userGroups || []).some((g) => g.id === GRUPO_SUPERVISORES),
      desactivado: !!u?.userCredentials?.disabled,
      encontrado: !!u,
      ultimoAcesso,
      dias,
      inactivo: dias == null || dias > DIAS_INACTIVO,
      total: reg?.total || 0,
      novos: reg?.novos || 0,
      ultimoRegisto: reg?.ultimoRegisto || null,
    })
  }
  utilizadores.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt'))

  const linhas = [...agg.values()]
    .map((l) => ({
      ...l,
      nome: utilizadores.find((u) => u.username === l.username)?.nome || l.username,
    }))
    .sort(
      (a, b) =>
        a.provincia.localeCompare(b.provincia, 'pt') ||
        a.distrito.localeCompare(b.distrito, 'pt') ||
        b.total - a.total,
    )

  const total = linhas.reduce((s, l) => s + l.total, 0)
  const novos = linhas.reduce((s, l) => s + l.novos, 0)
  return {
    anos,
    provincia,
    geradoEm: new Date(agora).toISOString(),
    diasInactivo: DIAS_INACTIVO,
    totais: {
      registos: total,
      novos,
      utilizadores: utilizadores.length,
      comRegistos: utilizadores.filter((u) => u.total > 0).length,
      supervisores: utilizadores.filter((u) => u.supervisorLepra).length,
      inactivos: utilizadores.filter((u) => u.inactivo && !u.desactivado).length,
      nuncaAcederam: utilizadores.filter((u) => !u.ultimoAcesso).length,
      desactivados: utilizadores.filter((u) => u.desactivado).length,
    },
    linhas,
    utilizadores,
  }
}
