<template>
  <q-page class="pagina">
    <!-- Erros e avisos -->
    <div v-if="p.erro" class="aviso aviso-erro q-mb-lg">
      <q-icon name="error_outline" size="22px" />
      <div class="col">{{ p.erro }}</div>
      <q-btn flat no-caps dense label="Tentar novamente" @click="p.recarregar(true)" />
    </div>
    <div v-if="p.fonte === 'ambos'" class="aviso aviso-alerta q-mb-lg">
      <q-icon name="warning_amber" size="22px" />
      <div class="col">
        A fonte "Ambos" soma os dois programas e conta duas vezes os doentes migrados para o
        tracker. Use apenas para comparação.
      </div>
    </div>

    <!-- Estado vazio -->
    <div v-if="!p.carregando && !p.temDados && !p.erro && p.meta" class="vazio">
      <q-icon name="calendar_month" size="48px" />
      <div class="text-h6 q-mt-md">Sem dados para mostrar</div>
      <div class="text-grey-7">Seleccione um ou mais anos na barra acima.</div>
    </div>

    <template v-else>
      <!-- ================= VISÃO GERAL ================= -->
      <div v-if="p.secao === 'resumo'" class="pilha">
        <div class="grelha-kpi">
          <kpi-card
            v-for="k in kpis"
            :key="k.label"
            :label="k.label"
            :icone="k.icone"
            :cor="k.cor"
            :valor="k.valor"
            :carregando="p.carregando"
            :serie="p.serie.map((g) => k.valorDe(g))"
          />
        </div>

        <div class="row q-col-gutter-lg">
          <div class="col-12 col-lg-8">
            <cartao-painel
              :titulo="
                p.umAno ? `Evolução mensal em ${p.periodo}` : `Comparação anual ${p.periodo}`
              "
              subtitulo="Casos novos MB, PB e com grau 2 de deformidade"
              class="cartao-esticado"
            >
              <q-skeleton v-if="p.carregando" height="320px" />
              <e-chart
                v-else
                :option="optTendencia"
                height="100%"
                class="grafico-elastico"
                aria-label="Evolução de casos novos"
              />
            </cartao-painel>
          </div>
          <div class="col-12 col-lg-4">
            <cartao-painel
              :titulo="p.comparativo ? `Comparação ${p.primeiroAno} → ${p.ultimoAno}` : 'Destaques'"
              subtitulo="Leitura automática dos dados"
              class="full-height"
            >
              <div v-if="p.carregando">
                <q-skeleton v-for="i in 5" :key="i" type="text" class="q-mb-sm" />
              </div>
              <div v-else-if="p.comparativo" class="comp">
                <div v-for="l in resumoComparacao" :key="l.label" class="comp-linha">
                  <span class="comp-icone" :style="{ '--cor': l.cor }">
                    <q-icon :name="l.icone" size="16px" />
                  </span>
                  <span class="comp-label">{{ l.label }}</span>
                  <span class="comp-valores">
                    <span class="comp-de">{{ l.de }}</span>
                    <q-icon name="arrow_forward" size="12px" class="comp-seta" />
                    <b>{{ l.para }}</b>
                  </span>
                  <span class="comp-pilula" :class="l.classe">
                    <q-icon :name="l.seta" size="12px" />{{ l.var }}
                  </span>
                </div>
                <template v-if="provExtremos.length">
                  <div class="comp-seccao">
                    Províncias · {{ p.primeiroAno }} → {{ p.ultimoAno }}
                  </div>
                  <div v-for="e in provExtremos" :key="e.tipo" class="comp-linha">
                    <span class="comp-icone" :style="{ '--cor': '#64748b' }">
                      <q-icon :name="e.icone" size="16px" />
                    </span>
                    <span class="comp-label">
                      {{ e.tipo }}
                      <span class="comp-prov">{{ e.provincia }}</span>
                    </span>
                    <span class="comp-pilula" :class="e.classe">{{ e.texto }}</span>
                  </div>
                </template>
              </div>
              <ul v-else class="destaques">
                <li v-for="(f, i) in destaques" :key="i">
                  <span class="destaque-icone" :style="{ color: f.cor, background: f.fundo }">
                    <q-icon :name="f.icone" size="16px" />
                  </span>
                  <span>{{ f.texto }}</span>
                </li>
              </ul>
            </cartao-painel>
          </div>
        </div>

        <div class="row q-col-gutter-lg">
          <div class="col-12 col-lg-7">
            <cartao-painel
              titulo="Crianças, adultos, mulheres e homens"
              :subtitulo="
                p.comparativo
                  ? `Casos novos por ano · ${p.anosOrd.length > MAX_ANOS_GRAFICO ? `últimos ${MAX_ANOS_GRAFICO} anos · ` : ''}crianças < 15 anos`
                  : 'Crianças < 15 anos · mesma escala nos dois painéis'
              "
            >
              <template v-if="p.comparativo" #accoes>
                <q-btn-toggle
                  v-model="indCategorias"
                  dense
                  no-caps
                  unelevated
                  size="sm"
                  toggle-color="primary"
                  color="grey-2"
                  text-color="grey-8"
                  :options="opcoesIndicador"
                />
              </template>
              <q-skeleton v-if="p.carregando" height="300px" />
              <e-chart
                v-else
                :option="optCategorias"
                height="300px"
                aria-label="Casos por faixa etária e sexo"
              />
            </cartao-painel>
          </div>
          <div class="col-12 col-lg-5">
            <cartao-painel
              titulo="Províncias com mais casos"
              :subtitulo="
                p.comparativo
                  ? `Casos novos em ${p.ultimoAno} · variação face a ${p.primeiroAno}`
                  : `Casos novos MB + PB · ${p.periodo}`
              "
            >
              <template #accoes>
                <q-btn
                  flat
                  dense
                  no-caps
                  size="sm"
                  label="Ver todas"
                  icon-right="chevron_right"
                  class="btn-suave"
                  @click="p.secao = 'provincias'"
                />
              </template>
              <div class="ranking">
                <button
                  v-for="(g, i) in provRanking.slice(0, 6)"
                  :key="g.chave"
                  type="button"
                  class="ranking-linha"
                  :class="{ activa: p.provincia === g.chave }"
                  :aria-label="`${g.chave}: ${fmtNum(g.total)} casos`"
                  :title="`Filtrar por ${g.chave}`"
                  @click="p.provincia = p.provincia === g.chave ? 'ALL' : g.chave"
                >
                  <span class="ranking-pos">{{ i + 1 }}</span>
                  <span class="ranking-nome">{{ g.chave }}</span>
                  <span class="ranking-barra">
                    <span
                      :style="{ width: `${(g.mb.total / maxProv) * 100}%`, background: CORES.mb }"
                    />
                    <span
                      :style="{ width: `${(g.pb.total / maxProv) * 100}%`, background: CORES.pb }"
                    />
                  </span>
                  <span class="ranking-valor">{{ fmtNum(g.total) }}</span>
                  <span
                    v-if="p.comparativo"
                    class="ranking-var"
                    :title="`${p.primeiroAno}: ${fmtNum(totalProvAno(g.chave, p.primeiroAno))}`"
                  >
                    {{ fmtVar(totalProvAno(g.chave, p.primeiroAno), g.total) }}
                  </span>
                </button>
                <div class="text-caption text-grey-6 q-mt-sm q-px-sm">
                  Clique numa província para filtrar o painel.
                </div>
              </div>
            </cartao-painel>
          </div>
        </div>

        <tabela-comparativa v-if="p.comparativo" />
        <tabela-dados
          v-else
          titulo="Resumo por indicador"
          :subtitulo="`${p.ambito} · ${p.periodo} · idade e sexo são desagregações independentes do mesmo total`"
          :colunas="colunasResumo"
          :linhas="linhasResumo"
          :ficheiro="`resumo_${p.periodo}`"
        />
      </div>

      <!-- ================= INDICADORES ================= -->
      <indicador-secao v-if="indicadorActivo" :key="indicadorActivo.key" :ind="indicadorActivo" />

      <!-- ================= PROVÍNCIAS ================= -->
      <div v-if="p.secao === 'provincias'" class="pilha">
        <template v-if="p.comparativo">
          <cartao-painel
            :titulo="`${metricaProv.label} por província e ano`"
            :subtitulo="`${p.anosOrd.length > MAX_ANOS_GRAFICO ? `Últimos ${MAX_ANOS_GRAFICO} anos da selecção` : p.periodo} · ordenado por ${p.ultimoAno}`"
          >
            <template #accoes>
              <q-btn-toggle
                v-model="indProv"
                dense
                no-caps
                unelevated
                size="sm"
                toggle-color="primary"
                color="grey-2"
                text-color="grey-8"
                :options="opcoesIndicadorTotal"
              />
            </template>
            <e-chart
              :option="optProvinciasAnos"
              :height="`${Math.max(360, provAnos.length * (Math.min(p.anosOrd.length, MAX_ANOS_GRAFICO) * 9 + 16) + 70)}px`"
            />
          </cartao-painel>
          <tabela-dados
            :titulo="`${metricaProv.label} por província — comparação ${p.periodo}`"
            :subtitulo="`Variação entre ${p.primeiroAno} e ${p.ultimoAno}`"
            :colunas="colunasProvAnos"
            :linhas="linhasProvAnos"
            :ficheiro="`provincias_${indProv}_${p.periodo}`"
          />
        </template>
        <cartao-painel
          v-else
          titulo="Casos novos MB e PB por província"
          :subtitulo="`${p.periodo} · todas as províncias`"
        >
          <e-chart
            :option="optProvincias"
            :height="`${Math.max(320, p.porProvincia.length * 34 + 60)}px`"
          />
        </cartao-painel>
        <tabela-dados
          :titulo="
            p.comparativo
              ? `Todos os indicadores por província — ${p.ultimoAno}`
              : `Casos novos por província — ${p.periodo}`
          "
          subtitulo="Ordenado pelo total de casos novos"
          :colunas="colunasProvincia"
          :linhas="linhasProvincia"
          :ficheiro="`provincias_${p.periodo}`"
          barra="total"
          cor-barra="#338ced"
        />
      </div>

      <!-- ================= QUALIDADE ================= -->
      <div v-if="p.secao === 'qualidade'" class="pilha">
        <div class="grelha-kpi">
          <div v-for="c in completude" :key="c.label" class="cartao completude">
            <div class="row items-center justify-between">
              <span class="completude-label">{{ c.label }}</span>
              <q-icon
                :name="c.pct >= 98 ? 'check_circle' : 'error_outline'"
                :color="c.pct >= 98 ? 'positive' : 'warning'"
                size="18px"
              />
            </div>
            <div class="completude-valor">{{ c.pct.toLocaleString('pt-PT') }}%</div>
            <q-linear-progress
              :value="c.pct / 100"
              rounded
              size="6px"
              :color="c.pct >= 98 ? 'positive' : 'warning'"
              track-color="grey-3"
            />
            <div class="completude-sub">{{ fmtNum(c.falta) }} casos sem este campo</div>
          </div>
        </div>
        <qualidade-dados por="periodo" />
        <cartao-duplicados />
        <qualidade-dados v-if="p.provincia === 'ALL'" por="provincia" />
        <cartao-painel titulo="Programa do SISC usado por ano">
          <div class="row q-gutter-sm">
            <q-chip v-for="(fs, a) in p.fontesPorAno" :key="a" square class="chip-fonte">
              <b class="q-mr-xs">{{ a }}</b>
              {{ fs.map((f) => (f === 'trk' ? 'Tracker' : 'Eventos')).join(' + ') || 'Sem dados' }}
            </q-chip>
          </div>
        </cartao-painel>
      </div>
    </template>

    <div class="rodape">
      Fonte: SISC (DHIS2 {{ p.meta?.info?.versao }}). Caso novo = “Tipo de caso: Caso novo”. Criança
      &lt; 15 anos. GD2 = grau máximo de deformidade 2 no diagnóstico.
    </div>
  </q-page>
