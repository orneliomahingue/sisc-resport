<template>
  <section class="cartao tc">
    <!-- Cabeçalho -->
    <header class="tc-cab">
      <div class="col">
        <div class="tc-titulo">Comparação de todos os indicadores</div>
        <div class="tc-sub">
          {{ p.ambito }} · {{ p.periodo }} · variação em % nas contagens e em pontos percentuais
          (p.p.) nas proporções
        </div>
      </div>
      <div class="tc-accoes">
        <div class="tc-filtros" role="tablist" aria-label="Filtrar indicadores">
          <button
            v-for="f in filtros"
            :key="f.value"
            type="button"
            role="tab"
            :aria-selected="filtro === f.value"
            class="tc-filtro"
            :class="{ activo: filtro === f.value }"
            @click="filtro = f.value"
          >
            <span v-if="f.cor" class="tc-ponto" :style="{ background: f.cor }" />
            {{ f.label }}
          </button>
        </div>
        <q-btn
          flat
          dense
          no-caps
          size="sm"
          class="btn-suave"
          :icon="expandido ? 'unfold_less' : 'unfold_more'"
          :label="expandido ? 'Só totais' : 'Desagregar'"
          @click="expandido = !expandido"
        />
        <q-btn
          flat
          dense
          no-caps
          size="sm"
          icon="file_download"
          label="CSV"
          class="btn-suave"
          @click="exportar"
        >
          <q-tooltip>Exportar para CSV (abre no Excel)</q-tooltip>
        </q-btn>
      </div>
    </header>

    <!-- Tabela -->
    <div class="tc-scroll">
      <table class="tc-tabela">
        <thead>
          <tr>
            <th class="tc-col-ind">Indicador</th>
            <th
              v-for="a in p.anosOrd"
              :key="a"
              class="tc-num"
              :class="{ 'tc-ultimo': a === p.ultimoAno }"
            >
              {{ a }}
            </th>
            <th v-if="comTendencia" class="tc-tend">Tendência</th>
            <th class="tc-var">{{ p.primeiroAno }} → {{ p.ultimoAno }}</th>
            <th v-if="p.anosOrd.length > 2" class="tc-var">
              {{ p.penultimoAno }} → {{ p.ultimoAno }}
            </th>
          </tr>
        </thead>
        <tbody v-for="g in gruposVisiveis" :key="g.key" class="tc-grupo">
          <tr
            v-for="(l, i) in g.linhas"
            :key="l.key"
            :class="i === 0 ? 'tc-linha-grupo' : 'tc-linha-sub'"
            :style="{ '--cor': g.cor }"
          >
            <td v-if="l.cabecalhoSo" :colspan="nColunas" class="tc-col-ind">
              <div class="tc-ind">
                <span class="tc-sigla">{{ g.sigla }}</span>
                <span>
                  <span class="tc-ind-nome">{{ l.label }}</span>
                  <span class="tc-ind-desc">{{ g.descricao }}</span>
                </span>
              </div>
            </td>
            <template v-else>
              <td class="tc-col-ind">
                <div v-if="i === 0" class="tc-ind">
                  <span class="tc-sigla">{{ g.sigla }}</span>
                  <span>
                    <span class="tc-ind-nome">{{ l.label }}</span>
                    <span v-if="g.descricao" class="tc-ind-desc">{{ g.descricao }}</span>
                  </span>
                </div>
                <div v-else class="tc-ind tc-ind-sub">
                  <q-icon v-if="l.icone" :name="l.icone" size="15px" class="tc-ind-icone" />
                  {{ l.label }}
                  <span
                    v-if="l.quota"
                    class="tc-quota"
                    :title="`${l.quota} dos casos ${g.sigla === 'G2' ? 'GD2' : g.sigla} em ${p.ultimoAno}`"
                    >{{ l.quota }}</span
                  >
                </div>
              </td>
              <td
                v-for="(v, j) in l.valores"
                :key="j"
                class="tc-num"
                :class="{ 'tc-ultimo': p.anosOrd[j] === p.ultimoAno }"
              >
                {{ v }}
              </td>
              <td v-if="comTendencia" class="tc-tend">
                <svg viewBox="0 0 80 24" class="tc-spark" aria-hidden="true">
                  <polyline :points="l.spark" />
                  <circle :cx="l.fim[0]" :cy="l.fim[1]" r="2.5" />
                </svg>
              </td>
              <td class="tc-var">
                <span class="tc-pilula" :class="l.var.classe" :title="l.var.titulo">
                  <q-icon :name="l.var.icone" size="13px" />{{ l.var.texto }}
                </span>
              </td>
              <td v-if="p.anosOrd.length > 2" class="tc-var">
                <span class="tc-pilula" :class="l.varUlt.classe" :title="l.varUlt.titulo">
                  <q-icon :name="l.varUlt.icone" size="13px" />{{ l.varUlt.texto }}
                </span>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="tc-legenda">
      <span
        ><span class="tc-pilula pior"><q-icon name="north_east" size="12px" /></span> aumento
        (desfavorável)</span
      >
      <span
        ><span class="tc-pilula melhor"><q-icon name="south_east" size="12px" /></span> redução
        (favorável)</span
      >
      <span
        ><span class="tc-pilula neutro"><q-icon name="east" size="12px" /></span> sem juízo de
        valor</span
      >
    </footer>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { exportFile, useQuasar } from 'quasar'
