// Gera o relatório descritivo em Word (.docx) para a Direcção Nacional de Saúde Pública.
// Formatação: Times New Roman 12, espaçamento 1,5, texto justificado, A4.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  ImageRun,
  LevelFormat,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Tab,
  TabStopType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import {
  FONTES,
  IDADE_LIMITE_CRIANCA,
  INDICADORES_SISC_COM_SOBREPOSICAO,
  MESES,
  METRICAS,
  fmtMetrica,
  fmtNum,
  fmtPct,
  fmtVar,
  fmtVariacaoMetrica,
  conciliacaoSisc,
  intervaloAnos,
  observacoesComparativas,
  provinciasPorAno,
  pct,
  resumir,
  resumirPor,
  textoVariacao,
} from '../src/lib/lepra.js'

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------
const FONTE = 'Times New Roman'
const T12 = 24 // 12 pt (em meios-pontos)
const T10 = 20
const T9 = 18
const LINHA_15 = 360 // espaçamento 1,5
const AZUL = '1F3864'
const CINZA_CAB = 'D9E2F3'
const CINZA_TOTAL = 'F2F2F2'
const ESCURO = '262626'

// A4 com margens: esquerda 3 cm, direita 2 cm, superior/inferior 2,5 cm
const PAGINA = { width: 11906, height: 16838 }
const MARGENS = { top: 1418, bottom: 1418, left: 1701, right: 1134, header: 709, footer: 709 }
const LARGURA = PAGINA.width - MARGENS.left - MARGENS.right // 9071 DXA

const borda = { style: BorderStyle.SINGLE, size: 4, color: '8EA9DB' }
const bordas = { top: borda, bottom: borda, left: borda, right: borda }

const soma = (rs) => rs.reduce((s, r) => s + r.n, 0)

// ---------------------------------------------------------------------------
// Blocos de texto
// ---------------------------------------------------------------------------

/** Converte texto com **negrito** em TextRuns. */
function runs(texto, base = {}) {
  return String(texto)
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((t) =>
      t.startsWith('**')
        ? new TextRun({ ...base, text: t.slice(2, -2), bold: true })
        : new TextRun({ ...base, text: t }),
    )
}

/** Parágrafo de corpo: justificado, espaçamento 1,5, recuo de primeira linha de 1,25 cm. */
function corpo(texto, { recuo = true, depois = 120, antes = 0, juntar = false } = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    keepNext: juntar,
    spacing: { line: LINHA_15, before: antes, after: depois },
    indent: recuo ? { firstLine: 709 } : undefined,
    children: runs(texto),
  })
}

function centrado(
  texto,
  { tamanho = T12, negrito = false, italico = false, cor, antes = 0, depois = 0 } = {},
) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: antes, after: depois, line: 276 },
    children: [
      new TextRun({ text: texto, size: tamanho, bold: negrito, italics: italico, color: cor }),
    ],
  })
}

function h1(texto, { quebra = false } = {}) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: quebra,
    children: [new TextRun(texto)],
  })
}
function h2(texto) {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(texto)] })
}

function marcador(texto) {
  return new Paragraph({
    numbering: { reference: 'marcadores', level: 0 },
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINHA_15, after: 60 },
    children: runs(texto),
  })
}
function numerado(texto) {
  return new Paragraph({
    numbering: { reference: 'recomendacoes', level: 0 },
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINHA_15, after: 100 },
    children: runs(texto),
  })
}

function legendaTabela(n, texto) {
  return new Paragraph({
    keepNext: true,
    spacing: { before: 240, after: 80, line: 276 },
    children: [
      new TextRun({ text: `Tabela ${n}. `, bold: true, size: T10 }),
      new TextRun({ text: texto, size: T10 }),
    ],
  })
}
function legendaFigura(n, texto) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 60, after: 40, line: 276 },
    children: [
      new TextRun({ text: `Figura ${n}. `, bold: true, size: T10 }),
      new TextRun({ text: texto, size: T10 }),
    ],
  })
}
function notaFonte(texto, { centrar = false } = {}) {
  return new Paragraph({
    alignment: centrar ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { before: 60, after: 240, line: 240 },
    children: [new TextRun({ text: texto, italics: true, size: T9, color: '595959' })],
  })
}

const vazio = (depois = 0) => new Paragraph({ spacing: { after: depois }, children: [] })

// ---------------------------------------------------------------------------
// Tabelas
// ---------------------------------------------------------------------------
function celula(
  texto,
  { largura, tipo = 'normal', alinhar = AlignmentType.CENTER, juntar = true } = {},
) {
  const cab = tipo === 'cab'
  const total = tipo === 'total'
  return new TableCell({
    borders: bordas,
    width: { size: largura, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: cab
      ? { fill: CINZA_CAB, type: ShadingType.CLEAR, color: 'auto' }
      : total
        ? { fill: CINZA_TOTAL, type: ShadingType.CLEAR, color: 'auto' }
        : undefined,
    margins: { top: 50, bottom: 50, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: alinhar,
        keepNext: juntar, // mantém a tabela na mesma página
        spacing: { line: 240, before: 0, after: 0 },
        children: [
          // texto simples ou { texto, cor, negrito } para realçar uma célula
          new TextRun({
            text: String(texto?.texto ?? texto),
            bold: cab || total || !!texto?.negrito,
            size: T10,
            color: texto?.cor || ESCURO,
          }),
        ],
      }),
    ],
  })
}

/** Tabela com larguras proporcionais ajustadas à largura útil da página. */
function tabela(
  cabecalho,
  linhas,
  proporcoes,
  { linhaTotal = false, textoEsquerda = false, destacar = [], juntarPrimeiras = null } = {},
) {
  const totalProp = proporcoes.reduce((a, b) => a + b, 0)
  const larguras = proporcoes.map((x) => Math.floor((x / totalProp) * LARGURA))
  larguras[larguras.length - 1] += LARGURA - larguras.reduce((a, b) => a + b, 0)
  return new Table({
    width: { size: LARGURA, type: WidthType.DXA },
    columnWidths: larguras,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: cabecalho.map((t, i) => celula(t, { largura: larguras[i], tipo: 'cab' })),
      }),
      ...linhas.map(
        (l, li) =>
          new TableRow({
            cantSplit: true,
            children: l.map((t, i) =>
              celula(t, {
                largura: larguras[i],
                tipo:
                  (linhaTotal && li === linhas.length - 1) || destacar.includes(li)
                    ? 'total'
                    : 'normal',
                alinhar: i === 0 || textoEsquerda ? AlignmentType.LEFT : AlignmentType.CENTER,
                // tabelas curtas ficam numa só página; as longas podem continuar na seguinte
                // (só as primeiras linhas ficam junto à legenda e ao cabeçalho)
                juntar:
                  juntarPrimeiras != null
                    ? li < juntarPrimeiras
                    : linhas.length > 25
                      ? li < 3
                      : li < linhas.length - 1,
              }),
            ),
          }),
      ),
    ],
  })
}

/** Quadro de destaque com números-chave. */
function quadroNumeros(itens) {
  const w = Math.floor(LARGURA / itens.length)
  const larguras = itens.map((_, i) =>
    i === itens.length - 1 ? LARGURA - w * (itens.length - 1) : w,
  )
  const b = { style: BorderStyle.SINGLE, size: 12, color: 'FFFFFF' }
  const par = (text, size, extra = {}) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: 240, after: 30 },
      children: [new TextRun({ text, size, ...extra })],
    })
  return new Table({
    width: { size: LARGURA, type: WidthType.DXA },
    columnWidths: larguras,
    rows: [
      new TableRow({
        cantSplit: true,
        children: itens.map(
          (it, i) =>
            new TableCell({
              width: { size: larguras[i], type: WidthType.DXA },
              borders: { top: b, bottom: b, left: b, right: b },
              shading: { fill: 'EAF0FA', type: ShadingType.CLEAR, color: 'auto' },
              margins: { top: 160, bottom: 140, left: 120, right: 120 },
              children: [
                par(it.valor, 36, { bold: true, color: AZUL }),
                par(it.rotulo, T10, { bold: true, color: ESCURO }),
                par(it.nota || '', T9, { color: '595959' }),
              ],
            }),
        ),
      }),
    ],
  })
}

// Emblema da República de Moçambique (capa dos relatórios)
let emblemaPng = null
function lerEmblema() {
  if (emblemaPng) return emblemaPng
  const caminhos = [
    fileURLToPath(new URL('./assets/emblema.png', import.meta.url)),
    path.resolve(process.cwd(), 'server/assets/emblema.png'),
  ]
  for (const c of caminhos) {
    try {
      emblemaPng = readFileSync(c)
      return emblemaPng
    } catch {
      /* tenta o caminho seguinte */
    }
  }
  return null
}

