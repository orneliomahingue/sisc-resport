<template>
  <div class="pilha">
    <!-- Cabeçalho do indicador -->
    <div class="cartao ind-cab" :style="{ '--cor': cor }">
      <div class="row items-center q-col-gutter-lg">
        <div class="col-12 col-md-3">
          <div class="ind-etiqueta">{{ ind.short }}</div>
          <div class="ind-nome">{{ titulo }}</div>
          <div class="ind-total">{{ fmtNum(b.total) }}</div>
          <div v-if="p.comparativo" class="ind-sub">
            {{ p.ambito }}, em {{ p.ultimoAno }} · {{ fmtPct(b.total, p.resUltimo.total) }} dos
            casos novos
            <div class="ind-var">
              {{ fmtVar(doAno(p.penultimoAno).total, b.total) }} vs {{ p.penultimoAno }}
              <template v-if="p.anosOrd.length > 2">
                · {{ fmtVar(doAno(p.primeiroAno).total, b.total) }} vs {{ p.primeiroAno }}</template
              >
            </div>
          </div>
          <div v-else class="ind-sub">
            {{ fmtPct(b.total, p.res.total) }} dos casos novos · {{ p.ambito }}, {{ p.periodo }}
          </div>
        </div>
        <div class="col-12 col-md-9">
          <div class="row q-col-gutter-md">
            <div v-for="c in categorias" :key="c.key" class="col-6 col-lg-3">
              <div class="cat">
                <div class="row items-center no-wrap">
                  <q-icon :name="c.icone" size="18px" class="cat-icone" />
                  <span class="cat-label">{{ c.label }}</span>
                </div>
                <div class="cat-valor">{{ fmtNum(b[c.key]) }}</div>
                <div class="cat-barra">
                  <div :style="{ width: `${pct(b[c.key], b.total)}%` }" />
                </div>
                <div v-if="p.comparativo" class="cat-detalhe">
                  {{ fmtVar(doAno(p.penultimoAno)[c.key], b[c.key]) }}
                  <span>vs {{ p.penultimoAno }} ({{ fmtNum(doAno(p.penultimoAno)[c.key]) }})</span>
                </div>
                <div v-else class="cat-detalhe">
                  {{ fmtPct(b[c.key], b.total) }} · <span>{{ c.detalhe(b) }}</span>
                </div>
              </div>
            </div>
          </div>
          <div v-if="b.semIdade || b.semSexo" class="ind-nota">
            <q-icon name="info" size="14px" /> {{ fmtNum(b.semIdade) }} sem idade e
            {{ fmtNum(b.semSexo) }} sem sexo registado (fora das desagregações).
          </div>
        </div>
      </div>
    </div>

    <cartao-painel
      v-if="p.comparativo"
      :titulo="`${ind.short}: crianças, adultos, mulheres e homens por ano`"
      :subtitulo="
        p.anosOrd.length > MAX_ANOS_GRAFICO
          ? `Últimos ${MAX_ANOS_GRAFICO} anos da selecção`
          : `Comparação ${p.periodo}`
      "
    >
      <e-chart
        :option="opcaoComparacaoCategorias(p.porAnoMap, p.anosOrd, ind.key)"
        height="300px"
      />
    </cartao-painel>

    <div class="row q-col-gutter-lg">
      <div class="col-12 col-md-6">
        <cartao-painel
          :titulo="`Crianças e adultos ${p.umAno ? 'por mês' : 'por ano'}`"
          subtitulo="Crianças < 15 anos"
        >
          <e-chart
            :option="opcaoDesagregacao(p.serie, ind.key, 'idade', { mensal: p.umAno })"
            height="280px"
          />
        </cartao-painel>
      </div>
      <div class="col-12 col-md-6">
        <cartao-painel :titulo="`Mulheres e homens ${p.umAno ? 'por mês' : 'por ano'}`">
          <e-chart
            :option="opcaoDesagregacao(p.serie, ind.key, 'sexo', { mensal: p.umAno })"
            height="280px"
          />
        </cartao-painel>
      </div>
    </div>

    <div class="row q-col-gutter-lg">
      <div :class="p.comparativo ? 'col-12 col-xl-7' : 'col-12 col-lg-8'">
        <tabela-dados
          :titulo="`${ind.short} ${p.umAno ? 'por mês' : 'por ano'}`"
          :subtitulo="`${p.ambito} · ${p.periodo}`"
          :colunas="colunasSerie"
          :linhas="linhasSerie"
          :ficheiro="`${ind.key}_${p.periodo}`"
          barra="total"
          :cor-barra="cor"
        />
      </div>
      <div :class="p.comparativo ? 'col-12 col-xl-5' : 'col-12 col-lg-4'">
        <tabela-dados
          titulo="Idade × sexo"
          :subtitulo="p.comparativo ? `Comparação ${p.periodo}` : p.periodo"
          :colunas="colunasCruzada"
          :linhas="linhasCruzada"
          :ficheiro="`${ind.key}_idade_sexo_${p.periodo}`"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { usePainel } from 'stores/painel'
import CartaoPainel from './CartaoPainel.vue'
import EChart from './EChart.vue'
import TabelaDados from './TabelaDados.vue'
import { CATEGORIAS, MESES, fmtNum, fmtPct, fmtVar, pct } from 'src/lib/lepra.js'
import {
  CORES,
  MAX_ANOS_GRAFICO,
  opcaoComparacaoCategorias,
  opcaoDesagregacao,
} from 'src/lib/graficos.js'

const props = defineProps({ ind: { type: Object, required: true } })
const p = usePainel()

