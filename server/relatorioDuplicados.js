// Relatório (Word) dos registos duplicados de casos novos de lepra no SISC.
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
import { fmtNum, intervaloAnos } from '../src/lib/lepra.js'

const FUSO = 'Africa/Maputo'
const VERMELHO = 'C00000'
const LARANJA = 'C55A11'
const CINZA = '7F7F7F'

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
const CURTO = {
  confirmado: 'Confirmado',
  provavel: 'Muito provável',
  possivel: 'Possível',
  nid: 'NID repetido',
}
const COR_TIPO = { confirmado: VERMELHO, provavel: VERMELHO, possivel: LARANJA, nid: CINZA }

/** Filtro de tipo e pesquisa do ecrã (o Word = a lista visível). */
export function filtrarDuplicados(grupos, { tipo = 'todos', busca = '' } = {}) {
  const q = String(busca || '')
    .trim()
    .toLowerCase()
    .slice(0, 100)
  return grupos.filter(
    (g) =>
      (tipo === 'todos' || g.tipo === tipo) &&
      (!q ||
        g.registos
          .map((r) =>
            [r.nid, r.utilizador, r.username, r.distrito, r.unidade, r.provincia].join(' '),
          )
          .join(' ')
          .toLowerCase()
          .includes(q)),
  )
}