/** Cabeçalho institucional da capa: emblema centrado + República / Ministério / Direcção. */
export function cabecalhoCapa() {
  const png = lerEmblema()
  return [
    ...(png
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 160, line: 240 },
            children: [
              new ImageRun({
                type: 'png',
                data: png,
                transformation: { width: 92, height: 99 },
                altText: {
                  title: 'Emblema',
                  description: 'Emblema da República de Moçambique',
                  name: 'emblema',
                },
              }),
            ],
          }),
        ]
      : []),
    centrado('REPÚBLICA DE MOÇAMBIQUE', { negrito: true, tamanho: 26, antes: png ? 0 : 400 }),
    centrado('MINISTÉRIO DA SAÚDE', { negrito: true, tamanho: 26, antes: 80 }),
    centrado('DIRECÇÃO NACIONAL DE SAÚDE PÚBLICA', { tamanho: T12, antes: 80 }),
  ]
}

/**
 * Local e data, seguidos das assinaturas em duas colunas iguais. A linha de assinatura é o
 * limite da célula, para ter sempre a largura da coluna. O bloco nunca se divide entre páginas.
 */
export function blocoAssinaturas({ hoje, elaboradoPor }) {
  const COLUNA = 4252 // 7,5 cm
  const larguras = [COLUNA, LARGURA - 2 * COLUNA, COLUNA]
  const nenhuma = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const linha = { style: BorderStyle.SINGLE, size: 6, color: '000000' }
  const linhaTabela = (
    textos,
    { formato = {}, antes = 0, altura, assinar = false, seguinte = true },
  ) =>
    new TableRow({
      cantSplit: true,
      ...(altura ? { height: { value: altura, rule: HeightRule.EXACT } } : {}),
      children: [textos[0], '', textos[1]].map(
        (texto, i) =>
          new TableCell({
            width: { size: larguras[i], type: WidthType.DXA },
            borders: {
              top: nenhuma,
              left: nenhuma,
              right: nenhuma,
              bottom: assinar && i !== 1 ? linha : nenhuma,
            },
            margins: { left: 0, right: 0 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                keepNext: seguinte,
                spacing: { before: antes, after: 0, line: 240 },
                children: [new TextRun({ text: texto, ...formato })],
              }),
            ],
          }),
      ),
    })
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 600, after: 480, line: 240 },
      children: [new TextRun(`Maputo, ${hoje}`)],
    }),
    new Table({
      width: { size: LARGURA, type: WidthType.DXA },
      columnWidths: larguras,
      layout: TableLayoutType.FIXED,
      rows: [
        linhaTabela(['Elaborado por', 'Visto'], { formato: { bold: true } }),
        linhaTabela(['', ''], { altura: 850, assinar: true }), // espaço para assinar (1,5 cm)
        linhaTabela(
          [elaboradoPor || '(Nome e função)', 'O(A) Director(a) Nacional do Programa de Lepra'],
          { formato: { size: T10 }, antes: 80, seguinte: false },
        ),
      ],
    }),
  ]
}

function imagem(dataUrl, largura = 590, altura = 283) {
  const base64 = String(dataUrl || '').split(',')[1]
  if (!base64) return null
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 200, after: 0, line: 240 },
    children: [
      new ImageRun({
        type: 'png',
        data: Buffer.from(base64, 'base64'),
        transformation: { width: largura, height: altura },
        altText: { title: 'Gráfico', description: 'Gráfico do relatório', name: 'grafico' },
      }),
    ],
  })
}

// ---------------------------------------------------------------------------
// Textos analíticos
// ---------------------------------------------------------------------------
function textoIndicador(ind, b, total, porAno, anos) {
  const nome = {
    mb: 'casos novos multibacilares (MB)',
    pb: 'casos novos paucibacilares (PB)',
    gd2: 'casos novos com grau 2 de deformidade (GD2) no momento do diagnóstico',
  }[ind]
  const frases = [
    `No período em análise foram registados **${fmtNum(b.total)}** ${nome}, o que corresponde a ` +
      `**${fmtPct(b.total, total)}** do total de casos novos notificados.`,
    `Quanto à idade, **${fmtNum(b.criancas)}** casos (${fmtPct(b.criancas, b.total)}) ocorreram em crianças ` +
      `com menos de ${IDADE_LIMITE_CRIANCA} anos e **${fmtNum(b.adultos)}** (${fmtPct(b.adultos, b.total)}) em ` +
      `adultos. Quanto ao sexo, **${fmtNum(b.mulheres)}** casos (${fmtPct(b.mulheres, b.total)}) foram em ` +
      `mulheres e **${fmtNum(b.homens)}** (${fmtPct(b.homens, b.total)}) em homens.`,
  ]
  if (anos.length > 1) {
    const ord = anos.map((a) => ({ a, v: porAno[a]?.[ind].total || 0 }))
    const max = [...ord].sort((x, y) => y.v - x.v)[0]
    const ini = ord[0]
    const fim = ord[ord.length - 1]
    frases.push(
      `Ao longo do período, o número anual variou entre ${fmtNum(Math.min(...ord.map((o) => o.v)))} e ` +
        `${fmtNum(max.v)} casos, sendo ${max.a} o ano com mais registos. Entre ${ini.a} e ${fim.a} ` +
        `observou-se ${textoVariacao(ini.v, fim.v)} (de ${fmtNum(ini.v)} para ${fmtNum(fim.v)} casos).`,
    )
  }
  if (ind === 'gd2') {
    frases.push(
      b.criancas > 0
        ? `Merece particular atenção o registo de **${fmtNum(b.criancas)} crianças com GD2**, uma vez que a ` +
            'meta da Organização Mundial da Saúde (OMS) é de zero casos de incapacidade de grau 2 em crianças.'
        : 'Não foram registadas crianças com GD2 no período, em linha com a meta da OMS.',
    )
  }
  if (b.semIdade || b.semSexo) {
    frases.push(
      `Observa-se que ${fmtNum(b.semIdade)} casos não têm idade registada e ${fmtNum(b.semSexo)} não têm ` +
        'sexo registado, pelo que não entram nas respectivas desagregações.',
    )
  }
  return frases.join(' ')
}

function linhasIndicador(anos, porAno, res, key, mensal, porMes) {
  const cols = ['criancas', 'adultos', 'mulheres', 'homens', 'total']
  const serie = mensal
    ? porMes.map((g) => [MESES[g.chave - 1], ...cols.map((c) => fmtNum(g[key][c]))])
    : anos.map((a) => [a, ...cols.map((c) => fmtNum(porAno[a]?.[key][c]))])
  if (serie.length > 1) serie.push(['Total', ...cols.map((c) => fmtNum(res[key][c]))])
  return serie
}

/**
 * 5.2 — Conciliação com os indicadores do SISC: explica porque a soma dos indicadores
 * desagregados do SISC é superior ao total de casos novos apresentado neste relatório.
 */