</template>

<script setup>
import { computed, ref } from 'vue'
import { usePainel } from 'stores/painel'
import CartaoPainel from 'components/CartaoPainel.vue'
import EChart from 'components/EChart.vue'
import IndicadorSecao from 'components/IndicadorSecao.vue'
import KpiCard from 'components/KpiCard.vue'
import CartaoDuplicados from 'components/CartaoDuplicados.vue'
import QualidadeDados from 'components/QualidadeDados.vue'
import TabelaComparativa from 'components/TabelaComparativa.vue'
import TabelaDados from 'components/TabelaDados.vue'
import {
  CATEGORIAS,
  INDICADORES,
  MESES,
  fmtNum,
  fmtVar,
  fmtPct,
  pct,
  textoVariacao,
  variacao,
} from 'src/lib/lepra.js'
import {
  CORES,
  MAX_ANOS_GRAFICO,
  opcaoCategorias,
  opcaoComparacaoCategorias,
  opcaoProvincias,
  opcaoProvinciasAnos,
  opcaoTendencia,
} from 'src/lib/graficos.js'

const p = usePainel()
const indicadorActivo = computed(() => INDICADORES.find((i) => i.key === p.secao))

// ---------- KPIs ----------
const kpis = computed(() => {
  // modo comparativo: valor do último ano (os anos não são somados)
  const r = p.comparativo ? p.resUltimo : p.res
  const def = [
    {
      label: 'Casos novos',
      icone: 'groups',
      cor: '#475569',
      f: (x) => x.total,
    },
    {
      label: 'Multibacilares (MB)',
      icone: 'coronavirus',
      cor: CORES.mb,
      f: (x) => x.mb.total,
    },
    {
      label: 'Paucibacilares (PB)',
      icone: 'bubble_chart',
      cor: CORES.pb,
      f: (x) => x.pb.total,
    },
    {
      label: 'Com GD2',
      icone: 'accessible',
      cor: CORES.gd2,
      f: (x) => x.gd2.total,
    },
    {
      label: 'Crianças (< 15 anos)',
      icone: 'child_care',
      cor: '#6a4ce2',
      f: (x) => x.todos.criancas,
    },
  ]
  return def.map((d) => ({
    label: d.label,
    icone: d.icone,
    cor: d.cor,
    valor: d.f(r),
    valorDe: d.f,
  }))
})