import { usePainel } from 'stores/painel'
import {
  INDICADORES,
  METRICAS,
  fmtMetrica,
  fmtPct,
  fmtVariacaoMetrica,
  variacao,
} from 'src/lib/lepra.js'
import { CORES } from 'src/lib/graficos.js'

const p = usePainel()
const $q = useQuasar()
const filtro = ref('todos')
const expandido = ref(true)

const ICONES = { criancas: 'child_care', adultos: 'person', mulheres: 'female', homens: 'male' }
// % de mulheres não é "melhor" nem "pior": variação neutra
const NEUTRAS = new Set(['pct.mulheres'])

const filtros = [
  { value: 'todos', label: 'Todos' },
  ...INDICADORES.map((i) => ({ value: i.key, label: i.short, cor: CORES[i.key] })),
  { value: 'pct', label: 'Proporções', cor: '#94a3b8' },
]

const comTendencia = computed(() => p.anosOrd.length >= 3)
const nColunas = computed(
  () => 1 + p.anosOrd.length + (comTendencia.value ? 1 : 0) + (p.anosOrd.length > 2 ? 2 : 1),
)

function pilula(m, a, b) {
  const texto = fmtVariacaoMetrica(m, a, b)
  const d = m.tipo === 'pct' ? (b || 0) - (a || 0) : (variacao(a, b) ?? (b ? 1 : 0))
  const estavel = Math.abs(d) < 0.05
  const neutro = NEUTRAS.has(m.key)
  return {
    texto,
    icone: estavel ? 'east' : d > 0 ? 'north_east' : 'south_east',
    classe: estavel || neutro ? 'neutro' : d > 0 ? 'pior' : 'melhor',
    titulo: `${fmtMetrica(m, a)} → ${fmtMetrica(m, b)}`,
  }
}

function spark(vals) {
  const max = Math.max(...vals)
  const min = Math.min(...vals)
  const amp = max - min || 1
  const pts = vals.map((v, i) => [
    4 + (i / Math.max(1, vals.length - 1)) * 72,
    20 - ((v - min) / amp) * 16,
  ])
  return {
    spark: pts.map((q) => q.map((x) => x.toFixed(1)).join(',')).join(' '),
    fim: pts[pts.length - 1],
  }
}

function linha(m, label, extra = {}) {
  const vals = p.anosOrd.map((a) => m.f(p.porAnoMap[a]))
  return {
    key: m.key,
    label,
    m,
    bruto: vals,
    valores: vals.map((v) => fmtMetrica(m, v)),
    var: pilula(m, vals[0], vals[vals.length - 1]),
    varUlt: pilula(m, vals[vals.length - 2], vals[vals.length - 1]),
    ...spark(vals),
    ...extra,
  }
}

const grupos = computed(() => {
  const porKey = Object.fromEntries(METRICAS.map((m) => [m.key, m]))
  const ult = p.porAnoMap[p.ultimoAno]
  const lista = [
    {
      key: 'total',
      sigla: 'Σ',
      cor: '#475569',
      linhas: [linha(porKey.total, 'Total de casos novos')],
    },
  ]
  for (const ind of INDICADORES) {
    const m0 = porKey[`${ind.key}.total`]
    lista.push({
      key: ind.key,
      sigla: ind.short === 'GD2' ? 'G2' : ind.short,
      cor: CORES[ind.key],
      descricao: ult ? `${fmtPct(ult[ind.key].total, ult.total)} dos casos em ${p.ultimoAno}` : '',
      linhas: [
        linha(m0, ind.label),
        ...['criancas', 'adultos', 'mulheres', 'homens'].map((c) => {
          const m = porKey[`${ind.key}.${c}`]
          const nome = m.label.split(' — ')[1]
          return linha(m, nome.charAt(0).toUpperCase() + nome.slice(1), {
            icone: ICONES[c],
            quota: ult ? fmtPct(ult[ind.key][c], ult[ind.key].total, 0) : '',
          })
        }),
      ],
    })
  }
  const pcts = METRICAS.filter((m) => m.tipo === 'pct')
  lista.push({
    key: 'pct',
    sigla: '%',
    cor: '#94a3b8',
    descricao: 'Peso de cada grupo nos casos novos de cada ano',
    linhas: [
      { key: 'pct-cab', label: 'Proporções', cabecalhoSo: true },
      ...pcts.map((m) =>
        linha(
          m,
          m.label.replace(/^% /, '').replace(/^./, (x) => x.toUpperCase()),
          {
            icone: 'percent',
          },
        ),
      ),
    ],
  })
  return lista
})

const gruposVisiveis = computed(() =>
  grupos.value
    .filter((g) => filtro.value === 'todos' || g.key === filtro.value)
    // "Só totais" recolhe as desagregações; as proporções mantêm-se (são indicadores de síntese)
    .map((g) => ({
      ...g,
      linhas: expandido.value || g.key === 'pct' ? g.linhas : g.linhas.slice(0, 1),
    })),
)