function conciliacaoComSisc({ c, n, anos, rows, periodo }) {
  const porAno = anos.map((a) => ({ ano: a, ...conciliacaoSisc(rows.filter((r) => r.y === a)) }))
  const ref = porAno[porAno.length - 1]
  const comDif = porAno.filter((x) => x.diferenca !== 0)
  const idade5 = ref.idade5 // último ano (os anos não se somam)
  const emAno = (x) => (anos.length > 1 ? ` em ${x.ano}` : '')

  c.push(h2('5.2. Conciliação com os indicadores do SISC'))
  c.push(
    corpo(
      'O total de casos novos apresentado neste relatório corresponde ao indicador oficial do SISC ' +
        '“Lepra | TRK - Total de casos novos”, em que cada doente é contado uma única vez. No entanto, ' +
        'quando se somam os oito indicadores desagregados do SISC “Novos casos de MB/PB, Adulto/Crianças, ' +
        'F/M”, obtém-se um valor superior' +
        (comDif.length
          ? ` (${fmtNum(ref.somaSisc)} em vez de ${fmtNum(ref.total)}${emAno(ref)}).`
          : '.'),
    ),
  )
  c.push(
    corpo(
      'A diferença deve-se a um erro na definição dos indicadores no SISC: os indicadores de adultos ' +
        'consideram a idade **igual ou superior a 15 anos** e os de crianças a idade **igual ou inferior ' +
        `a 15 anos**. Assim, cada caso novo com exactamente 15 anos é contado duas vezes, como adulto e ` +
        `como criança. Neste relatório segue-se a definição da OMS (criança: menos de ${IDADE_LIMITE_CRIANCA} ` +
        'anos), pelo que os casos com 15 anos são contados uma única vez, como adultos.',
    ),
  )
  c.push(
    legendaTabela(
      ++n.t,
      `Conciliação entre o total de casos novos e a soma dos indicadores desagregados do SISC — ${periodo}`,
    ),
  )
  c.push(
    tabela(
      [
        'Ano',
        'Total de casos novos (indicador oficial)',
        'Soma dos 8 indicadores desagregados do SISC',
        'Casos com 15 anos contados duas vezes',
        'Casos sem idade, sexo ou classificação',
      ],
      porAno.map((x) => [
        x.ano,
        fmtNum(x.total),
        fmtNum(x.somaSisc),
        x.idade15 ? { texto: `+${fmtNum(x.idade15)}`, cor: '9A3412', negrito: true } : '0',
        x.naoDesagregados ? `−${fmtNum(x.naoDesagregados)}` : '0',
      ]),
      [0.8, 1.6, 1.8, 1.6, 1.6],
    ),
  )
  c.push(
    notaFonte(
      'Fonte: SISC/DHIS2. Soma dos desagregados = casos com idade, sexo e classificação preenchidos + ' +
        'casos com 15 anos (contados duas vezes). Os casos sem idade, sexo ou classificação entram no total, ' +
        'mas não em nenhum indicador desagregado.',
    ),
  )
  c.push(
    corpo(
      `Os indicadores afectados são: ${INDICADORES_SISC_COM_SOBREPOSICAO.map((i) => `“${i}”`).join(', ')}. ` +
        'Recomenda-se à equipa responsável pelo SISC que corrija estes indicadores para que considerem ' +
        'como crianças apenas os doentes **até aos 14 anos**, ficando os de 15 anos contados só como ' +
        'adultos. Os indicadores de crianças com GD2 já seguem esta regra.' +
        (idade5
          ? ` O mesmo problema existe nos indicadores “Novos casos entre 6 e 15 anos”, que contam também ` +
            `as crianças de 5 anos (${fmtNum(idade5)}${emAno(ref)}), já incluídas em “Casos novos ≤ 5 anos”, e os ` +
            'jovens de 15 anos; devem passar a contar apenas as crianças dos 6 aos 14 anos.'
          : ''),
    ),
  )
  c.push(
    corpo(
      'Enquanto a correcção não for feita, qualquer quadro ou relatório do SISC que some os indicadores ' +
        'desagregados apresentará mais casos do que os efectivamente notificados, pelo que deve ser usado ' +
        'o indicador “Lepra | TRK - Total de casos novos” como referência para o total.',
    ),
  )
  return porAno
}

function recomendacoes(res, provs, emAno = '', conc = null) {
  const lista = []
  const taxaGd2 = pct(res.gd2.total, res.total)
  const nacional = provs.length > 1
  const provsGd2 = provs
    .filter((p) => p.total >= 20)
    .sort((a, b) => b.gd2.total / b.total - a.gd2.total / a.total)
    .slice(0, 3)

  lista.push(
    '**Reforçar a detecção precoce** de casos, através de campanhas de busca activa e da capacitação dos ' +
      'profissionais de saúde no reconhecimento dos sinais iniciais da doença, tendo em conta que ' +
      `${fmtPct(res.gd2.total, res.total)} dos casos novos${emAno} já apresentavam GD2 no diagnóstico` +
      (taxaGd2 > 10 ? ', valor que indica um atraso significativo no diagnóstico.' : '.'),
  )
  if (nacional && provsGd2.length) {
    lista.push(
      `**Priorizar intervenções nas províncias com maior proporção de GD2** entre os casos novos${emAno}: ` +
        provsGd2.map((p) => `${p.chave} (${fmtPct(p.gd2.total, p.total)})`).join(', ') +
        '.',
    )
  }
  if (nacional) {
    lista.push(
      '**Intensificar o rastreio de contactos e a vigilância activa** nas províncias com maior carga de ' +
        `casos novos (${provs
          .slice(0, 3)
          .map((p) => p.chave)
          .join(
            ', ',
          )}), assegurando o exame dos contactos domiciliares de todos os casos notificados.`,
    )
  } else {
    lista.push(
      '**Intensificar o rastreio de contactos e a vigilância activa** nos distritos com maior número de ' +
        'casos, assegurando o exame dos contactos domiciliares de todos os casos notificados.',
    )
  }
  if (res.gd2.criancas > 0) {
    lista.push(
      `**Investigar individualmente os ${fmtNum(res.gd2.criancas)} casos de crianças com GD2**${emAno}, ` +
        'identificando as causas do diagnóstico tardio e a fonte de infecção no agregado familiar.',
    )
  }
  if (pct(res.todos.criancas, res.total) >= 5) {
    lista.push(
      '**Reforçar as acções de educação para a saúde nas comunidades e escolas**, dado que as crianças ' +
        `representam ${fmtPct(res.todos.criancas, res.total)} dos casos novos${emAno}, o que indica transmissão ` +
        'activa recente.',
    )
  }
  const faltas = [
    ['idade', res.todos.semIdade],
    ['sexo', res.todos.semSexo],
    ['classificação MB/PB', res.semClassificacao],
    ['grau de deformidade', res.semAvaliacaoDeformidade],
  ].filter(([, v]) => v > 0)
  if (faltas.length) {
    lista.push(
      `**Melhorar a qualidade do registo no SISC**, em particular dos campos ${faltas
        .map(([n, v]) => `${n} (${fmtNum(v)} em falta)`)
        .join(
          ', ',
        )}${emAno ? ` (casos novos${emAno})` : ''}, através da supervisão e verificação periódica dos dados nas unidades sanitárias.`,
    )
  }
  if (conc && conc.idade15 > 0) {
    lista.push(
      '**Corrigir no SISC os indicadores de casos novos em crianças**, para que contem apenas os doentes ' +
        'até aos 14 anos: actualmente, os doentes com 15 anos são contados ' +
        `ao mesmo tempo como adultos e como crianças (${fmtNum(conc.idade15)} casos${emAno}), e a soma dos ` +
        `indicadores desagregados (${fmtNum(conc.somaSisc)}) excede o total real de casos novos (${fmtNum(conc.total)}).`,
    )
  }
  return lista
}

// ---------------------------------------------------------------------------
// Análise comparativa (vários anos): cada ano é apresentado lado a lado, sem somar
// ---------------------------------------------------------------------------
const NOMES_IND = {
  mb: ['Casos novos multibacilares (MB)', 'casos novos MB', 'MB'],
  pb: ['Casos novos paucibacilares (PB)', 'casos novos PB', 'PB'],
  gd2: ['Casos novos com grau 2 de deformidade (GD2)', 'casos novos com GD2', 'GD2'],
}
const listaAnos = (anos, f) => {
  const partes = anos.map((a) => `${f(a)} em ${a}`)
  return partes.length > 1
    ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
    : partes[0]
}
const tendencia = (serie) => {
  // classifica a evolução: crescente, decrescente ou oscilante
  let sobe = 0
  let desce = 0
  for (let i = 1; i < serie.length; i++) {
    if (serie[i] > serie[i - 1]) sobe++
    else if (serie[i] < serie[i - 1]) desce++
  }
  if (desce === 0 && sobe > 0) return 'tendência crescente em todos os anos'
  if (sobe === 0 && desce > 0) return 'tendência decrescente em todos os anos'
  return 'evolução oscilante entre anos'
}
const propCols = (anos, extra) => [3.2, ...anos.map(() => 1), ...extra]

function sumarioComparativo(k) {
  const { c, anos, porAno, ambitoTexto, periodo, rows } = k
  const a0 = anos[0]
  const a1 = anos[anos.length - 1]
  const r0 = porAno[a0]
  const r1 = porAno[a1]
  c.push(
    corpo(
      `O presente relatório apresenta uma **análise comparativa** dos casos novos de lepra notificados ` +
        `${ambitoTexto} nos anos ${anos.join(', ').replace(/, ([^,]*)$/, ' e $1')}, com base nos dados ` +
        'registados no SISC, plataforma DHIS2 do Ministério da Saúde. Para cada ano são apresentados os casos ' +
        'novos multibacilares (MB), paucibacilares (PB) e com grau 2 de deformidade (GD2), desagregados por ' +
        'idade e por sexo. Os anos são comparados entre si e não são somados.',
    ),
  )
  c.push(vazio(120))
  const item = (rotulo, f) => ({
    valor: fmtNum(f(r1)),
    rotulo: `${rotulo} em ${a1}`,
    nota: `${fmtVar(f(r0), f(r1))} face a ${a0} (${fmtNum(f(r0))})`,
  })
  c.push(
    quadroNumeros([
      item('Casos novos', (r) => r.total),
      item('MB', (r) => r.mb.total),
      item('PB', (r) => r.pb.total),
      item('GD2', (r) => r.gd2.total),
    ]),
  )
  c.push(vazio(160))
  c.push(corpo(`**Principais constatações (${periodo}):**`, { recuo: false, depois: 60 }))
  for (const f of observacoesComparativas(rows, anos)) c.push(marcador(f.texto))
}

