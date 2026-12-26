<template>
  <cartao-painel :titulo="titulo" :subtitulo="subtitulo" sem-padding>
    <template #accoes>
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
    </template>
    <q-table
      flat
      dense
      :rows="linhas"
      :columns="colunas"
      row-key="_k"
      :pagination="{ rowsPerPage: 0 }"
      hide-bottom
      class="tabela"
    >
      <template #body="props">
        <q-tr :props="props" :class="{ 'linha-total': props.row._total }">
          <q-td v-for="(col, i) in props.cols" :key="col.name" :props="props">
            <template v-if="i === 0">
              <span
                v-if="props.row._cor"
                class="marcador"
                :style="{ background: props.row._cor }"
              />
              {{ col.value }}
            </template>
            <div v-else-if="col.name === barra && !props.row._total" class="celula-barra">
              <div class="barra-fundo">
                <div
                  class="barra"
                  :style="{
                    width: `${(props.row[barra] / maxBarra) * 100}%`,
                    background: corBarra,
                  }"
                />
              </div>
              <span>{{ col.value }}</span>
            </div>
            <template v-else>{{ col.value }}</template>
          </q-td>
        </q-tr>
      </template>
    </q-table>
  </cartao-painel>
</template>

<script setup>
import { computed } from 'vue'
import { exportFile, useQuasar } from 'quasar'
import CartaoPainel from './CartaoPainel.vue'
import { fmtNum } from 'src/lib/lepra.js'

const props = defineProps({
  titulo: { type: String, required: true },
  subtitulo: { type: String, default: '' },
  // colunas: [{ name, label, field?, format? }]
  colunas: { type: Array, required: true },
  // linhas: objectos; `_total: true` destaca a linha, `_cor` mostra um marcador
  linhas: { type: Array, required: true },
  ficheiro: { type: String, default: 'tabela' },
  // nome de uma coluna para desenhar barras proporcionais
  barra: { type: String, default: '' },
  corBarra: { type: String, default: '#94a3b8' },
})

const $q = useQuasar()
const nf = (v) => (typeof v === 'number' ? fmtNum(v) : v)

const colunas = computed(() =>
  props.colunas.map((c, i) => ({
    name: c.name,
    label: c.label,
    field: c.field ?? c.name,
    align: i === 0 ? 'left' : 'right',
    format: c.format ?? nf,
    sortable: !props.linhas.some((l) => l._total),
    style: c.name === props.barra ? 'width: 30%' : undefined,
    headerStyle: c.name === props.barra ? 'width: 30%' : undefined,
  })),
)
const linhas = computed(() => props.linhas.map((l, i) => ({ _k: i, ...l })))
const maxBarra = computed(() =>
  Math.max(1, ...props.linhas.filter((l) => !l._total).map((l) => Number(l[props.barra]) || 0)),
)

function exportar() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = props.colunas.map((c) => esc(c.label)).join(';')
  const corpo = props.linhas.map((l) =>
    props.colunas
      .map((c) => esc(typeof c.field === 'function' ? c.field(l) : l[c.field ?? c.name]))
      .join(';'),
  )
  const ok = exportFile(
    `${props.ficheiro}.csv`,
    '\ufeff' + [cab, ...corpo].join('\r\n'),
    'text/csv',
  )
  if (ok !== true) $q.notify({ type: 'negative', message: 'O navegador bloqueou a transferência.' })
}
</script>

<style scoped lang="scss">
.tabela {
  background: transparent;
  :deep(th) {
    font-size: 11.5px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #64748b;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }
  :deep(td) {
    font-size: 13px;
    color: #1e293b;
    font-variant-numeric: tabular-nums;
    border-bottom: 1px solid #f1f5f9;
    height: 38px;
  }
  :deep(tbody tr:hover td) {
    background: #f8fafc;
  }
  :deep(th:first-child),
  :deep(td:first-child) {
    padding-left: 20px;
  }
  :deep(th:last-child),
  :deep(td:last-child) {
    padding-right: 20px;
  }
}
.linha-total td {
  font-weight: 700;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}
.marcador {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 3px;
  margin-right: 8px;
  vertical-align: 1px;
}
.celula-barra {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: flex-end;
}
.barra-fundo {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
  max-width: 220px;
}
.barra {
  height: 100%;
  border-radius: 999px;
}
.celula-barra span {
  min-width: 48px;
  text-align: right;
}
</style>