const cor = computed(() => CORES[props.ind.key])
// modo comparativo: o cabeçalho mostra o último ano (sem somar os anos)
const b = computed(() => (p.comparativo ? p.resUltimo : p.res)[props.ind.key])
const doAno = (ano) => p.porAnoMap[ano]?.[props.ind.key] || {}
const titulo = computed(() =>
  props.ind.key === 'gd2'
    ? 'Casos novos com grau 2 de deformidade'
    : `Casos novos ${props.ind.label}`,
)

const categorias = [
  {
    key: 'criancas',
    label: 'Crianças',
    icone: 'child_care',
    detalhe: (x) => `F ${fmtNum(x.criancasF)} · M ${fmtNum(x.criancasM)}`,
  },
  {
    key: 'adultos',
    label: 'Adultos',
    icone: 'person',
    detalhe: (x) => `F ${fmtNum(x.adultosF)} · M ${fmtNum(x.adultosM)}`,
  },
  {
    key: 'mulheres',
    label: 'Mulheres',
    icone: 'female',
    detalhe: (x) => `${fmtNum(x.criancasF)} crianças`,
  },
  {
    key: 'homens',
    label: 'Homens',
    icone: 'male',
    detalhe: (x) => `${fmtNum(x.criancasM)} crianças`,
  },
]

const colCategorias = [
  ...CATEGORIAS.map((c) => ({ name: c.key, label: c.label })),
  { name: 'total', label: 'Total' },
]
const colunasSerie = computed(() => [
  { name: 'periodo', label: p.umAno ? 'Mês' : 'Ano' },
  ...colCategorias,
])
const linhasSerie = computed(() => {
  const k = props.ind.key
  const linhas = p.serie.map((g) => ({
    periodo: p.umAno ? MESES[g.chave - 1] : g.chave,
    ...Object.fromEntries(colCategorias.map((c) => [c.name, g[k][c.name]])),
  }))
  if (p.comparativo) {
    const a0 = p.porAnoMap[p.primeiroAno][k]
    const a1 = p.porAnoMap[p.ultimoAno][k]
    linhas.push({
      periodo: `Variação ${p.primeiroAno}→${p.ultimoAno}`,
      _total: true,
      ...Object.fromEntries(colCategorias.map((c) => [c.name, fmtVar(a0[c.name], a1[c.name])])),
    })
  } else if (linhas.length > 1) {
    linhas.push({
      periodo: 'Total',
      _total: true,
      ...Object.fromEntries(colCategorias.map((c) => [c.name, b.value[c.name]])),
    })
  }
  return linhas
})

const CRUZ = [
  ['Crianças F', 'criancasF'],
  ['Crianças M', 'criancasM'],
  ['Adultos F', 'adultosF'],
  ['Adultos M', 'adultosM'],
  ['Total', 'total'],
]
const colunasCruzada = computed(() =>
  p.comparativo
    ? [
        { name: 'grupo', label: '' },
        ...p.anosOrd.map((a) => ({ name: `y${a}`, label: a })),
        { name: 'v', label: 'Var.' },
      ]
    : [
        { name: 'grupo', label: '' },
        { name: 'f', label: 'Mulheres' },
        { name: 'm', label: 'Homens' },
        { name: 't', label: 'Total' },
      ],
)
const linhasCruzada = computed(() =>
  p.comparativo ? linhasCruzadaComp.value : linhasCruzadaSimples.value,
)
const linhasCruzadaComp = computed(() =>
  CRUZ.map(([grupo, campo]) => ({
    grupo,
    _total: campo === 'total',
    ...Object.fromEntries(p.anosOrd.map((a) => [`y${a}`, doAno(a)[campo] || 0])),
    v: fmtVar(doAno(p.primeiroAno)[campo], doAno(p.ultimoAno)[campo]),
  })),
)
const linhasCruzadaSimples = computed(() => [
  { grupo: 'Crianças', f: b.value.criancasF, m: b.value.criancasM, t: b.value.criancas },
  { grupo: 'Adultos', f: b.value.adultosF, m: b.value.adultosM, t: b.value.adultos },
  { grupo: 'Total', f: b.value.mulheres, m: b.value.homens, t: b.value.total, _total: true },
])
</script>

<style scoped lang="scss">
.ind-cab {
  padding: 22px 24px;
  border-top: 3px solid var(--cor);
}
.ind-etiqueta {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--cor);
  background: color-mix(in srgb, var(--cor) 12%, white);
  border-radius: 6px;
  padding: 2px 8px;
}
.ind-nome {
  margin-top: 8px;
  font-size: 14px;
  color: #475569;
}
.ind-total {
  font-size: 40px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.ind-sub {
  font-size: 12px;
  color: #64748b;
}
.cat {
  background: #f8fafc;
  border: 1px solid #eef2f6;
  border-radius: 12px;
  padding: 12px 14px;
}
.cat-icone {
  color: var(--cor);
  margin-right: 6px;
}
.cat-label {
  font-size: 13px;
  color: #475569;
  font-weight: 500;
}
.cat-valor {
  font-size: 24px;
  font-weight: 700;
  color: #0f172a;
  margin: 4px 0 6px;
  font-variant-numeric: tabular-nums;
}
.cat-barra {
  height: 5px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
  div {
    height: 100%;
    background: var(--cor);
    border-radius: 999px;
  }
}
.cat-detalhe {
  margin-top: 6px;
  font-size: 12px;
  color: #334155;
  font-weight: 600;
  span {
    font-weight: 400;
    color: #64748b;
  }
}
.ind-var {
  margin-top: 6px;
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  color: #334155;
  background: #f1f5f9;
  border-radius: 999px;
  padding: 2px 10px;
}
.ind-nota {
  margin-top: 10px;
  font-size: 12px;
  color: #64748b;
}
</style>