// ---------- Gráficos ----------
const optTendencia = computed(() => opcaoTendencia(p.serie, { mensal: p.umAno }))
const opcoesIndicador = [
  { label: 'Todos', value: 'todos' },
  ...INDICADORES.map((i) => ({ label: i.short, value: i.key })),
]
const opcoesIndicadorTotal = opcoesIndicador.map((o) => ({
  ...o,
  label: o.value === 'todos' ? 'Total' : o.label,
}))
const indCategorias = ref('todos')
const optCategorias = computed(() =>
  p.comparativo
    ? opcaoComparacaoCategorias(p.porAnoMap, p.anosOrd, indCategorias.value)
    : opcaoCategorias(p.res),
)
const optProvincias = computed(() => opcaoProvincias(p.porProvincia))
const provRanking = computed(() => (p.comparativo ? p.porProvinciaUltimo : p.porProvincia))
const maxProv = computed(() => Math.max(1, ...provRanking.value.map((g) => g.total)))
const provTotaisAno = computed(() => p.provAno((r) => r.total))
function totalProvAno(prov, ano) {
  return provTotaisAno.value.find((x) => x.provincia === prov)?.valores[ano] || 0
}

// Províncias × anos
const indProv = ref('todos')
const metricaProv = computed(() =>
  indProv.value === 'todos'
    ? { label: 'Casos novos', f: (r) => r.total }
    : {
        label: `Casos novos ${INDICADORES.find((i) => i.key === indProv.value).short}`,
        f: (r) => r[indProv.value].total,
      },
)
const provAnos = computed(() => p.provAno(metricaProv.value.f))
const optProvinciasAnos = computed(() => opcaoProvinciasAnos(provAnos.value, p.anosOrd))
const colunasProvAnos = computed(() => [
  { name: 'provincia', label: 'Província' },
  ...p.anosOrd.map((a) => ({ name: `y${a}`, label: a })),
  {
    name: 'dif',
    label: 'Diferença',
    format: (v) =>
      typeof v === 'number' ? (v > 0 ? '+' : v < 0 ? '−' : '') + fmtNum(Math.abs(v)) : v,
  },
  { name: 'var', label: 'Variação' },
])
const linhasProvAnos = computed(() => {
  const a0 = p.primeiroAno
  const a1 = p.ultimoAno
  const linhas = provAnos.value.map((x) => ({
    provincia: x.provincia,
    ...Object.fromEntries(p.anosOrd.map((a) => [`y${a}`, x.valores[a]])),
    dif: x.valores[a1] - x.valores[a0],
    var: fmtVar(x.valores[a0], x.valores[a1]),
  }))
  const tot = Object.fromEntries(
    p.anosOrd.map((a) => [a, provAnos.value.reduce((s, x) => s + x.valores[a], 0)]),
  )
  linhas.push({
    provincia: 'Nacional',
    _total: true,
    ...Object.fromEntries(p.anosOrd.map((a) => [`y${a}`, tot[a]])),
    dif: tot[a1] - tot[a0],
    var: fmtVar(tot[a0], tot[a1]),
  })
  return linhas
})

