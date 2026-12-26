// Relatório de monitoria do registo de casos de lepra no SISC (Word), por utilizador,
// província e distrito, com o último acesso de cada utilizador ao sistema.
import {
  AlignmentType,
  BorderStyle,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import {
  AZUL,
  LARGURA,
  LINHA_15,
  T10,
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
  cabecalhoCapa,
  tabela,
  vazio,
} from './relatorio.js'
import { fmtNum, fmtPct, intervaloAnos } from '../src/lib/lepra.js'

const FUSO = 'Africa/Maputo'
const VERMELHO = 'C00000'
const LARANJA = 'C55A11'

const data = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('pt-PT', {
        timeZone: FUSO,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—'

/** Situação do utilizador quanto ao acesso, para as tabelas (texto e cor). */
function situacao(u, limite) {
  if (u.desactivado) return { texto: 'Conta desactivada', cor: '7F7F7F' }
  if (!u.encontrado) return { texto: 'Utilizador não encontrado', cor: '7F7F7F' }
  if (!u.ultimoAcesso) return { texto: 'Nunca acedeu', cor: VERMELHO, negrito: true }
  if (u.dias > limite)
    return { texto: `Sem acesso há ${fmtNum(u.dias)} dias`, cor: VERMELHO, negrito: true }
  return { texto: 'Activo', cor: '375623' }
}

export async function gerarRelatorioMonitoria(m, { ambito, elaboradoPor }) {
  const { totais, linhas, utilizadores, diasInactivo: limite } = m
  const periodo = intervaloAnos(m.anos)
  const agora = new Date(m.geradoEm)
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
  const ambitoTexto = ambito === 'Nacional' ? 'a nível nacional' : `na ${ambito}`
  const porUser = Object.fromEntries(utilizadores.map((u) => [u.username, u]))
  const activos = utilizadores.filter((u) => !u.desactivado)
  const inactivos = activos
    .filter((u) => u.inactivo && u.encontrado)
    .sort((a, b) => (b.dias ?? 1e9) - (a.dias ?? 1e9))
  const supSemRegisto = utilizadores.filter(
    (u) => u.supervisorLepra && !u.desactivado && u.total === 0,
  )
  const comRegisto = utilizadores.filter((u) => u.total > 0)
  const inactivosComRegisto = inactivos.filter((u) => u.total > 0)
  const provincias = [...new Set(linhas.map((l) => l.provincia))].sort((a, b) =>
    a.localeCompare(b, 'pt'),
  )

  let nT = 0
  const c = []

  // ======================= 1. SUMÁRIO =======================
  c.push(h1('1. Sumário'))
  c.push(
    corpo(
      `O presente relatório de monitoria apresenta o registo de casos de lepra no SISC ${ambitoTexto}, ` +
        `relativo aos casos com data de admissão em ${periodo}, desagregado por utilizador (supervisor), ` +
        'província e distrito. Apresenta ainda a data do último acesso de cada utilizador ao sistema, ' +
        `assinalando os que não acedem há mais de ${limite} dias, para apoiar a gestão de dados na tomada de decisões.`,
    ),
  )
  c.push(vazio(120))
  c.push(
    quadroNumeros([
      { valor: fmtNum(totais.registos), rotulo: 'Total de casos', nota: periodo },
      {
        valor: fmtNum(totais.novos),
        rotulo: 'Casos novos',
        nota: fmtPct(totais.novos, totais.registos),
      },
      {
        valor: fmtNum(totais.comRegistos),
        rotulo: 'Utilizadores com registos',
        nota: `${fmtNum(provincias.length)} províncias`,
      },
      {
        valor: fmtNum(inactivos.length),
        rotulo: `Sem acesso > ${limite} dias`,
        nota: `de ${fmtNum(activos.length)} contas activas`,
      },
    ]),
  )
  c.push(vazio(160))
  c.push(corpo('**Principais constatações:**', { recuo: false, depois: 60 }))
  const top = comRegisto.slice(0, 3)
  if (top.length) {
    const somaTop = top.reduce((s, u) => s + u.total, 0)
    c.push(
      marcador(
        `Os casos foram introduzidos por **${fmtNum(comRegisto.length)} utilizadores**; os três com mais ` +
          `registos (${top.map((u) => `${u.nome}, ${fmtNum(u.total)}`).join('; ')}) concentram ` +
          `${fmtPct(somaTop, totais.registos)} do total.`,
      ),
    )
  }
  c.push(
    marcador(
      `**${fmtNum(inactivos.length)} utilizadores com conta activa não acedem ao SISC há mais de ${limite} dias**` +
        (totais.nuncaAcederam
          ? `, dos quais ${fmtNum(utilizadores.filter((u) => !u.ultimoAcesso && !u.desactivado && u.encontrado).length)} nunca acederam`
          : '') +
        `; ${fmtNum(inactivosComRegisto.length)} destes registaram casos no período.`,
    ),
  )
  if (totais.supervisores) {
    const supInactivos = inactivos.filter((u) => u.supervisorLepra).length
    c.push(
      marcador(
        `Dos ${fmtNum(totais.supervisores)} supervisores provinciais de lepra, ${fmtNum(supInactivos)} não acedem ` +
          `há mais de ${limite} dias e ${fmtNum(supSemRegisto.length)} não introduziram casos no período.`,
      ),
    )
  }
  if (totais.desactivados) {
    c.push(marcador(`${fmtNum(totais.desactivados)} contas de utilizador estão desactivadas.`))
  }

  // ======================= 2. METODOLOGIA =======================
  c.push(h1('2. Metodologia'))
  c.push(
    corpo(
      'Os dados foram extraídos do SISC (DHIS2) a partir dos registos de admissão do programa de lepra ' +
        '(tracker). Foram aplicadas as seguintes definições:',
    ),
  )
  for (const d of [
    '**Total de casos:** todos os registos de admissão (casos novos, recaídas, retratamentos e outros).',
    '**Casos novos:** registos com o tipo de caso "Caso novo".',
    '**Utilizador:** conta do SISC que criou o registo; a província e o distrito são os da unidade ' +
      'sanitária onde o caso foi registado.',
    `**Período:** casos com data de admissão em ${periodo}; a data do último registo indica quando o ` +
      'utilizador introduziu o seu registo mais recente.',
    `**Último acesso:** data da última entrada do utilizador no SISC. Considera-se **inactivo** o utilizador ` +
      `sem acesso há mais de ${limite} dias ou que nunca acedeu.`,
    '**Supervisores incluídos:** utilizadores que registaram casos no período e todos os membros do grupo ' +
      '"LEPRA Supervisores - Nivel provincial", mesmo sem registos.',
  ])
    c.push(marcador(d))

  // ======================= 3. POR PROVÍNCIA =======================
  c.push(h1('3. Registo por província'))
  c.push(
    corpo(
      `A Tabela ${nT + 1} resume, por província, o número de casos introduzidos e de utilizadores envolvidos no registo.`,
    ),
  )
  c.push(legendaTabela(++nT, `Casos introduzidos no SISC por província — ${periodo}`))
  const resumoProv = provincias.map((p) => {
    const ls = linhas.filter((l) => l.provincia === p)
    const us = [...new Set(ls.map((l) => l.username))]
    return {
      p,
      distritos: new Set(ls.map((l) => l.distrito)).size,
      us: us.length,
      inact: us.filter((u) => porUser[u]?.inactivo && !porUser[u]?.desactivado).length,
      total: ls.reduce((s, l) => s + l.total, 0),
      novos: ls.reduce((s, l) => s + l.novos, 0),
    }
  })
  c.push(
    tabela(
      [
        'Província',
        'Distritos com registos',
        'Utilizadores',
        `Sem acesso > ${limite} dias`,
        'Total de casos',
        'Casos novos',
      ],
      [
        ...resumoProv.map((r) => [
          r.p,
          fmtNum(r.distritos),
          fmtNum(r.us),
          r.inact ? { texto: fmtNum(r.inact), cor: VERMELHO, negrito: true } : '0',
          fmtNum(r.total),
          fmtNum(r.novos),
        ]),
        [
          'Total',
          fmtNum(resumoProv.reduce((s, r) => s + r.distritos, 0)),
          fmtNum(totais.comRegistos),
          fmtNum(inactivosComRegisto.length),
          fmtNum(totais.registos),
          fmtNum(totais.novos),
        ],
      ],
      [2.2, 1.3, 1.2, 1.4, 1.1, 1.1],
      { linhaTotal: true },
    ),
  )
  c.push(notaFonte('Fonte: SISC/DHIS2. Um utilizador pode registar casos em mais de um distrito.'))

  // ======================= 4. POR UTILIZADOR =======================
  c.push(h1('4. Registo por supervisor, província e distrito'))
  c.push(
    corpo(
      'As tabelas seguintes apresentam, para cada província e distrito, os utilizadores que introduziram ' +
        'casos, com o total de casos, os casos novos, a data do último registo e a situação de acesso ao sistema.',
    ),
  )
  provincias.forEach((p, i) => {
    const ls = linhas.filter((l) => l.provincia === p)
    c.push(h2(`4.${i + 1}. ${p}`))
    c.push(legendaTabela(++nT, `Casos introduzidos por utilizador e distrito — ${p}, ${periodo}`))
    c.push(
      tabela(
        [
          'Distrito',
          'Utilizador',
          'Total de casos',
          'Casos novos',
          'Último registo',
          'Último acesso',
          'Situação',
        ],
        [
          ...ls.map((l) => {
            const u = porUser[l.username] || {}
            return [
              l.distrito,
              `${l.nome} (${l.username})`,
              fmtNum(l.total),
              fmtNum(l.novos),
              data(l.ultimoRegisto),
              data(u.ultimoAcesso),
              situacao(u, limite),
            ]
          }),
          [
            'Total',
            '',
            fmtNum(ls.reduce((s, l) => s + l.total, 0)),
            fmtNum(ls.reduce((s, l) => s + l.novos, 0)),
            '',
            '',
            '',
          ],
        ],
        [1.6, 2.5, 0.9, 0.9, 1.1, 1.1, 1.5],
        { linhaTotal: true },
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2.'))
  })

  // ======================= 5. SEM ACESSO =======================
  c.push(h1(`5. Utilizadores sem acesso há mais de ${limite} dias`, { quebra: true }))
  if (inactivos.length) {
    c.push(
      corpo(
        `A Tabela ${nT + 1} lista os ${fmtNum(inactivos.length)} utilizadores com conta activa que não acedem ao ` +
          `SISC há mais de ${limite} dias (ou que nunca acederam), por ordem decrescente do tempo sem acesso. ` +
          'Estes utilizadores devem ser contactados para confirmar se continuam em funções e se necessitam de ' +
          'apoio técnico ou de nova formação.',
      ),
    )
    c.push(
      legendaTabela(++nT, `Utilizadores sem acesso ao SISC há mais de ${limite} dias — ${hoje}`),
    )
    c.push(
      tabela(
        [
          'Utilizador',
          'Local atribuído',
          'Supervisor de lepra',
          'Último acesso',
          'Dias sem acesso',
          `Casos em ${periodo}`,
        ],
        inactivos.map((u) => [
          `${u.nome} (${u.username})`,
          [u.provincia, u.distrito].filter((x) => x && x !== '—').join(' / ') || '—',
          u.supervisorLepra ? 'Sim' : 'Não',
          u.ultimoAcesso ? data(u.ultimoAcesso) : { texto: 'Nunca', cor: VERMELHO, negrito: true },
          u.dias == null
            ? '—'
            : { texto: fmtNum(u.dias), cor: u.dias > 90 ? VERMELHO : LARANJA, negrito: true },
          fmtNum(u.total),
        ]),
        [2.6, 2.2, 1, 1.1, 1, 1],
      ),
    )
    c.push(notaFonte(`Fonte: SISC/DHIS2, situação em ${hoje}.`))
  } else {
    c.push(
      corpo(`Todos os utilizadores com conta activa acederam ao SISC nos últimos ${limite} dias.`),
    )
  }

  // ======================= 6. SUPERVISORES SEM REGISTOS =======================
  c.push(h1('6. Supervisores de lepra sem casos registados'))
  if (supSemRegisto.length) {
    c.push(
      corpo(
        `Os ${fmtNum(supSemRegisto.length)} supervisores provinciais de lepra seguintes não introduziram nenhum ` +
          `caso com data de admissão em ${periodo}. A ausência de registos pode significar que não houve casos ` +
          'na sua área, que os casos foram introduzidos por outros utilizadores, ou atraso no registo.',
      ),
    )
    c.push(legendaTabela(++nT, `Supervisores de lepra sem casos registados — ${periodo}`))
    c.push(
      tabela(
        ['Supervisor', 'Local atribuído', 'Último acesso', 'Situação'],
        supSemRegisto.map((u) => [
          `${u.nome} (${u.username})`,
          [u.provincia, u.distrito].filter((x) => x && x !== '—').join(' / ') || '—',
          data(u.ultimoAcesso),
          situacao(u, limite),
        ]),
        [3, 2.6, 1.3, 2],
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2.'))
  } else {
    c.push(corpo(`Todos os supervisores provinciais de lepra introduziram casos em ${periodo}.`))
  }

  // ======================= 7. RECOMENDAÇÕES =======================
  c.push(h1('7. Recomendações para a gestão de dados'))
  c.push(corpo('Com base nos resultados apresentados, recomenda-se:', { recuo: false, depois: 80 }))
  const recs = []
  if (inactivos.length) {
    recs.push(
      `**Contactar os ${fmtNum(inactivos.length)} utilizadores sem acesso há mais de ${limite} dias**, ` +
        'começando pelos que têm mais tempo sem acesso e pelos supervisores de lepra, para confirmar a sua ' +
        'situação e apoiar a retoma do registo.',
    )
  }
  if (inactivosComRegisto.length) {
    recs.push(
      `**Verificar a continuidade do registo nos distritos** onde os utilizadores responsáveis estão inactivos ` +
        `(${fmtNum(inactivosComRegisto.length)} utilizadores com casos no período), garantindo que existe outro ` +
        'utilizador activo para introduzir os novos casos.',
    )
  }
  if (supSemRegisto.length) {
    recs.push(
      `**Confirmar com os ${fmtNum(supSemRegisto.length)} supervisores sem casos registados** se houve casos ` +
        'na sua área e se estes foram introduzidos no SISC.',
    )
  }
  if (totais.desactivados || utilizadores.some((u) => !u.ultimoAcesso && !u.desactivado)) {
    recs.push(
      '**Rever as contas de utilizador**: desactivar contas de quem já não está em funções e garantir que os ' +
        'novos supervisores têm conta, formação e acesso ao programa de lepra.',
    )
  }
  if (top.length && totais.registos) {
    const conc = pct2(
      top.reduce((s, u) => s + u.total, 0),
      totais.registos,
    )
    if (conc >= 30) {
      recs.push(
        `**Reduzir a dependência de poucos utilizadores**: três utilizadores introduzem ${fmtPct(
          top.reduce((s, u) => s + u.total, 0),
          totais.registos,
        )} dos casos; recomenda-se formar outros técnicos para assegurar o registo na sua ausência.`,
      )
    }
  }
  recs.push(
    '**Realizar esta monitoria mensalmente** e partilhar os resultados com os supervisores provinciais e ' +
      'distritais, acompanhando a evolução do acesso e do registo.',
  )
  for (const r of recs) c.push(numerado(r))

  // ======================= ASSINATURAS =======================
  c.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      keepNext: true,
      spacing: { before: 480, line: LINHA_15, after: 360 },
      children: [new TextRun(`Maputo, ${hoje}`)],
    }),
  )
  const meia = Math.floor(LARGURA / 2)
  const semB = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const assinatura = (titulo, nome, w) =>
    new TableCell({
      width: { size: w, type: WidthType.DXA },
      borders: { top: semB, bottom: semB, left: semB, right: semB },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 720, line: 240 },
          children: [new TextRun({ text: titulo, bold: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 240 },
          children: [new TextRun('______________________________')],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 240 },
          children: [new TextRun({ text: nome, size: T10 })],
        }),
      ],
    })
  c.push(
    new Table({
      width: { size: LARGURA, type: WidthType.DXA },
      columnWidths: [meia, LARGURA - meia],
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            assinatura('Elaborado por', elaboradoPor || '(Nome e função)', meia),
            assinatura('Visto', 'O(A) Gestor(a) de Dados', LARGURA - meia),
          ],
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
    centrado('RELATÓRIO DE MONITORIA', { negrito: true, tamanho: 40, cor: AZUL, depois: 200 }),
    centrado('Registo de Casos de Lepra no SISC', {
      negrito: true,
      tamanho: 30,
      cor: AZUL,
      depois: 240,
    }),
    centrado('Casos introduzidos por supervisor, província e distrito,', { italico: true }),
    centrado('e acesso dos utilizadores ao sistema', { italico: true, depois: 240 }),
    new Paragraph({
      spacing: { before: 0, after: 1200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: AZUL, space: 12 } },
      children: [],
    }),
    centrado(`Âmbito: ${ambito}`, { negrito: true, depois: 100 }),
    centrado(`Casos com data de admissão em: ${periodo}`, { depois: 100 }),
    centrado(`Situação de acesso em: ${hoje}`),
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
        ['Destinatário', 'Gestor(a) de dados · Direcção Nacional de Saúde Pública'],
        ['Assunto', 'Monitoria do registo de casos de lepra no SISC e do acesso dos utilizadores'],
        ['Âmbito geográfico', ambito],
        ['Período dos casos', periodo],
        ['Critério de inactividade', `Sem acesso ao SISC há mais de ${limite} dias`],
        ['Fonte de dados', 'SISC (plataforma DHIS2 do Ministério da Saúde)'],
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
    titulo: `Relatório de Monitoria — Registo de Casos de Lepra — ${ambito}, ${periodo}`,
    cabecalho: `Monitoria do registo — ${ambito}, ${periodo}`,
    filhos: [...capa, ...ficha, ...c],
  })
}

const pct2 = (a, b) => (b ? (a / b) * 100 : 0)