function textoIndicadorComparativo(key, anos, porAno) {
  const [, nome] = NOMES_IND[key]
  const a0 = anos[0]
  const a1 = anos[anos.length - 1]
  const v = (a, campo = 'total') => porAno[a][key][campo]
  const serie = anos.map((a) => v(a))
  const max = anos[serie.indexOf(Math.max(...serie))]
  const min = anos[serie.indexOf(Math.min(...serie))]
  const frases = [
    `Foram registados ${listaAnos(anos, (a) => `**${fmtNum(v(a))}**`)} ${nome}, uma ${tendencia(serie)}. ` +
      `O valor mais elevado verificou-se em ${max} (${fmtNum(v(max))}) e o mais baixo em ${min} ` +
      `(${fmtNum(v(min))}). Entre ${a0} e ${a1} observou-se ${textoVariacao(v(a0), v(a1))}.`,
    `O peso deste indicador no total de casos novos passou de ${fmtPct(v(a0), porAno[a0].total)} em ${a0} ` +
      `para ${fmtPct(v(a1), porAno[a1].total)} em ${a1}.`,
    `Por grupo etário, os casos em crianças passaram de ${fmtNum(v(a0, 'criancas'))} para ` +
      `${fmtNum(v(a1, 'criancas'))} (${textoVariacao(v(a0, 'criancas'), v(a1, 'criancas'))}) e em adultos de ` +
      `${fmtNum(v(a0, 'adultos'))} para ${fmtNum(v(a1, 'adultos'))} ` +
      `(${textoVariacao(v(a0, 'adultos'), v(a1, 'adultos'))}). Por sexo, nas mulheres passaram de ` +
      `${fmtNum(v(a0, 'mulheres'))} para ${fmtNum(v(a1, 'mulheres'))} ` +
      `(${textoVariacao(v(a0, 'mulheres'), v(a1, 'mulheres'))}) e nos homens de ${fmtNum(v(a0, 'homens'))} ` +
      `para ${fmtNum(v(a1, 'homens'))} (${textoVariacao(v(a0, 'homens'), v(a1, 'homens'))}).`,
  ]
  if (key === 'gd2') {
    const tot = anos.reduce((s, a) => s + v(a, 'criancas'), 0)
    frases.push(
      tot > 0
        ? `Registaram-se crianças com GD2 em ${anos.filter((a) => v(a, 'criancas') > 0).length} dos ` +
            `${anos.length} anos analisados (${listaAnos(anos, (a) => fmtNum(v(a, 'criancas')))}), quando a ` +
            'meta da Organização Mundial da Saúde (OMS) é de zero casos de incapacidade de grau 2 em crianças.'
        : 'Não foram registadas crianças com GD2 em nenhum dos anos analisados, em linha com a meta da OMS.',
    )
  }
  return frases.join(' ')
}