// ---------- Destaques ----------
// ---------- Resumo comparativo (cartão ao lado do gráfico) ----------
function variacaoVisual(a, b, pp = false) {
  const d = pp ? b - a : (variacao(a, b) ?? (b ? 1 : 0))
  const estavel = Math.abs(d) < 0.05
  return {
    var: pp
      ? `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} p.p.`
      : fmtVar(a, b),
    seta: estavel ? 'east' : d > 0 ? 'north_east' : 'south_east',
    classe: estavel ? 'neutro' : d > 0 ? 'pior' : 'melhor',
  }
}
const resumoComparacao = computed(() => {
  const r0 = p.porAnoMap[p.primeiroAno]
  const r1 = p.porAnoMap[p.ultimoAno]
  if (!r0 || !r1) return []
  const n = (label, icone, cor, f) => ({
    label,
    icone,
    cor,
    de: fmtNum(f(r0)),
    para: fmtNum(f(r1)),
    ...variacaoVisual(f(r0), f(r1)),
  })
  const g0 = pct(r0.gd2.total, r0.total)
  const g1 = pct(r1.gd2.total, r1.total)
  const fp = (v) => `${v.toLocaleString('pt-PT')}%`
  return [
    n('Casos novos', 'groups', '#475569', (r) => r.total),
    n('Multibacilares', 'coronavirus', CORES.mb, (r) => r.mb.total),
    n('Paucibacilares', 'bubble_chart', CORES.pb, (r) => r.pb.total),
    n('Com GD2', 'accessible', CORES.gd2, (r) => r.gd2.total),
    {
      label: '% com GD2',
      icone: 'percent',
      cor: CORES.gd2,
      de: fp(g0),
      para: fp(g1),
      ...variacaoVisual(g0, g1, true),
    },
    n('Crianças', 'child_care', '#6a4ce2', (r) => r.todos.criancas),
    n('Crianças com GD2', 'report', '#6a4ce2', (r) => r.gd2.criancas),
  ]
})
const provExtremos = computed(() => {
  if (p.provincia !== 'ALL') return []
  const a0 = p.primeiroAno
  const a1 = p.ultimoAno
  const dif = provTotaisAno.value.map((x) => ({
    provincia: x.provincia,
    d: x.valores[a1] - x.valores[a0],
  }))
  const sobe = [...dif].sort((x, y) => y.d - x.d)[0]
  const desce = [...dif].sort((x, y) => x.d - y.d)[0]
  const lista = []
  if (sobe?.d > 0) {
    lista.push({
      tipo: 'Maior aumento',
      icone: 'north_east',
      provincia: sobe.provincia,
      texto: `+${fmtNum(sobe.d)} casos`,
      classe: 'pior',
    })
  }
  if (desce?.d < 0) {
    lista.push({
      tipo: 'Maior redução',
      icone: 'south_east',
      provincia: desce.provincia,
      texto: `−${fmtNum(-desce.d)} casos`,
      classe: 'melhor',
    })
  }
  return lista
})

