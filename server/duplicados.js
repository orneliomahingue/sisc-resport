// Detecção de registos duplicados de casos novos de lepra no SISC.
//
// Tipos (do mais ao menos seguro):
//   confirmado – o mesmo paciente (TEI) tem mais de um registo de "caso novo";
//   provavel   – o mesmo NID na mesma unidade sanitária, com o mesmo sexo e idade (±1 ano),
//                em pacientes diferentes: o doente foi inscrito duas vezes;
//   possivel   – o mesmo nome, apelido e sexo no mesmo distrito, com idade (±1 ano): a confirmar;
//   nid        – o mesmo NID na mesma unidade sanitária, mas com sexo ou idade diferentes:
//                NID atribuído a mais de um doente (erro de identificação, não de contagem).
//
// Procura-se também no ano anterior ao período, para detectar doentes inscritos de novo no ano
// seguinte. Cada grupo é mostrado se pelo menos um registo pertencer aos anos seleccionados.
import { PROGRAMAS, deslocamentoServidor, get } from './dhis2.js'
import { caminhos, localizar, nomesProvDist } from './monitoria.js'
import { autoresDosEventos, supervisoresPorProvincia } from './incompletos.js'

const NOVO = 'Op_Lep_PatientType_New'
const RAIZ_OU = 'LJX5GuypkKy'
const ATR = { nid: 'xywMS0v80TB', nome: 'lAYaoOw89to', apelido: 'jDs6o4rTDyZ' }

export const TIPOS_DUPLICADO = {
  confirmado: {
    label: 'Duplicado confirmado',
    descricao: 'O mesmo paciente tem mais de um registo de caso novo.',
  },
  provavel: {
    label: 'Duplicado muito provável',
    descricao: 'Mesmo NID na mesma unidade sanitária, com o mesmo sexo e idade.',
  },
  possivel: {
    label: 'Possível duplicado',
    descricao: 'Mesmo nome, apelido e sexo no mesmo distrito, com a mesma idade.',
  },
  nid: {
    label: 'NID repetido',
    descricao: 'Mesmo NID na mesma unidade sanitária atribuído a doentes diferentes.',
  },
}
// tipos que fazem contar o mesmo doente mais de uma vez
const CONTAM_A_MAIS = ['confirmado', 'provavel', 'possivel']

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
const normNid = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\s+/g, '')
const iniciais = (nome, apelido) =>
  [nome, apelido]
    .map((x) => String(x || '').trim()[0])
    .filter(Boolean)
    .map((x) => `${x.toUpperCase()}.`)
    .join(' ')
