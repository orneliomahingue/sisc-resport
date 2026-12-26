// Opções ECharts usadas no dashboard e na exportação de imagens para o Word.
import * as echarts from 'echarts'
import { CATEGORIAS, INDICADORES, MESES, fmtNum } from './lepra.js'

// Paleta categórica validada (slots 1–3): a cor acompanha sempre o mesmo indicador.
export const CORES = { mb: '#257de0', pb: '#f47230', gd2: '#00b894' }
// Tons (escuro / claro) da mesma cor para as desagregações dentro de um indicador
export const TONS = {
  mb: ['#1757ac', '#84b9f3'],
  pb: ['#b8501c', '#f9ab83'],
  gd2: ['#00745d', '#7fdcc9'],
}

const TINTA = '#191919'
const TINTA2 = '#666666'
const GRELHA = '#eceff3'
const EIXO = '#c2c2c2'
const SUPERFICIE = '#ffffff'
const FONTE = 'Inter, Roboto, "Segoe UI", system-ui, sans-serif'

const nf = fmtNum
const rotulo = (g, mensal) => (mensal ? MESES[g.chave - 1] : String(g.chave))

/** Arredonda para cima para um valor "redondo" (1, 2, 2.5, 5 × 10^n). */
function tectoRedondo(v) {
  if (v <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 2.5, 5, 10].map((f) => f * mag).find((x) => x >= v)
}

function tooltip(extra = {}) {
  return {
    trigger: 'axis',
    backgroundColor: SUPERFICIE,
    borderColor: '#e3e7ee',
    borderWidth: 1,
    padding: [8, 12],
    extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(16,24,40,.12);',
    textStyle: { color: TINTA, fontSize: 12, fontFamily: FONTE },
    valueFormatter: nf,
    axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(16,24,40,0.04)' } },
    ...extra,
  }
}

function base() {
  return {
    backgroundColor: SUPERFICIE,
    textStyle: { fontFamily: FONTE, color: TINTA },
    legend: {
      top: 0,
      right: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      itemGap: 16,
      textStyle: { color: TINTA2, fontSize: 12 },
    },
    grid: { left: 4, right: 16, top: 36, bottom: 4, containLabel: true },
    tooltip: tooltip(),
    animationDuration: 500,
  }
}

/** Título opcional: só nas imagens exportadas (no dashboard o título está no cartão). */
function comTitulo(o, titulo, topoGrelha = 56) {
  if (!titulo) return o
  o.title = { text: titulo, left: 0, textStyle: { fontSize: 14, fontWeight: 600, color: TINTA } }
  o.legend.top = 4
  if (!Array.isArray(o.grid)) o.grid.top = topoGrelha
  return o
}

const eixoCat = (dados, extra = {}) => ({
  type: 'category',
  data: dados,
  axisLine: { lineStyle: { color: EIXO } },
  axisTick: { show: false },
  axisLabel: { color: TINTA2, fontSize: 11 },
  ...extra,
})
const eixoVal = (extra = {}) => ({
  type: 'value',
  splitLine: { lineStyle: { color: GRELHA } },
  axisLabel: { color: TINTA2, fontSize: 11, formatter: nf },
  ...extra,
})

const barra = (nome, dados, cor, extra = {}) => ({
  name: nome,
  type: 'bar',
  data: dados,
  barMaxWidth: 26,
  barGap: '18%',
  itemStyle: { color: cor, borderRadius: [4, 4, 0, 0] },
  emphasis: { focus: 'series' },
  ...extra,
})