const destaques = computed(() => {
  const r = p.res
  const ant = p.resAnterior
  const azul = { cor: '#1b64be', fundo: '#e8f1fc' }
  const ambar = { cor: '#b45309', fundo: '#fef3c7' }
  const verde = { cor: '#047857', fundo: '#d1fae5' }
  const lista = []
  if (ant) {
    lista.push({
      icone: 'compare_arrows',
      ...azul,
      texto: `Casos novos: ${textoVariacao(ant.total, r.total)} face a ${p.periodoAnterior} (${fmtNum(ant.total)} → ${fmtNum(r.total)}).`,
    })
  }
  lista.push({
    icone: 'coronavirus',
    ...azul,
    texto: `${fmtPct(r.mb.total, r.total)} dos casos novos são multibacilares (as formas mais contagiosas).`,
  })
  lista.push({
    icone: 'accessible',
    ...(pct(r.gd2.total, r.total) > 10 ? ambar : verde),
    texto: `${fmtPct(r.gd2.total, r.total)} chegaram já com GD2, sinal de diagnóstico tardio.`,
  })
  lista.push({
    icone: 'child_care',
    ...(r.gd2.criancas > 0 ? ambar : verde),
    texto:
      r.gd2.criancas > 0
        ? `${fmtNum(r.gd2.criancas)} crianças com GD2 (meta da OMS: zero).`
        : 'Nenhuma criança com GD2 no período (meta da OMS cumprida).',
  })
  if (p.provincia === 'ALL' && p.porProvincia.length) {
    const top = p.porProvincia[0]
    lista.push({
      icone: 'place',
      ...azul,
      texto: `${top.chave} concentra ${fmtPct(top.total, r.total)} dos casos novos (${fmtNum(top.total)}).`,
    })
  }
  if (p.umAno) {
    const pico = [...p.porMes].sort((a, b) => b.total - a.total)[0]
    if (pico?.total) {
      lista.push({
        icone: 'event',
        ...azul,
        texto: `Mês com mais notificações: ${MESES[pico.chave - 1]} (${fmtNum(pico.total)}).`,
      })
    }
  }
  return lista
})

