<template>
  <div class="cartao kpi" :style="{ '--kpi-cor': cor || '#64748b' }">
    <div class="row items-center no-wrap q-mb-sm">
      <div class="kpi-icone"><q-icon :name="icone" size="18px" /></div>
      <div class="kpi-label ellipsis">{{ label }}</div>
    </div>
    <q-skeleton v-if="carregando" type="text" width="55%" height="44px" />
    <div v-else class="row items-end no-wrap">
      <div class="kpi-valor">{{ fmtNum(valor) }}</div>
      <svg
        v-if="pontos"
        class="kpi-spark"
        viewBox="0 0 100 32"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path :d="area" class="spark-area" />
        <path :d="pontos" class="spark-linha" />
      </svg>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { fmtNum } from 'src/lib/lepra.js'

const props = defineProps({
  label: { type: String, required: true },
  valor: { type: Number, default: 0 },
  cor: { type: String, default: '' },
  icone: { type: String, default: 'insights' },
  serie: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
})

const coords = computed(() => {
  const s = props.serie
  if (s.length < 2) return null
  const max = Math.max(...s, 1)
  return s.map((v, i) => [(i / (s.length - 1)) * 100, 30 - (v / max) * 26])
})
const pontos = computed(() =>
  coords.value
    ? 'M' + coords.value.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')
    : '',
)
const area = computed(() => (coords.value ? `${pontos.value} L100,32 L0,32 Z` : ''))
</script>

<style scoped lang="scss">
.kpi {
  padding: 16px 18px;
  height: 100%;
  position: relative;
  overflow: hidden;
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--kpi-cor);
  }
}
.kpi-icone {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  margin-right: 10px;
  color: var(--kpi-cor);
  background: color-mix(in srgb, var(--kpi-cor) 12%, white);
  flex: none;
}
.kpi-label {
  font-size: 13px;
  color: #475569;
  font-weight: 500;
}
.kpi-valor {
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.kpi-spark {
  flex: 1;
  height: 32px;
  margin-left: 14px;
  min-width: 50px;
  max-width: 120px;
}
.spark-linha {
  fill: none;
  stroke: var(--kpi-cor);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  stroke-linejoin: round;
}
.spark-area {
  fill: color-mix(in srgb, var(--kpi-cor) 12%, transparent);
}
</style>
