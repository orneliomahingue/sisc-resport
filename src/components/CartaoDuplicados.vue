<template>
  <section class="cartao cd">
    <header class="cd-cab">
      <div class="cd-icone"><q-icon name="content_copy" size="20px" /></div>
      <div class="col">
        <div class="cd-titulo">Registos duplicados</div>
        <div class="cd-sub">
          {{ p.ambito }} · casos novos de {{ p.periodo }}
          <template v-if="dados"> · comparados também com {{ dados.anoAnterior }}</template>
        </div>
      </div>
      <q-btn
        unelevated
        no-caps
        size="sm"
        icon="manage_search"
        :label="`Ver duplicados${dados ? ` (${fmtNum(dados.grupos.length)})` : ''}`"
        class="cd-ver"
        :disable="!dados?.grupos.length"
        @click="aberto = true"
      />
    </header>

    <div v-if="carregando" class="cd-tipos">
      <q-skeleton v-for="i in 4" :key="i" height="86px" class="cd-tipo" />
    </div>
    <div v-else-if="erro" class="cd-erro">
      <q-icon name="error_outline" size="18px" /> {{ erro }}
      <q-btn flat dense no-caps size="sm" label="Tentar novamente" @click="carregar" />
    </div>
    <template v-else-if="dados">
      <div class="cd-tipos">
        <div v-for="t in tipos" :key="t.key" class="cd-tipo" :class="t.key">
          <div class="cd-tipo-topo">
            <span class="cd-tipo-icone"><q-icon :name="t.icone" size="16px" /></span>
            <span class="cd-tipo-n">{{ fmtNum(t.n) }}</span>
            <span class="cd-tipo-unid">{{ t.n === 1 ? 'grupo' : 'grupos' }}</span>
          </div>
          <div class="cd-tipo-label">{{ t.label }}</div>
          <div class="cd-tipo-desc">{{ t.descricao }}</div>
        </div>
      </div>

      <div class="cd-impacto">
        <div class="cd-impacto-titulo">
          <q-icon name="functions" size="16px" />
          Casos novos contados a mais no total oficial
          <q-icon name="info_outline" size="14px" class="cd-info">
            <q-tooltip max-width="300px">
              Em cada grupo, o registo com a data do caso mais antiga é o original; os restantes são
              contados a mais. Os possíveis duplicados devem ser confirmados na ficha clínica.
            </q-tooltip>
          </q-icon>
        </div>
        <div class="cd-anos">
          <div v-for="a in impacto" :key="a.ano" class="cd-ano">
            <div class="cd-ano-nome">{{ a.ano }}</div>
            <div class="cd-ano-linha">
              <span class="cd-ponto certo" />
              <b>{{ fmtNum(a.certo) }}</b> certos ou muito prováveis
              <span v-if="a.total" class="cd-pct">({{ fmtP(a.certo, a.total) }})</span>
            </div>
            <div class="cd-ano-linha">
              <span class="cd-ponto possivel" />
              <b>{{ fmtNum(a.possivel) }}</b> possíveis, a confirmar
            </div>
          </div>
        </div>
      </div>
    </template>

    <dialogo-duplicados v-model="aberto" :dados="dados" />
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { api } from 'boot/axios'
import { usePainel } from 'stores/painel'
import { fmtNum } from 'src/lib/lepra.js'
import DialogoDuplicados from 'components/DialogoDuplicados.vue'

const p = usePainel()
const dados = ref(null)
const carregando = ref(false)
const erro = ref('')
const aberto = ref(false)

const ICONES = {
  confirmado: 'error',
  provavel: 'report',
  possivel: 'help',
  nid: 'badge',
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  try {
    const { data } = await api.get('/qualidade/duplicados', {
      params: { anos: p.anosOrd.join(','), prov: p.provincia },
      timeout: 180000,
    })
    dados.value = data
  } catch (e) {
    erro.value = `Não foi possível verificar os duplicados: ${e.response?.data?.erro || e.message}`
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)
watch(() => [p.anosOrd.join(','), p.provincia], carregar)

const tipos = computed(() =>
  Object.entries(dados.value?.tipos || {}).map(([key, t]) => ({
    key,
    ...t,
    icone: ICONES[key],
    n: dados.value.contagem[key] || 0,
  })),
)

const impacto = computed(() =>
  (dados.value?.anos || []).map((a) => ({
    ano: a,
    certo: dados.value.aMaisPorAno[a]?.certo || 0,
    possivel: dados.value.aMaisPorAno[a]?.possivel || 0,
    total: p.porAnoMap?.[a]?.total || 0,
  })),
)
const fmtP = (a, b) =>
  `${((a / b) * 100).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}% dos casos novos`
</script>

<style scoped lang="scss">
.cd {
  padding: 18px 20px 20px;
}
.cd-cab {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}
.cd-icone {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  flex: none;
  display: grid;
  place-items: center;
  background: #fee2e2;
  color: #b91c1c;
}
.cd-titulo {
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
}
.cd-sub {
  font-size: 12.5px;
  color: #64748b;
  margin-top: 2px;
}
.cd-ver {
  background: #fef2f2;
  color: #b91c1c;
  border-radius: 9px;
  font-weight: 600;
}
.cd-tipos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}
.cd-tipo {
  border: 1px solid #e8edf3;
  border-radius: 14px;
  padding: 12px 14px;
  background: #fff;
  --cor: #475569;
  --fundo: #f1f5f9;
  &.confirmado,
  &.provavel {
    --cor: #b91c1c;
    --fundo: #fee2e2;
  }
  &.possivel {
    --cor: #9a3412;
    --fundo: #ffedd5;
  }
}
.cd-tipo-topo {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.cd-tipo-icone {
  align-self: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--fundo);
  color: var(--cor);
}
.cd-tipo-n {
  font-size: 22px;
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.cd-tipo-unid {
  font-size: 12px;
  color: #64748b;
}
.cd-tipo-label {
  margin-top: 6px;
  font-weight: 600;
  font-size: 13px;
  color: var(--cor);
}
.cd-tipo-desc {
  font-size: 12px;
  color: #64748b;
  line-height: 1.45;
  margin-top: 2px;
}
.cd-impacto {
  margin-top: 14px;
  border-radius: 14px;
  background: #f8fafc;
  border: 1px solid #eef2f6;
  padding: 12px 14px;
}
.cd-impacto-titulo {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  margin-bottom: 10px;
  .cd-info {
    color: #94a3b8;
    cursor: help;
  }
}
.cd-anos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 8px;
}
.cd-ano {
  background: #fff;
  border: 1px solid #eef2f6;
  border-radius: 11px;
  padding: 9px 12px;
}
.cd-ano-nome {
  font-weight: 700;
  font-size: 13px;
  color: #0f172a;
  margin-bottom: 3px;
}
.cd-ano-linha {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: #475569;
  b {
    color: #0f172a;
    font-variant-numeric: tabular-nums;
  }
}
.cd-ponto {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
  &.certo {
    background: #b91c1c;
  }
  &.possivel {
    background: #ea580c;
  }
}
.cd-pct {
  color: #94a3b8;
}
.cd-erro {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #991b1b;
  background: #fee2e2;
  border-radius: 12px;
  padding: 10px 12px;
}
</style>