// ---------- Tabelas ----------
const colCategorias = [
  ...CATEGORIAS.map((c) => ({ name: c.key, label: c.label })),
  { name: 'total', label: 'Total' },
]
const colunasResumo = [
  { name: 'indicador', label: 'Indicador' },
  ...colCategorias,
  { name: 'pct', label: '% casos novos' },
]
const linhasResumo = computed(() =>
  INDICADORES.map((ind) => ({
    indicador: ind.label,
    _cor: CORES[ind.key],
    ...Object.fromEntries(colCategorias.map((c) => [c.name, p.res[ind.key][c.name]])),
    pct: fmtPct(p.res[ind.key].total, p.res.total),
  })),
)

const colunasProvincia = [
  { name: 'provincia', label: 'Província' },
  { name: 'mb', label: 'MB' },
  { name: 'pb', label: 'PB' },
  { name: 'gd2', label: 'GD2' },
  { name: 'pgd2', label: '% GD2', format: (v) => `${v.toLocaleString('pt-PT')}%` },
  { name: 'criancas', label: 'Crianças' },
  { name: 'total', label: 'Total' },
]
const linhasProvincia = computed(() =>
  provRanking.value.map((g) => ({
    provincia: g.chave,
    mb: g.mb.total,
    pb: g.pb.total,
    gd2: g.gd2.total,
    pgd2: pct(g.gd2.total, g.total),
    criancas: g.todos.criancas,
    total: g.total,
  })),
)