const nomeCompleto = (nome, apelido) =>
  [nome, apelido]
    .map((x) =>
      String(x || '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join(' ')

/** Casos novos de um ano com os campos de identificação (consulta de eventos do analytics). */
async function casosDoAno(ano) {
  const p = PROGRAMAS.trk
  const dims = [p.sexo, p.idade, ATR.nid, ATR.nome, ATR.apelido]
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
    const c = {
      psi: col('psi'),
      tei: col('tei'),
      data: col('eventdate'),
      ou: col('ou'),
      us: col('ouname'),
      sexo: col(p.sexo),
      idade: col(p.idade),
      nid: col(ATR.nid),
      nome: col(ATR.nome),
      apelido: col(ATR.apelido),
    }
    for (const r of j.rows) {
      const idade = r[c.idade]
      out.push({
        ano,
        psi: r[c.psi],
        tei: r[c.tei],
        dataCaso: r[c.data] ? String(r[c.data]).slice(0, 10) : null,
        ou: r[c.ou],
        unidade: r[c.us] || '',
        sexo: r[c.sexo] || '',
        idade: idade === '' || idade == null ? null : Number(idade),
        nid: r[c.nid] || '',
        nome: r[c.nome] || '',
        apelido: r[c.apelido] || '',
      })
    }
    if (page >= (j.metaData?.pager?.pageCount || 1)) break
  }
  return out
}

/** Agrupa por chave e devolve só os grupos com mais de um paciente/registo. */
function agrupar(lista, chave) {
  const m = new Map()
  for (const x of lista) {
    const k = chave(x)
    if (!k) continue
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(x)
  }
  return [...m.values()].filter((g) => g.length > 1)
}
const mesmaPessoa = (g) => {
  const idades = g.map((x) => x.idade)
  if (idades.some((a) => a == null)) return false
  return Math.max(...idades) - Math.min(...idades) <= 1 && new Set(g.map((x) => x.sexo)).size === 1
}
const variosPacientes = (g) => new Set(g.map((x) => x.tei)).size > 1

export async function registosDuplicados({ anos, provincia = 'ALL' }) {
  const ordenados = [...anos].sort()
  const anoAnterior = String(Number(ordenados[0]) - 1)
  const anosBusca = [anoAnterior, ...ordenados]
  const [casos, nomes, desvio] = await Promise.all([
    Promise.all(anosBusca.map((a) => casosDoAno(a).catch(() => []))).then((x) => x.flat()),
    nomesProvDist(),
    deslocamentoServidor(),
  ])
  const paths = await caminhos([...new Set(casos.map((r) => r.ou))])
  for (const r of casos) Object.assign(r, localizar(paths[r.ou], nomes))

  // 1. confirmado: mesmo TEI
  const gConf = agrupar(casos, (x) => x.tei)
  const usados = new Set(gConf.flat().map((x) => x.psi))
  // 2. mesmo NID na mesma US (pacientes diferentes)
  const gNid = agrupar(
    casos.filter((x) => !usados.has(x.psi)),
    (x) => (x.nid ? `${x.ou}|${normNid(x.nid)}` : null),
  ).filter(variosPacientes)
  const gProv = gNid.filter(mesmaPessoa)
  const gNidErro = gNid.filter((g) => !mesmaPessoa(g))
  for (const x of gProv.flat()) usados.add(x.psi)
  // 3. possível: mesmo nome + apelido + sexo + distrito, idade ±1
  const gPoss = agrupar(
    casos.filter((x) => !usados.has(x.psi)),
    (x) =>
      x.nome && x.apelido && x.sexo
        ? `${norm(x.nome)}|${norm(x.apelido)}|${x.sexo}|${x.provincia}|${x.distrito}`
        : null,
  ).filter((g) => variosPacientes(g) && mesmaPessoa(g))

  const anosSel = new Set(ordenados)
  let grupos = [
    ...gConf.map((g) => ({ tipo: 'confirmado', g })),
    ...gProv.map((g) => ({ tipo: 'provavel', g })),
    ...gPoss.map((g) => ({ tipo: 'possivel', g })),
    ...gNidErro.map((g) => ({ tipo: 'nid', g })),
  ]
    .filter(({ g }) => g.some((x) => anosSel.has(x.ano)))
    .filter(({ g }) => provincia === 'ALL' || g.some((x) => x.provincia === provincia))

  // quem introduziu cada registo
  const autores = await autoresDosEventos(
    grupos.flatMap(({ g }) => g.map((x) => x.psi)),
    desvio,
  )

  grupos = grupos.map(({ tipo, g }, i) => {
    // o primeiro registo (data do caso, depois data de registo) é o original
    const registos = g
      .map((x) => ({
        id: x.psi,
        ano: x.ano,
        nid: x.nid,
        nomeCompleto: nomeCompleto(x.nome, x.apelido), // só para o ecrã
        iniciais: iniciais(x.nome, x.apelido), // para os ficheiros exportados (Word e CSV)
        sexo: x.sexo,
        idade: x.idade,
        dataCaso: x.dataCaso,
        provincia: x.provincia,
        distrito: x.distrito,
        unidade: x.unidade,
        foraDoPeriodo: !anosSel.has(x.ano),
        ...(autores.get(x.psi) || {
          username: '(desconhecido)',
          utilizador: '(desconhecido)',
          registadoEm: null,
        }),
      }))
      .sort(
        (a, b) =>
          String(a.dataCaso).localeCompare(String(b.dataCaso)) ||
          String(a.registadoEm).localeCompare(String(b.registadoEm)),
      )
    registos.forEach((r, k) => (r.original = k === 0))
    const ref = registos.find((r) => !r.foraDoPeriodo) || registos[0]
    return {
      id: `G${i + 1}`,
      tipo,
      provincia: ref.provincia,
      distrito: ref.distrito,
      // registos a mais (todos menos o original) dentro dos anos seleccionados
      aMais: CONTAM_A_MAIS.includes(tipo)
        ? registos.filter((r) => !r.original && !r.foraDoPeriodo).length
        : 0,
      registos,
    }
  })
  grupos.sort(
    (a, b) =>
      a.provincia.localeCompare(b.provincia, 'pt') ||
      Object.keys(TIPOS_DUPLICADO).indexOf(a.tipo) - Object.keys(TIPOS_DUPLICADO).indexOf(b.tipo) ||
      a.distrito.localeCompare(b.distrito, 'pt'),
  )
  grupos.forEach((g, i) => (g.id = `G${i + 1}`))

  // resumo
  const contagem = Object.fromEntries(
    Object.keys(TIPOS_DUPLICADO).map((t) => [t, grupos.filter((g) => g.tipo === t).length]),
  )
  const aMaisPorAno = Object.fromEntries(ordenados.map((a) => [a, { certo: 0, possivel: 0 }]))
  for (const g of grupos) {
    if (!CONTAM_A_MAIS.includes(g.tipo)) continue
    for (const r of g.registos) {
      if (r.original || r.foraDoPeriodo) continue
      aMaisPorAno[r.ano][g.tipo === 'possivel' ? 'possivel' : 'certo']++
    }
  }
  const provs = [...new Set(grupos.map((g) => g.provincia))]
  const supervisores = await supervisoresPorProvincia(nomes)
  return {
    anos: ordenados,
    anoAnterior,
    provincia,
    geradoEm: new Date().toISOString(),
    tipos: TIPOS_DUPLICADO,
    contagem,
    aMaisPorAno,
    grupos,
    supervisores: Object.fromEntries(provs.map((p) => [p, supervisores[p] || []])),
  }
}