function exportar() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = ['Indicador', ...p.anosOrd, `Variação ${p.primeiroAno}-${p.ultimoAno}`]
  const corpo = grupos.value.flatMap((g) =>
    g.linhas
      .filter((l) => !l.cabecalhoSo)
      .map((l) => [l.m.label, ...l.valores, l.var.texto].map(esc).join(';')),
  )
  const ok = exportFile(
    `comparacao_${p.periodo}.csv`,
    '\ufeff' + [cab.map(esc).join(';'), ...corpo].join('\r\n'),
    'text/csv',
  )
  if (ok !== true) $q.notify({ type: 'negative', message: 'O navegador bloqueou a transferência.' })
}
</script>

<style scoped lang="scss">
.tc {
  padding: 0;
  overflow: hidden;
}
.tc-cab {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px 20px;
  padding: 18px 20px 14px;
}
.tc-titulo {
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
}
.tc-sub {
  font-size: 12.5px;
  color: #64748b;
  margin-top: 2px;
}
.tc-accoes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.tc-filtros {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: #f1f5f9;
}
.tc-filtro {
  all: unset;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 500;
  color: #475569;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
  &:hover {
    color: #0f172a;
  }
  &:focus-visible {
    outline: 2px solid #1b64be;
    outline-offset: 1px;
  }
  &.activo {
    background: #fff;
    color: #0f172a;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
  }
}
.tc-ponto {
  width: 8px;
  height: 8px;
  border-radius: 3px;
}

.tc-scroll {
  overflow-x: auto;
}
.tc-tabela {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-variant-numeric: tabular-nums;
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #f8fafc;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #64748b;
    padding: 10px 14px;
    border-top: 1px solid #eef2f6;
    border-bottom: 1px solid #e2e8f0;
    white-space: nowrap;
  }
  td {
    padding: 0 14px;
    height: 40px;
    font-size: 13px;
    color: #1e293b;
    border-bottom: 1px solid #f1f5f9;
    white-space: nowrap;
  }
  th:first-child,
  td:first-child {
    padding-left: 20px;
    position: sticky;
    left: 0;
    z-index: 2;
    background: inherit;
  }
  th:first-child {
    background: #f8fafc;
  }
  th:last-child,
  td:last-child {
    padding-right: 20px;
  }
}
.tc-col-ind {
  text-align: left;
  min-width: 260px;
}
/* colunas de valores compactas: o espaço livre fica com a coluna do indicador */
.tc-num {
  text-align: right;
  width: 1%;
  min-width: 92px;
}
th.tc-num,
td.tc-num {
  padding-left: 22px;
  padding-right: 22px;
}
.tc-tend {
  text-align: center;
  width: 1%;
}
.tc-var {
  text-align: right;
  width: 1%;
}
th.tc-ultimo {
  color: #1b64be;
}
td.tc-ultimo {
  font-weight: 600;
  background: rgba(27, 100, 190, 0.035);
}

/* grupos */
.tc-grupo + .tc-grupo .tc-linha-grupo td {
  border-top: 6px solid #f8fafc;
}
.tc-linha-grupo {
  background: #fff;
  td {
    height: 52px;
    font-weight: 600;
    color: #0f172a;
  }
  td.tc-ultimo {
    font-weight: 700;
  }
  td:first-child {
    box-shadow: inset 3px 0 0 var(--cor);
  }
}
.tc-linha-sub {
  background: #fff;
  td:first-child {
    box-shadow: inset 3px 0 0 color-mix(in srgb, var(--cor) 25%, white);
  }
}
tbody tr:hover td {
  background: #f8fafc;
}
.tc-ind {
  display: flex;
  align-items: center;
  gap: 10px;
}
.tc-sigla {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 700;
  color: var(--cor);
  background: color-mix(in srgb, var(--cor) 13%, white);
}
.tc-ind-nome {
  display: block;
  line-height: 1.2;
}
.tc-ind-desc {
  display: block;
  font-size: 11.5px;
  font-weight: 400;
  color: #64748b;
}
.tc-ind-sub {
  padding-left: 40px;
  gap: 8px;
  color: #334155;
}
.tc-ind-icone {
  color: color-mix(in srgb, var(--cor) 70%, #334155);
}
.tc-quota {
  font-size: 11px;
  color: #94a3b8;
  background: #f8fafc;
  border-radius: 999px;
  padding: 0 7px;
}

/* sparkline */
.tc-spark {
  width: 80px;
  height: 24px;
  vertical-align: middle;
  polyline {
    fill: none;
    stroke: var(--cor);
    stroke-width: 1.75;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  circle {
    fill: var(--cor);
    stroke: #fff;
    stroke-width: 1.5;
  }
}

/* pílulas de variação (ícone + texto: a cor nunca é a única pista) */
.tc-pilula {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 74px;
  justify-content: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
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
.tc-legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  padding: 12px 20px 14px;
  font-size: 11.5px;
  color: #64748b;
  .tc-pilula {
    min-width: 0;
    padding: 2px 5px;
    margin-right: 4px;
  }
}
</style>