const completude = computed(() => {
  const r = p.res
  const item = (label, falta) => ({
    label,
    falta,
    pct: Math.floor((1 - falta / (r.total || 1)) * 1000) / 10, // só 100% se não faltar nenhum
  })
  return [
    item('Classificação MB/PB', r.semClassificacao),
    item('Idade', r.todos.semIdade),
    item('Sexo', r.todos.semSexo),
    item('Grau de deformidade', r.semAvaliacaoDeformidade),
  ]
})
</script>

<style scoped lang="scss">
.cartao-esticado {
  height: 100%;
  display: flex;
  flex-direction: column;
  > :deep(div:last-child) {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
}
.grafico-elastico {
  flex: 1 1 320px;
  min-height: 320px;
}
.comp {
  display: flex;
  flex-direction: column;
}
.comp-linha {
  display: grid;
  grid-template-columns: 30px 1fr auto auto;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
  &:last-child {
    border-bottom: 0;
  }
}
.comp-icone {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  color: var(--cor);
  background: color-mix(in srgb, var(--cor) 12%, white);
}
.comp-label {
  color: #334155;
  font-weight: 500;
  min-width: 0;
}
.comp-prov {
  display: block;
  font-weight: 600;
  color: #0f172a;
}
.comp-valores {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
  color: #0f172a;
  white-space: nowrap;
}
.comp-de {
  color: #94a3b8;
}
.comp-seta {
  color: #cbd5e1;
}
.comp-seccao {
  margin: 12px 0 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}
.comp-pilula {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 70px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  &.pior {
    color: #9a3412;
    background: #ffedd5;
  }
  &.melhor {
    color: #166534;
    background: #dcfce7;
  }
  &.neutro {
    color: #475569;
    background: #f1f5f9;
  }
}
.comp-linha:has(.comp-prov) {
  grid-template-columns: 30px 1fr auto;
}
.ranking-var {
  font-size: 11px;
  font-weight: 600;
  color: #475569;
  background: #f1f5f9;
  border-radius: 999px;
  padding: 1px 7px;
  min-width: 54px;
  text-align: center;
}
.pagina {
  padding: 24px; // ocupa toda a largura disponível, alinhado com a barra superior
}
@media (max-width: 599px) {
  .pagina {
    padding: 12px;
  }
}
.grelha-kpi {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 16px;
}
.aviso {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 14px;
}
.aviso-erro {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
}
.aviso-alerta {
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fde68a;
}
.vazio {
  text-align: center;
  padding: 80px 20px;
  color: #94a3b8;
}
.destaques {
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    font-size: 13.5px;
    line-height: 1.5;
    color: #334155;
    padding: 9px 0;
    & + li {
      border-top: 1px dashed #e2e8f0;
    }
  }
}
.destaque-icone {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  flex: none;
}
.ranking {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ranking-linha {
  all: unset;
  display: grid;
  grid-template-columns: 22px 120px 1fr 56px;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  &:has(.ranking-var) {
    grid-template-columns: 22px 110px 1fr 48px 60px;
  }
  border-radius: 10px;
  cursor: pointer;
  font-size: 13.5px;
  color: #1e293b;
  &:hover {
    background: #f8fafc;
  }
  &:focus-visible {
    outline: 2px solid #338ced;
  }
  &.activa {
    background: #e8f1fc;
  }
}
.ranking-pos {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: #f1f5f9;
  color: #64748b;
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
}
.ranking-nome {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ranking-barra {
  display: flex;
  height: 8px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
  gap: 1px;
}
.ranking-valor {
  text-align: right;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.completude {
  padding: 16px 18px;
}
.completude-label {
  font-size: 13px;
  color: #475569;
  font-weight: 500;
}
.completude-valor {
  font-size: 28px;
  font-weight: 700;
  color: #0f172a;
  margin: 4px 0 10px;
}
.completude-sub {
  font-size: 12px;
  color: #64748b;
  margin-top: 8px;
}
.chip-fonte {
  background: #f1f5f9;
  color: #334155;
}
.rodape {
  margin-top: 28px;
  font-size: 12px;
  color: #94a3b8;
}
</style>
