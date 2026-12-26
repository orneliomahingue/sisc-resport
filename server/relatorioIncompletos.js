// Relatório (Word) de rastreio dos casos novos de lepra com dados incompletos no SISC:
// NID do paciente, local, campos a corrigir e utilizador que introduziu o registo, por
// província, com os supervisores provinciais a quem comunicar.
import { BorderStyle, PageBreak, Paragraph, TextRun } from 'docx'
import {
  AZUL,
  cabecalhoCapa,
  centrado,
  corpo,
  h1,
  h2,
  legendaTabela,
  marcador,
  montarDocumento,
  notaFonte,
  numerado,
  quadroNumeros,
  tabela,
} from './relatorio.js'
import {
  IDADE_MAX_PLAUSIVEL,
  IDADE_MIN_PLAUSIVEL,
  fmtNum,
  intervaloAnos,
} from '../src/lib/lepra.js'

const FUSO = 'Africa/Maputo'
const VERMELHO = 'C00000'
const LARANJA = 'C55A11'

const dataPT = (iso) =>
  iso
    ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('pt-PT', {
        timeZone: FUSO,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—'
const plural = (n, um, varios) => `${fmtNum(n)} ${n === 1 ? um : varios}`

/** Aplica o filtro de problema e a pesquisa do ecrã (a lista do Word = a lista visível). */
export function filtrarIncompletos(registos, { problema = 'todos', busca = '' } = {}) {
  const q = String(busca || '')
    .trim()
    .toLowerCase()
    .slice(0, 100)
  return registos.filter(
    (r) =>
      (problema === 'todos' || r.problemas.includes(problema)) &&
      (!q ||
        [r.nid, r.utilizador, r.username, r.distrito, r.unidade, r.provincia]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  )
}

export async function gerarRelatorioIncompletos(
  d,
  { ambito, elaboradoPor, problema = 'todos', busca = '' },
) {
  const periodo = intervaloAnos(d.anos)
  const P = d.problemas
  const registos = filtrarIncompletos(d.registos, { problema, busca })
  const rotulo = (k, r) => (k === 'idadeImprovavel' ? `Idade improvável (${r.idade})` : P[k])
  const agora = new Date()
  const hoje = agora.toLocaleDateString('pt-PT', {
    timeZone: FUSO,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const mesAno = agora.toLocaleDateString('pt-PT', {
    timeZone: FUSO,
    month: 'long',
    year: 'numeric',
  })

  // agrupamentos
  const porProv = new Map()
  for (const r of registos) {
    if (!porProv.has(r.provincia)) porProv.set(r.provincia, [])
    porProv.get(r.provincia).push(r)
  }
  const provs = [...porProv.keys()]
  const conta = (rs, k) => rs.filter((r) => r.problemas.includes(k)).length
  const distritos = new Set(registos.map((r) => `${r.provincia}|${r.distrito}`))
  const porUser = new Map()
  for (const r of registos) {
    const u = porUser.get(r.username) || {
      nome: r.utilizador,
      username: r.username,
      provincias: new Set(),
      distritos: new Set(),
      n: 0,
    }
    u.n++
    u.provincias.add(r.provincia)
    u.distritos.add(r.distrito)
    porUser.set(r.username, u)
  }
  const users = [...porUser.values()].sort(
    (a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt'),
  )
  const filtroTexto = [
    problema !== 'todos' ? `apenas “${P[problema]}”` : '',
    busca ? `pesquisa “${String(busca).slice(0, 60)}”` : '',
  ]
    .filter(Boolean)
    .join('; ')

  const c = []
  let nT = 0

  // ======================= 1. SUMÁRIO =======================
  c.push(h1('1. Sumário'))
  c.push(
    corpo(
      `Na verificação da qualidade dos dados de lepra no SISC (casos novos de ${periodo}, ${ambito.toLowerCase() === 'nacional' ? 'a nível nacional' : ambito}), ` +
        `foram identificados **${plural(registos.length, 'registo', 'registos')}** com informação em falta ou a confirmar, ` +
        `distribuídos por ${plural(provs.length, 'província', 'províncias')} e ${plural(distritos.size, 'distrito', 'distritos')}, ` +
        `introduzidos por ${plural(users.length, 'utilizador', 'utilizadores')}.` +
        (filtroTexto ? ` A lista foi filtrada: ${filtroTexto}.` : ''),
    ),
  )
  c.push(
    quadroNumeros([
      { valor: fmtNum(registos.length), rotulo: 'Registos a corrigir', nota: periodo },
      { valor: fmtNum(provs.length), rotulo: 'Províncias', nota: '' },
      { valor: fmtNum(distritos.size), rotulo: 'Distritos', nota: '' },
      { valor: fmtNum(users.length), rotulo: 'Utilizadores', nota: 'a contactar' },
    ]),
  )
  c.push(new Paragraph({ spacing: { after: 120 }, children: [] }))
  for (const [k, label] of Object.entries(P)) {
    const n = conta(registos, k)
    if (n) c.push(marcador(`**${label}:** ${plural(n, 'registo', 'registos')}.`))
  }

  // ======================= 2. METODOLOGIA =======================
  c.push(h1('2. Critérios de verificação'))
  c.push(
    corpo(
      'Foram analisados todos os casos novos (doentes do tipo “Novo”) registados no programa de lepra ' +
        `do SISC com data do caso em ${periodo}. Um registo é considerado a corrigir quando lhe falta ` +
        'a classificação operacional (MB/PB), a idade, o sexo ou o grau de deformidade no diagnóstico, ' +
        `ou quando a idade registada é improvável (inferior a ${IDADE_MIN_PLAUSIVEL} anos ou igual ou superior ` +
        `a ${IDADE_MAX_PLAUSIVEL}), o que sugere erro de digitação ou da data de nascimento.`,
    ),
  )
  c.push(
    corpo(
      'Para cada registo indica-se o NID do paciente, a unidade sanitária e o distrito, os campos a ' +
        'corrigir e o utilizador que o introduziu no sistema. A lista de casos provém do analytics do ' +
        'SISC, actualizado diariamente; o utilizador é lido directamente do registo no SISC.',
    ),
  )

  // ======================= 3. RESUMO POR PROVÍNCIA =======================
  c.push(h1('3. Resumo por província'))
  c.push(
    corpo(
      `A Tabela ${nT + 1} resume, por província, o número de registos a corrigir e o tipo de problema.`,
    ),
  )
  c.push(legendaTabela(++nT, `Registos a corrigir por província e tipo de problema — ${periodo}`))
  const chaves = Object.keys(P)
  const curto = {
    classificacao: 'Sem classif. MB/PB',
    idade: 'Sem idade',
    sexo: 'Sem sexo',
    deformidade: 'Sem grau de deformidade',
    idadeImprovavel: 'Idade improvável',
  }
  c.push(
    tabela(
      ['Província', 'Registos', ...chaves.map((k) => curto[k] || P[k])],
      [
        ...provs.map((pv) => {
          const rs = porProv.get(pv)
          return [pv, fmtNum(rs.length), ...chaves.map((k) => fmtNum(conta(rs, k)))]
        }),
        ['Total', fmtNum(registos.length), ...chaves.map((k) => fmtNum(conta(registos, k)))],
      ],
      [2.2, 1, 1.3, 1, 1, 1.4, 1.2],
      { linhaTotal: true, juntarPrimeiras: Infinity },
    ),
  )
  c.push(
    notaFonte(
      'Fonte: SISC/DHIS2. Um registo pode ter mais de um problema, pelo que a soma das colunas pode exceder o total.',
    ),
  )

  // ======================= 4. REGISTOS POR PROVÍNCIA =======================
  c.push(h1('4. Registos a corrigir, por província'))
  c.push(
    corpo(
      'As tabelas seguintes listam os registos a corrigir em cada província, com a indicação dos ' +
        'supervisores provinciais de lepra a quem a informação deve ser comunicada.',
    ),
  )
  provs.forEach((pv, i) => {
    const rs = porProv.get(pv)
    const sups = d.supervisores?.[pv] || []
    c.push(h2(`4.${i + 1}. ${pv} (${plural(rs.length, 'registo', 'registos')})`))
    c.push(
      corpo(
        sups.length
          ? `**Supervisão provincial:** ${sups
              .map((s) => (s.telefone ? `${s.nome} (${s.telefone})` : s.nome))
              .join(', ')}.`
          : '**Supervisão provincial:** sem supervisor provincial de lepra registado no SISC.',
        { recuo: false, juntar: true },
      ),
    )
    c.push(legendaTabela(++nT, `Registos a corrigir — ${pv}, ${periodo}`))
    c.push(
      tabela(
        [
          'NID',
          'Data do caso',
          'Distrito',
          'Unidade sanitária',
          'A corrigir',
          'Introduzido por',
          'Registado em',
        ],
        rs.map((r) => [
          { texto: r.nid || 'sem NID', negrito: true },
          dataPT(r.dataCaso),
          r.distrito,
          r.unidade || '—',
          {
            texto: r.problemas.map((k) => rotulo(k, r)).join('; '),
            cor: r.problemas.some((k) => ['classificacao', 'idade', 'sexo'].includes(k))
              ? VERMELHO
              : LARANJA,
          },
          `${r.utilizador} (${r.username})`,
          dataPT(r.registadoEm),
        ]),
        [1.2, 1.1, 1.5, 1.6, 1.8, 2.1, 1.1],
        { textoEsquerda: true, juntarPrimeiras: 3 },
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2.'))
  })

  // ======================= 5. UTILIZADORES A CONTACTAR =======================
  c.push(h1('5. Utilizadores a contactar'))
  c.push(
    corpo(
      `A Tabela ${nT + 1} indica, por utilizador, o número de registos que introduziu e que precisam ` +
        'de correcção, para que o supervisor possa organizar o seguimento.',
    ),
  )
  c.push(legendaTabela(++nT, `Utilizadores com registos a corrigir — ${periodo}`))
  c.push(
    tabela(
      ['Utilizador', 'Nome de utilizador', 'Província', 'Distrito(s)', 'Registos'],
      users.map((u) => [
        u.nome,
        u.username,
        [...u.provincias].join(', '),
        [...u.distritos].join(', '),
        fmtNum(u.n),
      ]),
      [2.4, 1.6, 1.4, 2.6, 0.9],
      { textoEsquerda: true, juntarPrimeiras: 3 },
    ),
  )
  c.push(notaFonte('Fonte: SISC/DHIS2.'))

  // ======================= 6. RECOMENDAÇÕES =======================
  c.push(h1('6. Recomendações'))
  c.push(corpo('Com base na verificação realizada, recomenda-se:', { recuo: false }))
  c.push(
    numerado(
      '**Comunicar a lista de cada província ao respectivo supervisor provincial de lepra**, para que ' +
        'os utilizadores indicados completem ou corrijam os registos no SISC.',
    ),
  )
  c.push(
    numerado(
      '**Confirmar na ficha clínica do doente** os dados em falta (classificação, idade, sexo e grau ' +
        'de deformidade) antes de os introduzir no sistema.',
    ),
  )
  if (conta(registos, 'idadeImprovavel')) {
    c.push(
      numerado(
        '**Verificar a data de nascimento** dos doentes com idade improvável, que pode resultar de erro ' +
          'de digitação.',
      ),
    )
  }
  c.push(
    numerado(
      '**Repetir esta verificação periodicamente** (por exemplo, mensalmente), até que todos os registos ' +
        'estejam completos.',
    ),
  )
  c.push(
    new Paragraph({
      spacing: { before: 360 },
      children: [
        new TextRun({
          text:
            'CONFIDENCIAL — Este documento contém identificadores de pacientes (NID). Deve ser ' +
            'partilhado apenas com os supervisores responsáveis, pelos canais oficiais.',
          italics: true,
          size: 20,
          color: '595959',
        }),
      ],
    }),
  )

  // ======================= CAPA + FICHA =======================
  const capa = [
    ...cabecalhoCapa(),
    new Paragraph({
      spacing: { before: 1700, after: 240 },
      border: { top: { style: BorderStyle.SINGLE, size: 12, color: AZUL, space: 12 } },
      children: [],
    }),
    centrado('RELATÓRIO DE RASTREIO', { negrito: true, tamanho: 40, cor: AZUL, depois: 200 }),
    centrado('Registos Incompletos de Casos Novos de Lepra no SISC', {
      negrito: true,
      tamanho: 30,
      cor: AZUL,
      depois: 240,
    }),
    centrado('NID do paciente, local, campos a corrigir e utilizador que introduziu o registo', {
      italico: true,
      depois: 240,
    }),
    new Paragraph({
      spacing: { before: 0, after: 1200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: AZUL, space: 12 } },
      children: [],
    }),
    centrado(`Âmbito: ${ambito}`, { negrito: true, depois: 100 }),
    centrado(`Casos novos de: ${periodo}`, { depois: 100 }),
    centrado('Documento confidencial', { negrito: true, cor: VERMELHO }),
    new Paragraph({ spacing: { before: 1500 }, children: [] }),
    centrado(`Maputo, ${mesAno}`),
  ]
  const ficha = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { after: 240 },
      children: [new TextRun({ text: 'FICHA TÉCNICA', bold: true, size: 28, color: AZUL })],
    }),
    tabela(
      ['Campo', 'Descrição'],
      [
        ['Destinatário', 'Supervisores provinciais de lepra · Gestão de dados'],
        ['Assunto', 'Rastreio de casos novos de lepra com dados incompletos no SISC'],
        ['Âmbito geográfico', ambito],
        ['Período dos casos', periodo],
        ['Filtro aplicado', filtroTexto || 'Todos os registos a corrigir'],
        ['Fonte de dados', 'SISC (plataforma DHIS2 do Ministério da Saúde)'],
        ['Classificação', 'Confidencial (contém NID de pacientes)'],
        ['Elaborado por', elaboradoPor || '—'],
        ['Data do relatório', hoje],
      ],
      [3, 6],
      { textoEsquerda: true },
    ),
    new Paragraph({ children: [new PageBreak()] }),
  ]

  return montarDocumento({
    autor: elaboradoPor,
    titulo: `Rastreio de registos incompletos — Lepra — ${ambito}, ${periodo}`,
    cabecalho: `Rastreio de registos incompletos — ${ambito}, ${periodo}`,
    filhos: [...capa, ...ficha, ...c],
  })
}