/** Evolução de MB, PB e GD2 — mensal (um ano) ou anual (vários anos). */
export function opcaoTendencia(serie, { mensal = false, titulo } = {}) {
  const o = base()
  o.xAxis = eixoCat(
    serie.map((g) => rotulo(g, mensal)),
    { boundaryGap: serie.length === 1 },
  )
  o.yAxis = eixoVal()
  o.tooltip = tooltip({ axisPointer: { type: 'line', lineStyle: { color: EIXO } } })
  o.grid.right = 44
  o.series = INDICADORES.map((ind, i) => ({
    name: ind.short,
    type: 'line',
    data: serie.map((g) => g[ind.key].total),
    symbol: 'circle',
    symbolSize: 8,
    showSymbol: serie.length <= 24,
    lineStyle: { width: 2.5, color: CORES[ind.key] },
    itemStyle: { color: CORES[ind.key], borderColor: SUPERFICIE, borderWidth: 2 },
    areaStyle:
      i === 0
        ? {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(37,125,224,0.16)' },
              { offset: 1, color: 'rgba(37,125,224,0)' },
            ]),
          }
        : undefined,
    endLabel: { show: true, formatter: '{a}', color: TINTA2, fontSize: 11 },
    emphasis: { focus: 'series' },
  }))
  return comTitulo(o, titulo)
}

/**
 * MB / PB / GD2 por faixa etária e por sexo — dois painéis lado a lado (mesma escala),
 * porque são desagregações independentes do mesmo total.
 */
export function opcaoCategorias(resumo, { titulo } = {}) {
  const o = base()
  const topo = titulo ? 76 : 60
  o.grid = [
    { left: 4, right: '53%', top: topo, bottom: 4, containLabel: true },
    { left: '53%', right: 4, top: topo, bottom: 4, containLabel: true },
  ]
  comTitulo(o, titulo)
  const painel = (texto, left) => ({
    text: texto,
    left,
    top: topo - 28,
    textStyle: { fontSize: 12, fontWeight: 500, color: TINTA2 },
  })
  o.title = [
    ...(o.title ? [o.title] : []),
    painel('Por faixa etária', 0),
    painel('Por sexo', '53%'),
  ]
  o.xAxis = [
    eixoCat(['Crianças', 'Adultos'], { gridIndex: 0 }),
    eixoCat(['Mulheres', 'Homens'], { gridIndex: 1 }),
  ]
  const max = tectoRedondo(
    Math.max(
      ...INDICADORES.flatMap((i) =>
        ['criancas', 'adultos', 'mulheres', 'homens'].map((k) => resumo[i.key][k]),
      ),
    ),
  )
  o.yAxis = [0, 1].map((gridIndex) => eixoVal({ gridIndex, min: 0, max }))
  o.series = INDICADORES.flatMap((ind) => [
    barra(ind.short, [resumo[ind.key].criancas, resumo[ind.key].adultos], CORES[ind.key], {
      xAxisIndex: 0,
      yAxisIndex: 0,
    }),
    barra(ind.short, [resumo[ind.key].mulheres, resumo[ind.key].homens], CORES[ind.key], {
      xAxisIndex: 1,
      yAxisIndex: 1,
    }),
  ])
  return o
}

/** Casos novos por província: MB e PB empilhados (barras horizontais). */
export function opcaoProvincias(provs, { titulo } = {}) {
  const ord = [...provs].sort((a, b) => a.total - b.total)
  const o = base()
  o.yAxis = eixoCat(
    ord.map((p) => p.chave),
    { axisLine: { show: false } },
  )
  o.xAxis = eixoVal()
  o.grid.right = 52
  o.series = ['mb', 'pb'].map((k, i) => ({
    name: k.toUpperCase(),
    type: 'bar',
    stack: 'total',
    barMaxWidth: 18,
    data: ord.map((p) => p[k].total),
    itemStyle: {
      color: CORES[k],
      borderColor: SUPERFICIE,
      borderWidth: 1,
      borderRadius: i === 1 ? [0, 4, 4, 0] : [4, 0, 0, 4],
    },
    label:
      i === 1
        ? {
            show: true,
            position: 'right',
            color: TINTA2,
            fontSize: 11,
            formatter: (p) => nf(ord[p.dataIndex].mb.total + ord[p.dataIndex].pb.total),
          }
        : undefined,
    emphasis: { focus: 'series' },
  }))
  return comTitulo(o, titulo)
}