export async function gerarRelatorioDuplicados(
  d,
  { ambito, elaboradoPor, tipo = 'todos', busca = '' },
) {
  const periodo = intervaloAnos(d.anos)
  const T = d.tipos
  const grupos = filtrarDuplicados(d.grupos, { tipo, busca })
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
  const filtroTexto = [
    tipo !== 'todos' ? `apenas “${T[tipo].label}”` : '',
    busca ? `pesquisa “${String(busca).slice(0, 60)}”` : '',
  ]
    .filter(Boolean)
    .join('; ')

  const porProv = new Map()
  for (const g of grupos) {
    if (!porProv.has(g.provincia)) porProv.set(g.provincia, [])
    porProv.get(g.provincia).push(g)
  }
  const provs = [...porProv.keys()]
  const nTipo = (gs, t) => gs.filter((g) => g.tipo === t).length
  const aMais = (gs, quais) =>
    gs.filter((g) => quais.includes(g.tipo)).reduce((s, g) => s + g.aMais, 0)
  const registos = grupos.reduce((s, g) => s + g.registos.length, 0)

  const c = []
  let nT = 0

  // ======================= 1. SUMÁRIO =======================
  c.push(h1('1. Sumário'))
  c.push(
    corpo(
      `Na verificação dos casos novos de lepra registados no SISC em ${periodo} ` +
        `(${ambito.toLowerCase() === 'nacional' ? 'nível nacional' : ambito}), foram identificados ` +
        `**${plural(grupos.length, 'grupo', 'grupos')} de registos duplicados ou suspeitos**, envolvendo ` +
        `${plural(registos, 'registo', 'registos')} em ${plural(provs.length, 'província', 'províncias')}.` +
        (filtroTexto ? ` A lista foi filtrada: ${filtroTexto}.` : ''),
    ),
  )
  c.push(
    quadroNumeros([
      {
        valor: fmtNum(nTipo(grupos, 'confirmado') + nTipo(grupos, 'provavel')),
        rotulo: 'Duplicados certos ou muito prováveis',
        nota: `${fmtNum(aMais(grupos, ['confirmado', 'provavel']))} casos a mais`,
      },
      {
        valor: fmtNum(nTipo(grupos, 'possivel')),
        rotulo: 'Possíveis duplicados',
        nota: `${fmtNum(aMais(grupos, ['possivel']))} casos a confirmar`,
      },
      { valor: fmtNum(nTipo(grupos, 'nid')), rotulo: 'NID repetidos', nota: 'erro de NID' },
      { valor: fmtNum(provs.length), rotulo: 'Províncias', nota: '' },
    ]),
  )
  c.push(new Paragraph({ spacing: { after: 120 }, children: [] }))
  for (const [k, t] of Object.entries(T)) {
    const n = nTipo(grupos, k)
    if (n) c.push(marcador(`**${t.label}** (${plural(n, 'grupo', 'grupos')}): ${t.descricao}`))
  }
  c.push(
    corpo(
      `A Tabela ${nT + 1} mostra, por ano, quantos casos novos podem estar contados mais de uma vez ` +
        'no total oficial por causa destes duplicados.',
    ),
  )
  c.push(legendaTabela(++nT, `Casos novos contados a mais por duplicação, por ano — ${periodo}`))
  c.push(
    tabela(
      ['Ano', 'Duplicados certos ou muito prováveis', 'Possíveis duplicados (a confirmar)'],
      d.anos.map((a) => [
        a,
        { texto: fmtNum(d.aMaisPorAno[a]?.certo || 0), cor: VERMELHO, negrito: true },
        { texto: fmtNum(d.aMaisPorAno[a]?.possivel || 0), cor: LARANJA },
      ]),
      [1, 2.5, 2.5],
      { juntarPrimeiras: Infinity },
    ),
  )
  c.push(
    notaFonte(
      'Fonte: SISC/DHIS2. Em cada grupo considera-se original o registo com a data do caso mais antiga; ' +
        'os restantes são contados a mais. Valores do âmbito completo (não dependem do filtro).',
    ),
  )

  // ======================= 2. CRITÉRIOS =======================
  c.push(h1('2. Critérios de detecção'))
  c.push(
    corpo(
      `Foram comparados todos os casos novos registados no programa de lepra do SISC em ${periodo} ` +
        `e no ano anterior (${d.anoAnterior}), para detectar também os doentes inscritos de novo no ano ` +
        'seguinte. Os registos foram agrupados segundo os critérios abaixo, do mais ao menos seguro:',
    ),
  )
  c.push(
    numerado(
      `**${T.confirmado.label}:** o mesmo doente (a mesma ficha no SISC) tem mais de um registo de caso novo.`,
    ),
  )
  c.push(
    numerado(
      `**${T.provavel.label}:** o mesmo NID na mesma unidade sanitária, em fichas diferentes, com o ` +
        'mesmo sexo e a mesma idade (diferença máxima de um ano). O doente foi inscrito duas vezes.',
    ),
  )
  c.push(
    numerado(
      `**${T.possivel.label}:** o mesmo nome, apelido e sexo no mesmo distrito, com a mesma idade ` +
        '(diferença máxima de um ano), com NID diferentes. Deve ser confirmado na ficha clínica, pois ' +
        'pode tratar-se de pessoas diferentes com o mesmo nome.',
    ),
  )
  c.push(
    numerado(
      `**${T.nid.label}:** o mesmo NID na mesma unidade sanitária atribuído a doentes com sexo ou idade ` +
        'diferentes. Não aumenta a contagem, mas impede a identificação correcta do doente.',
    ),
  )
  c.push(
    corpo(
      'Por confidencialidade, o nome do doente é apresentado apenas pelas iniciais; o NID, a unidade ' +
        'sanitária e a data do caso permitem localizar o registo no SISC.',
    ),
  )

  // ======================= 3. RESUMO POR PROVÍNCIA =======================
  c.push(h1('3. Resumo por província'))
  c.push(legendaTabela(++nT, `Grupos de registos duplicados por província e tipo — ${periodo}`))
  c.push(
    tabela(
      ['Província', 'Confirmado', 'Muito provável', 'Possível', 'NID repetido', 'Casos a mais*'],
      [
        ...provs.map((pv) => {
          const gs = porProv.get(pv)
          return [
            pv,
            ...Object.keys(T).map((t) => fmtNum(nTipo(gs, t))),
            fmtNum(aMais(gs, ['confirmado', 'provavel'])),
          ]
        }),
        [
          'Total',
          ...Object.keys(T).map((t) => fmtNum(nTipo(grupos, t))),
          fmtNum(aMais(grupos, ['confirmado', 'provavel'])),
        ],
      ],
      [2.2, 1.2, 1.3, 1.1, 1.2, 1.2],
      { linhaTotal: true, juntarPrimeiras: Infinity },
    ),
  )
  c.push(
    notaFonte('Fonte: SISC/DHIS2. * Casos a mais nos duplicados confirmados e muito prováveis.'),
  )

  // ======================= 4. LISTA POR PROVÍNCIA =======================
  c.push(h1('4. Registos duplicados, por província'))
  c.push(
    corpo(
      'Em cada grupo (G1, G2, …), o registo marcado como “original” é o mais antigo; os outros devem ' +
        'ser verificados e, se confirmada a duplicação, removidos ou corrigidos no SISC.',
    ),
  )
  provs.forEach((pv, i) => {
    const gs = porProv.get(pv)
    const sups = d.supervisores?.[pv] || []
    c.push(h2(`4.${i + 1}. ${pv} (${plural(gs.length, 'grupo', 'grupos')})`))
    c.push(
      corpo(
        sups.length
          ? `**Supervisão provincial:** ${sups.map((s) => (s.telefone ? `${s.nome} (${s.telefone})` : s.nome)).join(', ')}.`
          : '**Supervisão provincial:** sem supervisor provincial de lepra registado no SISC.',
        { recuo: false, juntar: true },
      ),
    )
    c.push(legendaTabela(++nT, `Registos duplicados — ${pv}, ${periodo}`))
    const linhas = []
    for (const g of gs) {
      g.registos.forEach((r, k) => {
        linhas.push([
          k === 0
            ? { texto: `${g.id} · ${CURTO[g.tipo]}`, cor: COR_TIPO[g.tipo], negrito: true }
            : '',
          { texto: r.nid || 'sem NID', negrito: true },
          `${r.iniciais || '—'} · ${r.sexo || '?'} · ${r.idade ?? '?'} anos`,
          dataPT(r.dataCaso),
          `${r.unidade} (${r.distrito})`,
          `${r.utilizador} (${r.username})`,
          r.original
            ? { texto: 'Original', negrito: true }
            : { texto: g.tipo === 'nid' ? 'Corrigir NID' : 'Verificar', cor: COR_TIPO[g.tipo] },
        ])
      })
    }
    c.push(
      tabela(
        [
          'Grupo',
          'NID',
          'Doente',
          'Data do caso',
          'Unidade sanitária (distrito)',
          'Introduzido por',
          'Situação',
        ],
        linhas,
        [1.4, 1.1, 1.5, 1.1, 2.1, 1.9, 1.1],
        { textoEsquerda: true, juntarPrimeiras: 3 },
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2. Doente: iniciais · sexo · idade.'))
  })

  // ======================= 5. RECOMENDAÇÕES =======================
  c.push(h1('5. Recomendações'))
  c.push(corpo('Com base na verificação realizada, recomenda-se:', { recuo: false }))
  c.push(
    numerado(
      '**Comunicar a lista de cada província ao respectivo supervisor provincial de lepra**, para ' +
        'verificação dos registos junto das unidades sanitárias e dos utilizadores indicados.',
    ),
  )
  c.push(
    numerado(
      '**Remover ou corrigir no SISC os registos duplicados confirmados e muito prováveis**, mantendo ' +
        'o registo original, para que o total de casos novos não seja sobrestimado.',
    ),
  )
  c.push(
    numerado(
      '**Confirmar na ficha clínica os possíveis duplicados** antes de qualquer correcção, pois podem ' +
        'tratar-se de doentes diferentes com o mesmo nome.',
    ),
  )
  c.push(
    numerado(
      '**Atribuir um NID único a cada doente** e pesquisar sempre o doente no SISC antes de criar um ' +
        'novo registo, sobretudo quando é transferido ou volta à consulta.',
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
    centrado('RELATÓRIO DE REGISTOS DUPLICADOS', {
      negrito: true,
      tamanho: 36,
      cor: AZUL,
      depois: 200,
    }),
    centrado('Casos Novos de Lepra no SISC', {
      negrito: true,
      tamanho: 30,
      cor: AZUL,
      depois: 240,
    }),
    centrado('Doentes registados mais de uma vez e NID repetidos', { italico: true, depois: 240 }),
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
        ['Assunto', 'Registos duplicados de casos novos de lepra no SISC'],
        ['Âmbito geográfico', ambito],
        ['Período dos casos', `${periodo} (comparado também com ${d.anoAnterior})`],
        ['Filtro aplicado', filtroTexto || 'Todos os grupos'],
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
    titulo: `Registos duplicados — Lepra — ${ambito}, ${periodo}`,
    cabecalho: `Registos duplicados — ${ambito}, ${periodo}`,
    filhos: [...capa, ...ficha, ...c],
  })
}