function resultadosComparativos(k) {
  const { c, n, anos, porAno, ambito, ambitoTexto, periodo, rows, nacional, dataDados, graficos } =
    k
  const [gTendencia, gCategorias, gProvincias] = graficos
  const a0 = anos[0]
  const a1 = anos[anos.length - 1]
  const colVar = `Var. ${a0}–${a1}`
  const r = (a) => porAno[a]

  // 4.1 Comparação geral
  c.push(h2('4.1. Comparação geral dos indicadores'))
  c.push(
    corpo(
      `${ambitoTexto.charAt(0).toUpperCase() + ambitoTexto.slice(1)} foram notificados ` +
        `${listaAnos(anos, (a) => `**${fmtNum(r(a).total)}**`)} casos novos de lepra, o que representa ` +
        `${textoVariacao(r(a0).total, r(a1).total)} entre ${a0} e ${a1}. A Tabela ${n.t + 1} compara todos ` +
        'os indicadores em cada ano; a variação é expressa em percentagem para as contagens e em pontos ' +
        'percentuais (p.p.) para as proporções.',
    ),
  )
  c.push(
    legendaTabela(
      ++n.t,
      `Comparação dos indicadores de casos novos de lepra por ano — ${ambito}, ${periodo}`,
    ),
  )
  const destaques = []
  const linhas = METRICAS.map((m, i) => {
    if (m.destaque || m.key === 'total') destaques.push(i)
    return [
      m.label,
      ...anos.map((a) => fmtMetrica(m, m.f(r(a)))),
      fmtVariacaoMetrica(m, m.f(r(a0)), m.f(r(a1))),
    ]
  })
  c.push(
    tabela(['Indicador', ...anos, colVar], linhas, propCols(anos, [1.4]), { destacar: destaques }),
  )
  c.push(
    notaFonte(`Fonte: SISC/DHIS2, dados extraídos em ${dataDados}. p.p. = pontos percentuais.`),
  )

  const figTend = imagem(gTendencia?.dataUrl)
  if (figTend) {
    c.push(
      corpo(
        `A Figura ${n.f + 1} mostra a evolução dos casos novos MB, PB e com GD2 entre ${a0} e ${a1}.`,
      ),
    )
    c.push(figTend)
    c.push(legendaFigura(++n.f, `Casos novos MB, PB e com GD2 por ano — ${ambito}, ${periodo}`))
    c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
  }

  // 4.2–4.4 Indicadores
  const blocos = [
    ['mb', '4.2. Casos novos multibacilares (MB)'],
    ['pb', '4.3. Casos novos paucibacilares (PB)'],
    ['gd2', '4.4. Casos novos com grau 2 de deformidade (GD2)'],
  ]
  const cats = ['criancas', 'adultos', 'mulheres', 'homens', 'total']
  for (const [key, titulo] of blocos) {
    const [, , curto] = NOMES_IND[key]
    c.push(h2(titulo))
    c.push(corpo(textoIndicadorComparativo(key, anos, porAno)))
    c.push(
      legendaTabela(++n.t, `Casos novos ${curto} por ano, idade e sexo — ${ambito}, ${periodo}`),
    )
    c.push(
      tabela(
        ['Ano', 'Crianças', 'Adultos', 'Mulheres', 'Homens', 'Total'],
        [
          ...anos.map((a) => [a, ...cats.map((x) => fmtNum(r(a)[key][x]))]),
          [colVar, ...cats.map((x) => fmtVar(r(a0)[key][x], r(a1)[key][x]))],
        ],
        [1.6, 1, 1, 1, 1, 1],
        { linhaTotal: true },
      ),
    )
    c.push(
      notaFonte('Fonte: SISC/DHIS2. Idade e sexo são desagregações independentes do mesmo total.'),
    )
    c.push(
      legendaTabela(++n.t, `Casos novos ${curto} segundo a idade e o sexo, por ano — ${periodo}`),
    )
    const cruz = [
      ['Crianças — mulheres', 'criancasF'],
      ['Crianças — homens', 'criancasM'],
      ['Adultos — mulheres', 'adultosF'],
      ['Adultos — homens', 'adultosM'],
    ]
    c.push(
      tabela(
        ['Grupo', ...anos, colVar],
        cruz.map(([rot, campo]) => [
          rot,
          ...anos.map((a) => fmtNum(r(a)[key][campo])),
          fmtVar(r(a0)[key][campo], r(a1)[key][campo]),
        ]),
        propCols(anos, [1.4]),
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2.'))
  }

  const figCat = imagem(gCategorias?.dataUrl)
  if (figCat) {
    c.push(
      corpo(`A Figura ${n.f + 1} compara, ano a ano, os casos novos por faixa etária e por sexo.`, {
        antes: 120,
      }),
    )
    c.push(figCat)
    c.push(legendaFigura(++n.f, `Casos novos por faixa etária e por sexo, por ano — ${periodo}`))
    c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
  }

  // 4.5 Províncias
  if (nacional) {
    c.push(h2('4.5. Comparação por província'))
    const provs = provinciasPorAno(rows, anos)
    const dif = provs.map((p) => ({ ...p, d: p.valores[a1] - p.valores[a0] }))
    const sobem = dif.filter((p) => p.d > 0).sort((x, y) => y.d - x.d)
    const descem = dif.filter((p) => p.d < 0).sort((x, y) => x.d - y.d)
    const rotulo = (p) => `${p.provincia} (${p.d > 0 ? '+' : '−'}${fmtNum(Math.abs(p.d))})`
    c.push(
      corpo(
        `Em ${a1}, ${provs[0].provincia} registou o maior número de casos novos (${fmtNum(provs[0].valores[a1])}), ` +
          `seguida de ${provs
            .slice(1, 3)
            .map((p) => `${p.provincia} (${fmtNum(p.valores[a1])})`)
            .join(' e ')}. Entre ${a0} e ${a1}, ` +
          (sobem.length
            ? `${sobem.length} províncias registaram aumento de casos novos, com destaque para ${sobem
                .slice(0, 3)
                .map(rotulo)
                .join(', ')}`
            : 'nenhuma província registou aumento de casos novos') +
          (descem.length
            ? `, e ${descem.length} registaram redução, com destaque para ${descem.slice(0, 3).map(rotulo).join(', ')}.`
            : '.'),
      ),
    )
    const tabProv = (titulo, f) => {
      const lista = provinciasPorAno(rows, anos, f)
      const tot = (a) => lista.reduce((s, p) => s + p.valores[a], 0)
      c.push(legendaTabela(++n.t, `${titulo} por província e ano, ordenado por ${a1}`))
      c.push(
        tabela(
          ['Província', ...anos, colVar],
          [
            ...lista.map((p) => [
              p.provincia,
              ...anos.map((a) => fmtNum(p.valores[a])),
              fmtVar(p.valores[a0], p.valores[a1]),
            ]),
            ['Nacional', ...anos.map((a) => fmtNum(tot(a))), fmtVar(tot(a0), tot(a1))],
          ],
          propCols(anos, [1.4]),
          { linhaTotal: true },
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.'))
    }
    tabProv('Casos novos', (x) => x.total)
    const figProv = imagem(gProvincias?.dataUrl, 590, 400)
    if (figProv) {
      c.push(figProv)
      c.push(legendaFigura(++n.f, `Casos novos por província e ano — ${periodo}`))
      c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
    }
    c.push(
      corpo(
        `As Tabelas ${n.t + 1} a ${n.t + 3} apresentam a mesma comparação para os casos novos MB, PB e com GD2.`,
        { antes: 120 },
      ),
    )
    tabProv('Casos novos multibacilares (MB)', (x) => x.mb.total)
    tabProv('Casos novos paucibacilares (PB)', (x) => x.pb.total)
    tabProv('Casos novos com GD2', (x) => x.gd2.total)
  }
}

function qualidadeComparativa(k) {
  const { c, n, anos, porAno, periodo } = k
  c.push(
    corpo(
      'A fiabilidade das desagregações depende da completude dos registos. A Tabela ' +
        `${n.t + 1} apresenta, para cada ano, o número de casos novos com campos essenciais por preencher.`,
    ),
  )
  c.push(legendaTabela(++n.t, `Casos novos com campos essenciais em falta, por ano — ${periodo}`))
  c.push(
    tabela(
      [
        'Ano',
        'Casos novos',
        'Sem classificação MB/PB',
        'Sem idade',
        'Sem sexo',
        'Sem grau de deformidade',
      ],
      anos.map((a) => {
        const r = porAno[a]
        return [
          a,
          fmtNum(r.total),
          fmtNum(r.semClassificacao),
          fmtNum(r.todos.semIdade),
          fmtNum(r.todos.semSexo),
          fmtNum(r.semAvaliacaoDeformidade),
        ]
      }),
      [1, 1.2, 1.5, 1, 1, 1.5],
    ),
  )
  c.push(notaFonte('Fonte: SISC/DHIS2.'))
}

function conclusoesComparativas(k) {
  const { c, anos, porAno, ambitoTexto, nacional, rows } = k
  const a0 = anos[0]
  const a1 = anos[anos.length - 1]
  const r0 = porAno[a0]
  const r1 = porAno[a1]
  const serie = (f) => anos.map((a) => f(porAno[a]))
  c.push(
    corpo(
      `A comparação entre ${a0} e ${a1} mostra que os casos novos de lepra ${ambitoTexto} registaram ` +
        `${textoVariacao(r0.total, r1.total)} (de ${fmtNum(r0.total)} para ${fmtNum(r1.total)}), com ` +
        `${tendencia(serie((r) => r.total))}. Os casos multibacilares registaram ` +
        `${textoVariacao(r0.mb.total, r1.mb.total)} e os paucibacilares ${textoVariacao(r0.pb.total, r1.pb.total)}; ` +
        `as formas MB continuam a predominar (${fmtPct(r1.mb.total, r1.total)} em ${a1}), o que indica a ` +
        'persistência de fontes de transmissão na comunidade.',
    ),
  )
  const g0 = pct(r0.gd2.total, r0.total)
  const g1 = pct(r1.gd2.total, r1.total)
  c.push(
    corpo(
      `A proporção de casos novos com GD2 passou de ${fmtPct(r0.gd2.total, r0.total)} em ${a0} para ` +
        `${fmtPct(r1.gd2.total, r1.total)} em ${a1}` +
        (g1 < g0
          ? ', o que sugere alguma melhoria na detecção precoce, embora o valor se mantenha elevado.'
          : g1 > g0
            ? ', o que indica agravamento do diagnóstico tardio.'
            : ', sem melhoria na detecção precoce.') +
        (anos.some((a) => porAno[a].gd2.criancas > 0)
          ? ` A ocorrência de crianças com GD2 (${listaAnos(anos, (a) => fmtNum(porAno[a].gd2.criancas))}) ` +
            'continua a afastar o país da meta da OMS.'
          : ''),
    ),
  )
  let texto =
    `A proporção de crianças entre os casos novos passou de ${fmtPct(r0.todos.criancas, r0.total)} para ` +
    `${fmtPct(r1.todos.criancas, r1.total)}, confirmando a transmissão recente da doença.`
  if (nacional) {
    const provs = provinciasPorAno(rows, anos)
    texto +=
      ` As províncias de ${provs
        .slice(0, 3)
        .map((p) => p.provincia)
        .join(', ')} mantêm a maior carga de casos novos em ${a1}, ` +
      'justificando intervenções geograficamente focalizadas.'
  }
  c.push(corpo(texto))
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------
/**
 * @param {object} o
 * @param {Array} o.rows  linhas já filtradas (anos + província)
 * @param {string[]} o.anos
 * @param {string} o.ambito  'Nacional' ou 'Província de X'
 * @param {object} o.fontesPorAno
 * @param {object} o.info  informação do sistema (data de actualização)
 * @param {Array<{titulo:string,dataUrl:string}>} o.graficos  [tendência, categorias, províncias]
 * @param {string} [o.elaboradoPor]
 */
export async function gerarRelatorio({
  rows,
  anos,
  ambito,
  fontesPorAno,
  info,
  graficos = [],
  elaboradoPor,
}) {
  anos = [...anos].sort()
  const res = resumir(rows)
  const periodo = intervaloAnos(anos)
  const mensal = anos.length === 1 && rows.some((r) => Number.isInteger(r.m))
  const porAnoMap = Object.fromEntries(resumirPor(rows, 'y').map((g) => [g.chave, g]))
  // todos os anos seleccionados, mesmo sem registos (evita lacunas na comparação)
  const porAno = Object.fromEntries(
    anos.map((a) => [a, porAnoMap[a] || { chave: a, ...resumir([]) }]),
  )
  const porMesMap = Object.fromEntries(resumirPor(rows, 'm').map((g) => [g.chave, g]))
  const porMes = Array.from(
    { length: 12 },
    (_, i) => porMesMap[i + 1] || { chave: i + 1, ...resumir([]) },
  )
  const provs = resumirPor(rows, 'p').sort((a, b) => b.total - a.total)
  const nacional = provs.length > 1
  // vários anos: análise comparativa (cada ano lado a lado, sem somar)
  const comparativo = anos.length > 1
  const anoFinal = anos[anos.length - 1]
  const comAnexo = nacional && anos.length > 1 && anos.length <= 8 && !comparativo

  const agora = new Date()
  const FUSO = 'Africa/Maputo' // datas sempre na hora de Moçambique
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
  const dataDados = info?.ultimaActualizacaoAnalytics
    ? new Date(info.ultimaActualizacaoAnalytics).toLocaleString('pt-PT', {
        timeZone: FUSO,
        dateStyle: 'long',
        timeStyle: 'short',
      })
    : '—'
  const anoCorrente = String(agora.getFullYear())
  const parcial = anos.includes(anoCorrente)
  const ambitoTexto = ambito === 'Nacional' ? 'a nível nacional' : `na ${ambito}`
  const [gTendencia, gCategorias, gProvincias] = graficos

  let nT = 0
  let nF = 0
  const c = []
  const n = { t: 0, f: 0 }
  const k = {
    c,
    n,
    anos,
    porAno,
    rows,
    ambito,
    ambitoTexto,
    periodo,
    nacional,
    dataDados,
    graficos,
  }

  // ======================= 1. SUMÁRIO EXECUTIVO =======================
  c.push(h1('1. Sumário executivo'))
  if (comparativo) sumarioComparativo(k)
  else {
    c.push(
      corpo(
        `O presente relatório descreve a situação dos casos novos de lepra notificados ${ambitoTexto} no ` +
          `período ${periodo}, com base nos dados registados no SISC, plataforma DHIS2 do Ministério da Saúde. ` +
          'São apresentados os casos novos multibacilares (MB), paucibacilares (PB) e com grau 2 de deformidade ' +
          '(GD2), desagregados por idade (crianças e adultos) e por sexo (mulheres e homens).',
      ),
    )
    c.push(vazio(120))
    c.push(
      quadroNumeros([
        { valor: fmtNum(res.total), rotulo: 'Casos novos', nota: periodo },
        {
          valor: fmtNum(res.mb.total),
          rotulo: 'Multibacilares',
          nota: fmtPct(res.mb.total, res.total),
        },
        {
          valor: fmtNum(res.pb.total),
          rotulo: 'Paucibacilares',
          nota: fmtPct(res.pb.total, res.total),
        },
        { valor: fmtNum(res.gd2.total), rotulo: 'Com GD2', nota: fmtPct(res.gd2.total, res.total) },
      ]),
    )
    c.push(vazio(160))
    c.push(corpo('**Principais constatações:**', { recuo: false, depois: 60 }))
    c.push(
      marcador(
        `Foram notificados **${fmtNum(res.total)} casos novos**, dos quais ${fmtPct(res.mb.total, res.total)} ` +
          'multibacilares, as formas com maior carga bacilar e potencial de transmissão.',
      ),
    )
    if (anos.length > 1) {
      const a0 = porAno[anos[0]]?.total || 0
      const a1 = porAno[anos[anos.length - 1]]?.total || 0
      c.push(
        marcador(
          `Entre ${anos[0]} e ${anos[anos.length - 1]} registou-se ${textoVariacao(a0, a1)} no número anual ` +
            `de casos novos (de ${fmtNum(a0)} para ${fmtNum(a1)}).`,
        ),
      )
    }
    c.push(
      marcador(
        `**${fmtPct(res.gd2.total, res.total)} dos casos novos apresentavam GD2** no diagnóstico ` +
          `(${fmtNum(res.gd2.total)} casos), o que evidencia diagnóstico tardio.`,
      ),
    )
    c.push(
      marcador(
        `As crianças representam ${fmtPct(res.todos.criancas, res.total)} dos casos novos ` +
          `(${fmtNum(res.todos.criancas)}), das quais **${fmtNum(res.gd2.criancas)} com GD2**.`,
      ),
    )
    const sexoConhecido = res.todos.mulheres + res.todos.homens
    c.push(
      marcador(
        `Os homens representam ${fmtPct(res.todos.homens, sexoConhecido)} e as mulheres ` +
          `${fmtPct(res.todos.mulheres, sexoConhecido)} dos casos novos com sexo registado.`,
      ),
    )
    if (nacional) {
      const top = provs.slice(0, 3)
      c.push(
        marcador(
          `${top.map((p) => p.chave).join(', ')} concentram ` +
            `${fmtPct(
              top.reduce((s, p) => s + p.total, 0),
              res.total,
            )} dos casos novos.`,
        ),
      )
    }
  }

  // ======================= 2. INTRODUÇÃO =======================
  c.push(h1('2. Introdução', { quebra: true }))
  c.push(
    corpo(
      'A lepra (hanseníase) é uma doença infecciosa crónica causada pelo Mycobacterium leprae, que afecta ' +
        'principalmente a pele e os nervos periféricos. Quando não é diagnosticada e tratada atempadamente, ' +
        'pode provocar incapacidades físicas permanentes, com importantes consequências sociais e económicas ' +
        'para os doentes e as suas famílias.',
    ),
  )
  c.push(
    corpo(
      'Para fins de tratamento, os casos são classificados operacionalmente em paucibacilares (PB) e ' +
        'multibacilares (MB). O grau 2 de deformidade (GD2) no momento do diagnóstico é um indicador de ' +
        'detecção tardia, enquanto a proporção de crianças entre os casos novos reflecte a transmissão ' +
        'recente da doença na comunidade.',
    ),
  )
  c.push(
    corpo(
      comparativo
        ? 'O objectivo deste relatório é apresentar à Direcção Nacional de Saúde Pública uma análise ' +
            `comparativa da evolução dos casos novos de lepra ${ambitoTexto} entre ${anos[0]} e ${anoFinal}, ` +
            'identificando as mudanças ocorridas em cada indicador, de modo a apoiar a tomada de decisão e o ' +
            'planeamento das intervenções de controlo da doença.'
        : 'O objectivo deste relatório é apresentar à Direcção Nacional de Saúde Pública a situação dos ' +
            `casos novos de lepra ${ambitoTexto} no período ${periodo}, de modo a apoiar a tomada de decisão ` +
            'e o planeamento das intervenções de controlo da doença.',
    ),
  )

  // ======================= 3. METODOLOGIA =======================
  c.push(h1('3. Metodologia'))
  c.push(
    corpo(
      'Os dados foram extraídos do SISC, plataforma baseada no DHIS2, a partir dos registos individuais de ' +
        `doentes de lepra. A última actualização dos dados de análise ocorreu em ${dataDados}. Foram ` +
        'aplicadas as seguintes definições:',
    ),
  )
  for (const d of [
    '**Caso novo:** doente registado com o tipo de caso "Caso novo" (excluem-se recaídas e retratamentos).',
    '**Multibacilar (MB) / Paucibacilar (PB):** de acordo com a classificação registada no diagnóstico.',
    `**Criança:** idade inferior a ${IDADE_LIMITE_CRIANCA} anos; **adulto:** ${IDADE_LIMITE_CRIANCA} anos ou mais.`,
    '**Grau 2 de deformidade (GD2):** grau máximo de deformidade igual a 2 na avaliação feita no diagnóstico.',
    '**Período de referência:** o caso é contabilizado no ano (e mês) da data do registo de admissão.',
    ...(comparativo
      ? [
          '**Análise comparativa:** cada indicador é apresentado separadamente para cada ano; a variação ' +
            'entre o primeiro e o último ano é expressa em percentagem (contagens) ou em pontos percentuais ' +
            '(proporções).',
        ]
      : []),
  ])
    c.push(marcador(d))
  c.push(
    corpo(
      'As desagregações por idade e por sexo são independentes e referem-se ao mesmo total; os casos sem ' +
        'idade ou sem sexo registado não são incluídos na desagregação correspondente.',
      { antes: 120 },
    ),
  )
  const usados = [...new Set(Object.values(fontesPorAno || {}).flat())]
  if (usados.length) {
    c.push(
      corpo(
        `Programa do SISC utilizado: ${usados.map((f) => FONTES[f]).join(' e ')}. O SISC possui dois ` +
          'programas de registo de lepra; os registos do programa de eventos (2015–2021) foram migrados para ' +
          'o tracker, que contém a série histórica completa.',
      ),
    )
  }
  if (parcial) {
    c.push(
      corpo(
        `**Nota:** os dados de ${anoCorrente} são parciais, uma vez que o ano ainda não terminou à data de ` +
          'extracção, e podem ser revistos com a introdução de registos em atraso.',
      ),
    )
  }

  // ======================= 4. RESULTADOS =======================
  c.push(h1('4. Resultados'))
  n.t = nT
  n.f = nF
  if (comparativo) {
    resultadosComparativos(k)
    nT = n.t
    nF = n.f
  } else {
    c.push(h2('4.1. Visão geral'))
    c.push(
      corpo(
        `No período ${periodo} foram notificados ${ambitoTexto} **${fmtNum(res.total)} casos novos** de lepra. ` +
          `A Tabela ${nT + 1} resume os principais indicadores.`,
      ),
    )
    c.push(
      legendaTabela(++nT, `Indicadores-chave dos casos novos de lepra — ${ambito}, ${periodo}`),
    )
    c.push(
      tabela(
        ['Indicador', 'N.º de casos', '% dos casos novos'],
        [
          ['Total de casos novos', fmtNum(res.total), '100%'],
          ['Multibacilares (MB)', fmtNum(res.mb.total), fmtPct(res.mb.total, res.total)],
          ['Paucibacilares (PB)', fmtNum(res.pb.total), fmtPct(res.pb.total, res.total)],
          [
            'Com grau 2 de deformidade (GD2)',
            fmtNum(res.gd2.total),
            fmtPct(res.gd2.total, res.total),
          ],
          [
            `Crianças (< ${IDADE_LIMITE_CRIANCA} anos)`,
            fmtNum(res.todos.criancas),
            fmtPct(res.todos.criancas, res.total),
          ],
          ['Crianças com GD2', fmtNum(res.gd2.criancas), fmtPct(res.gd2.criancas, res.total)],
          ['Mulheres', fmtNum(res.todos.mulheres), fmtPct(res.todos.mulheres, res.total)],
          ['Homens', fmtNum(res.todos.homens), fmtPct(res.todos.homens, res.total)],
        ],
        [5, 2, 2],
      ),
    )
    c.push(notaFonte(`Fonte: SISC/DHIS2, dados extraídos em ${dataDados}.`))

    const figTend = imagem(gTendencia?.dataUrl)
    if (figTend) {
      c.push(
        corpo(
          `A Figura ${nF + 1} apresenta a evolução ${mensal ? 'mensal' : 'anual'} dos casos novos MB, PB e com GD2.`,
        ),
      )
      c.push(figTend)
      c.push(
        legendaFigura(
          ++nF,
          `Evolução ${mensal ? 'mensal' : 'anual'} dos casos novos — ${ambito}, ${periodo}`,
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
    }

    // 4.2–4.4 Indicadores
    const blocos = [
      ['mb', '4.2. Casos novos multibacilares (MB)', 'Casos novos MB'],
      ['pb', '4.3. Casos novos paucibacilares (PB)', 'Casos novos PB'],
      ['gd2', '4.4. Casos novos com grau 2 de deformidade (GD2)', 'Casos novos com GD2'],
    ]
    for (const [key, titulo, curto] of blocos) {
      const b = res[key]
      c.push(h2(titulo))
      c.push(corpo(textoIndicador(key, b, res.total, porAno, anos)))
      c.push(
        legendaTabela(
          ++nT,
          `${curto} por ${mensal ? 'mês' : 'ano'}, idade e sexo — ${ambito}, ${periodo}`,
        ),
      )
      c.push(
        tabela(
          [mensal ? 'Mês' : 'Ano', 'Crianças', 'Adultos', 'Mulheres', 'Homens', 'Total'],
          linhasIndicador(anos, porAno, res, key, mensal, porMes),
          [1.3, 1, 1, 1, 1, 1],
          { linhaTotal: mensal || anos.length > 1 },
        ),
      )
      c.push(
        notaFonte(
          'Fonte: SISC/DHIS2. Idade e sexo são desagregações independentes do mesmo total.',
        ),
      )
      c.push(legendaTabela(++nT, `${curto} segundo a idade e o sexo — ${periodo}`))
      c.push(
        tabela(
          ['Grupo etário', 'Mulheres', 'Homens', 'Total'],
          [
            [
              `Crianças (< ${IDADE_LIMITE_CRIANCA} anos)`,
              fmtNum(b.criancasF),
              fmtNum(b.criancasM),
              fmtNum(b.criancas),
            ],
            [
              `Adultos (≥ ${IDADE_LIMITE_CRIANCA} anos)`,
              fmtNum(b.adultosF),
              fmtNum(b.adultosM),
              fmtNum(b.adultos),
            ],
            ['Total', fmtNum(b.mulheres), fmtNum(b.homens), fmtNum(b.total)],
          ],
          [2.4, 1, 1, 1],
          { linhaTotal: true },
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.'))
    }

    const figCat = imagem(gCategorias?.dataUrl)
    if (figCat) {
      c.push(
        corpo(`A Figura ${nF + 1} compara os três indicadores por faixa etária e por sexo.`, {
          antes: 120,
        }),
      )
      c.push(figCat)
      c.push(
        legendaFigura(
          ++nF,
          `Casos novos MB, PB e com GD2 por faixa etária e por sexo — ${periodo}`,
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
    }

    // 4.5 Províncias
    if (nacional) {
      c.push(h2('4.5. Distribuição por província'))
      const top = provs[0]
      const provGd2 = provs
        .filter((p) => p.total >= 20)
        .sort((a, b) => b.gd2.total / b.total - a.gd2.total / a.total)[0]
      c.push(
        corpo(
          `A distribuição geográfica dos casos novos é marcadamente desigual. ${top.chave} regista o maior ` +
            `número de casos novos (${fmtNum(top.total)}; ${fmtPct(top.total, res.total)} do total), seguida de ` +
            `${provs
              .slice(1, 3)
              .map((p) => `${p.chave} (${fmtNum(p.total)})`)
              .join(' e ')}.` +
            (provGd2
              ? ` Entre as províncias com pelo menos 20 casos novos, ${provGd2.chave} apresenta a maior ` +
                `proporção de GD2 (${fmtPct(provGd2.gd2.total, provGd2.total)}).`
              : ''),
        ),
      )
      c.push(legendaTabela(++nT, `Casos novos por província, por ordem decrescente — ${periodo}`))
      c.push(
        tabela(
          ['Província', 'MB', 'PB', 'GD2', '% GD2', 'Crianças', 'Total'],
          [
            ...provs.map((g) => [
              g.chave,
              fmtNum(g.mb.total),
              fmtNum(g.pb.total),
              fmtNum(g.gd2.total),
              fmtPct(g.gd2.total, g.total),
              fmtNum(g.todos.criancas),
              fmtNum(g.total),
            ]),
            [
              'Total',
              fmtNum(res.mb.total),
              fmtNum(res.pb.total),
              fmtNum(res.gd2.total),
              fmtPct(res.gd2.total, res.total),
              fmtNum(res.todos.criancas),
              fmtNum(res.total),
            ],
          ],
          [2.2, 1, 1, 1, 1, 1.1, 1],
          { linhaTotal: true },
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.'))
      const figProv = imagem(gProvincias?.dataUrl, 590, 307)
      if (figProv) {
        c.push(figProv)
        c.push(legendaFigura(++nF, `Casos novos MB e PB por província — ${periodo}`))
        c.push(notaFonte('Fonte: SISC/DHIS2.', { centrar: true }))
      }
    }
  }

  // ======================= 5. QUALIDADE DOS DADOS =======================
  c.push(h1('5. Qualidade dos dados'))
  c.push(h2('5.1. Completude dos registos'))
  n.t = nT
  if (comparativo) {
    qualidadeComparativa(k)
    nT = n.t
  } else {
    c.push(
      corpo(
        'A fiabilidade das desagregações depende da completude dos registos. A Tabela ' +
          `${nT + 1} apresenta o número de casos novos com campos essenciais por preencher.`,
      ),
    )
    c.push(legendaTabela(++nT, `Completude dos campos essenciais dos casos novos — ${periodo}`))
    const comp = (v) =>
      `${(Math.floor((1 - v / (res.total || 1)) * 1000) / 10).toLocaleString('pt-PT')}%`
    c.push(
      tabela(
        ['Campo', 'Casos sem registo', 'Completude'],
        [
          ['Classificação MB/PB', fmtNum(res.semClassificacao), comp(res.semClassificacao)],
          ['Idade', fmtNum(res.todos.semIdade), comp(res.todos.semIdade)],
          ['Sexo', fmtNum(res.todos.semSexo), comp(res.todos.semSexo)],
          [
            'Grau de deformidade no diagnóstico',
            fmtNum(res.semAvaliacaoDeformidade),
            comp(res.semAvaliacaoDeformidade),
          ],
        ],
        [4, 2, 2],
      ),
    )
    c.push(notaFonte('Fonte: SISC/DHIS2.'))
  }
  n.t = nT
  const conc = conciliacaoComSisc(k)
  nT = n.t
  const concFinal = conc[conc.length - 1]

  // ======================= 6. CONCLUSÕES =======================
  c.push(h1('6. Conclusões'))
  if (comparativo) conclusoesComparativas(k)
  else {
    c.push(
      corpo(
        `A lepra continua a constituir um problema de saúde pública ${ambitoTexto}, com ${fmtNum(res.total)} ` +
          `casos novos notificados no período ${periodo}. O predomínio das formas multibacilares ` +
          `(${fmtPct(res.mb.total, res.total)}) indica a persistência de fontes de transmissão na comunidade.`,
      ),
    )
    c.push(
      corpo(
        `A proporção de casos com GD2 no diagnóstico (${fmtPct(res.gd2.total, res.total)}) revela que uma ` +
          'parte importante dos doentes é diagnosticada tardiamente, já com incapacidades instaladas' +
          (res.gd2.criancas > 0
            ? `, situação agravada pela ocorrência de ${fmtNum(res.gd2.criancas)} casos de GD2 em crianças.`
            : '.'),
      ),
    )
    c.push(
      corpo(
        `A presença de ${fmtNum(res.todos.criancas)} crianças entre os casos novos ` +
          `(${fmtPct(res.todos.criancas, res.total)}) confirma a ocorrência de transmissão recente` +
          (nacional
            ? `, e a concentração dos casos em ${provs
                .slice(0, 3)
                .map((p) => p.chave)
                .join(', ')} aponta para a necessidade de intervenções geograficamente focalizadas.`
            : '.'),
      ),
    )
  }

  // ======================= 7. RECOMENDAÇÕES =======================
  c.push(h1('7. Recomendações'))
  c.push(corpo('Com base nos resultados apresentados, recomenda-se:', { recuo: false, depois: 80 }))
  const recs = comparativo
    ? recomendacoes(
        porAno[anoFinal] || resumir([]),
        resumirPor(
          rows.filter((r) => r.y === anoFinal),
          'p',
        ).sort((a, b) => b.total - a.total),
        ` em ${anoFinal}`,
        concFinal,
      )
    : recomendacoes(res, provs, '', concFinal)
  for (const r of recs) c.push(numerado(r))

  // ======================= ASSINATURAS =======================
  c.push(...blocoAssinaturas({ hoje, elaboradoPor }))

  // ======================= ANEXO =======================
  if (comAnexo) {
    c.push(h1('Anexo. Casos novos por província e ano', { quebra: true }))
    c.push(
      corpo(
        'As tabelas seguintes apresentam a série anual por província, para apoio ao planeamento provincial.',
      ),
    )
    const filtros = [
      ['Total de casos novos', () => true],
      ['Casos novos multibacilares (MB)', (r) => r.c === 'MB'],
      ['Casos novos com GD2', (r) => r.d === 2],
    ]
    for (const [curto, filtro] of filtros) {
      const sub = rows.filter(filtro)
      c.push(legendaTabela(++nT, `${curto} por província e ano`))
      c.push(
        tabela(
          ['Província', ...anos, 'Total'],
          [
            ...provs.map((p) => [
              p.chave,
              ...anos.map((a) => fmtNum(soma(sub.filter((r) => r.p === p.chave && r.y === a)))),
              fmtNum(soma(sub.filter((r) => r.p === p.chave))),
            ]),
            [
              'Total',
              ...anos.map((a) => fmtNum(soma(sub.filter((r) => r.y === a)))),
              fmtNum(soma(sub)),
            ],
          ],
          [2.2, ...anos.map(() => 1), 1.1],
          { linhaTotal: true },
        ),
      )
      c.push(notaFonte('Fonte: SISC/DHIS2.'))
    }
  }

  // ======================= CAPA =======================
  const capa = [
    ...cabecalhoCapa(),
    new Paragraph({
      spacing: { before: 1700, after: 240 },
      border: { top: { style: BorderStyle.SINGLE, size: 12, color: AZUL, space: 12 } },
      children: [],
    }),
    centrado(comparativo ? 'RELATÓRIO DE ANÁLISE COMPARATIVA' : 'RELATÓRIO DESCRITIVO', {
      negrito: true,
      tamanho: 40,
      cor: AZUL,
      depois: 200,
    }),
    centrado(
      comparativo ? `Casos Novos de Lepra, ${periodo}` : 'Situação dos Casos Novos de Lepra',
      {
        negrito: true,
        tamanho: 30,
        cor: AZUL,
        depois: 240,
      },
    ),
    centrado('Casos novos multibacilares, paucibacilares e com grau 2 de deformidade,', {
      italico: true,
    }),
    centrado('desagregados por idade e por sexo', { italico: true, depois: 240 }),
    new Paragraph({
      spacing: { before: 0, after: 1200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: AZUL, space: 12 } },
      children: [],
    }),
    centrado(`Âmbito: ${ambito}`, { negrito: true, depois: 100 }),
    centrado(
      `Período de análise: ${periodo}${parcial ? ` (${anoCorrente} com dados parciais)` : ''}`,
      {
        depois: 100,
      },
    ),
    centrado('Fonte de dados: SISC (DHIS2)'),
    new Paragraph({ spacing: { before: 1500 }, children: [] }),
    centrado(`Maputo, ${mesAno}`),
  ]

  // ======================= FICHA TÉCNICA + ÍNDICE =======================
  const indice = [
    '1. Sumário executivo',
    '2. Introdução',
    '3. Metodologia',
    '4. Resultados',
    '5. Qualidade dos dados',
    '6. Conclusões',
    '7. Recomendações',
    ...(comAnexo ? ['Anexo. Casos novos por província e ano'] : []),
  ]
  const tituloPagina = (t, antes = 0) =>
    new Paragraph({
      spacing: { before: antes, after: 240 },
      children: [new TextRun({ text: t, bold: true, size: 28, color: AZUL })],
    })
  const ficha = [
    new Paragraph({ children: [new PageBreak()] }),
    tituloPagina('FICHA TÉCNICA'),
    tabela(
      ['Campo', 'Descrição'],
      [
        ['Destinatário', 'Director(a) Nacional de Saúde Pública'],
        [
          'Assunto',
          comparativo
            ? `Análise comparativa dos casos novos de lepra (MB, PB e GD2), ${anos.join(', ')}`
            : 'Situação dos casos novos de lepra (MB, PB e GD2)',
        ],
        ['Âmbito geográfico', ambito],
        ['Período de análise', periodo],
        ['Fonte de dados', 'SISC (plataforma DHIS2 do Ministério da Saúde)'],
        ['Data de extracção dos dados', dataDados],
        ['Elaborado por', elaboradoPor || '—'],
        ['Data do relatório', hoje],
      ],
      [3, 6],
      { textoEsquerda: true },
    ),
    tituloPagina('ÍNDICE', 600),
    ...indice.map(
      (t) => new Paragraph({ spacing: { line: LINHA_15, after: 0 }, children: [new TextRun(t)] }),
    ),
    tituloPagina('LISTA DE SIGLAS', 600),
    ...[
      ['DHIS2', 'District Health Information System - version 2'],
      ['GD2', 'Grau de Deformidade 2'],
      ['MB', 'Multibacilar'],
      ['OMS', 'Organização Mundial da Saúde'],
      ['PB', 'Paucibacilar'],
      ['SISC', 'Sistema de Informação de Saúde Comunitário'],
    ].map(
      ([s, d]) =>
        new Paragraph({
          spacing: { line: LINHA_15, after: 0 },
          tabStops: [{ type: TabStopType.LEFT, position: 1418 }],
          children: [
            new TextRun({ text: s, bold: true }),
            new TextRun({ children: [new Tab(), d] }),
          ],
        }),
    ),
    new Paragraph({ children: [new PageBreak()] }),
  ]

  return montarDocumento({
    autor: elaboradoPor,
    titulo: `${comparativo ? 'Análise Comparativa' : 'Relatório Descritivo'} — Casos Novos de Lepra — ${ambito}, ${periodo}`,
    cabecalho: `Casos novos de lepra — ${ambito}, ${periodo}`,
    filhos: [...capa, ...ficha, ...c],
  })
}

/** Documento A4 com a formatação institucional (Times New Roman 12, 1,5, justificado). */
export function montarDocumento({ autor, titulo, cabecalho, filhos }) {
  const cinza = (t) => new TextRun({ text: t, size: T9, color: '7F7F7F' })
  const doc = new Document({
    creator: autor || 'Direcção Nacional de Saúde Pública',
    title: titulo,
    description: 'Relatório gerado a partir do SISC (DHIS2)',
    styles: {
      default: {
        document: {
          run: { font: FONTE, size: T12 },
          paragraph: { spacing: { line: LINHA_15 } },
        },
        heading1: {
          run: { font: FONTE, size: 28, bold: true, color: AZUL, allCaps: true },
          paragraph: {
            spacing: { before: 360, after: 200, line: LINHA_15 },
            keepNext: true,
            keepLines: true,
          },
        },
        heading2: {
          run: { font: FONTE, size: T12, bold: true, color: AZUL },
          paragraph: {
            spacing: { before: 280, after: 120, line: LINHA_15 },
            keepNext: true,
            keepLines: true,
          },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'marcadores',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 709, hanging: 357 } }, run: { font: FONTE } },
            },
          ],
        },
        {
          reference: 'recomendacoes',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 709, hanging: 425 } }, run: { font: FONTE } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          titlePage: true, // capa sem cabeçalho nem rodapé
          page: { size: PAGINA, margin: MARGENS },
        },
        headers: {
          first: new Header({ children: [new Paragraph({ children: [] })] }),
          default: new Header({
            children: [
              new Paragraph({
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF', space: 4 },
                },
                tabStops: [{ type: TabStopType.RIGHT, position: LARGURA }],
                spacing: { line: 240 },
                children: [
                  cinza('Ministério da Saúde · Direcção Nacional de Saúde Pública'),
                  new TextRun({ children: [new Tab()], size: T9 }),
                  cinza(cabecalho),
                ],
              }),
            ],
          }),
        },
        footers: {
          first: new Footer({ children: [new Paragraph({ children: [] })] }),
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { line: 240 },
                children: [
                  cinza('Página '),
                  new TextRun({ children: [PageNumber.CURRENT], size: T9, color: '7F7F7F' }),
                  cinza(' de '),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: T9, color: '7F7F7F' }),
                ],
              }),
            ],
          }),
        },
        children: filhos,
      },
    ],
  })
  return Packer.toBuffer(doc)
}

export {
  AZUL,
  LARGURA,
  LINHA_15,
  T10,
  T12,
  centrado,
  corpo,
  h1,
  h2,
  legendaTabela,
  marcador,
  notaFonte,
  numerado,
  quadroNumeros,
  tabela,
  vazio,
}