/** Desagregação de um indicador ao longo do tempo, por idade ou por sexo (barras empilhadas). */
export function opcaoDesagregacao(serie, key, tipo, { mensal = false } = {}) {
  const pares =
    tipo === 'idade'
      ? [
          ['Crianças', 'criancas'],
          ['Adultos', 'adultos'],
        ]
      : [
          ['Mulheres', 'mulheres'],
          ['Homens', 'homens'],
        ]
  const o = base()
  o.xAxis = eixoCat(serie.map((g) => rotulo(g, mensal)))
  o.yAxis = eixoVal()
  o.series = pares.map(([nome, campo], i) => ({
    ...barra(
      nome,
      serie.map((g) => g[key][campo]),
      TONS[key][i],
    ),
    stack: 'total',
    itemStyle: {
      color: TONS[key][i],
      borderColor: SUPERFICIE,
      borderWidth: 1,
      borderRadius: i === 1 ? [4, 4, 0, 0] : 0,
    },
  }))
  return o
}

// Rampa sequencial (azul) para anos: ordinal, do mais antigo (claro) ao mais recente (escuro).
// 5 passos validados (validate_palette --ordinal): acima disso os tons deixam de se distinguir,
// por isso os gráficos agrupados mostram no máximo os 5 anos mais recentes da selecção.
const RAMPA = ['#84b9f3', '#519ced', '#257de0', '#1b64be', '#0e3d7e']
export const MAX_ANOS_GRAFICO = RAMPA.length

export function coresAnos(n) {
  if (n <= 1) return [RAMPA[3]]
  const k = Math.min(n, RAMPA.length)
  return Array.from({ length: k }, (_, i) => RAMPA[Math.round((i / (k - 1)) * (RAMPA.length - 1))])
}

/** Comparação por categoria (crianças, adultos, mulheres, homens) entre anos, para um indicador. */
export function opcaoComparacaoCategorias(porAnoMap, anos, key, { titulo } = {}) {
  const lista = anos.slice(-MAX_ANOS_GRAFICO)
  const cores = coresAnos(lista.length)
  const o = base()
  o.xAxis = eixoCat(CATEGORIAS.map((c) => c.label))
  o.yAxis = eixoVal()
  o.series = lista.map((a, i) =>
    barra(
      a,
      CATEGORIAS.map((c) => porAnoMap[a]?.[key][c.key] || 0),
      cores[i],
      { barMaxWidth: 22, barGap: '12%' },
    ),
  )
  return comTitulo(o, titulo)
}

/** Província × ano (barras horizontais agrupadas) para os valores dados. */
export function opcaoProvinciasAnos(lista, anos, { titulo } = {}) {
  const sel = anos.slice(-MAX_ANOS_GRAFICO)
  const cores = coresAnos(sel.length)
  const ord = [...lista].reverse() // maior em cima
  const o = base()
  o.yAxis = eixoCat(
    ord.map((p) => p.provincia),
    { axisLine: { show: false } },
  )
  o.xAxis = eixoVal()
  o.series = sel.map((a, i) => ({
    name: a,
    type: 'bar',
    data: ord.map((p) => p.valores[a] || 0),
    barMaxWidth: 10,
    barGap: '15%',
    itemStyle: { color: cores[i], borderRadius: [0, 3, 3, 0] },
    emphasis: { focus: 'series' },
  }))
  return comTitulo(o, titulo)
}

/** Renderiza uma opção fora do ecrã e devolve um PNG (data URL) para o Word. */
export function renderizarPNG(opcao, largura = 1000, altura = 480) {
  const div = document.createElement('div')
  const chart = echarts.init(div, null, { width: largura, height: altura, renderer: 'canvas' })
  chart.setOption({ ...opcao, animation: false })
  const url = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: SUPERFICIE })
  chart.dispose()
  return url
}
