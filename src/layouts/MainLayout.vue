<template>
  <q-layout view="lHh LpR lFf" class="app">
    <!-- Navegação lateral -->
    <q-drawer
      v-model="menu"
      show-if-above
      :width="272"
      :mini="mini && $q.screen.gt.sm"
      :mini-width="76"
      :breakpoint="1024"
      class="gaveta"
    >
      <nav-lateral
        :mini="mini && $q.screen.gt.sm"
        :recolhivel="false"
        @update:mini="alternarMini"
        @navegar="irPara"
      />
    </q-drawer>

    <!-- Barra superior + filtros -->
    <q-header class="topo">
      <div class="topo-linha">
        <q-btn
          flat
          round
          icon="menu"
          class="btn-menu"
          :aria-label="rotuloMenu"
          @click="alternarMenu"
        >
          <q-tooltip>{{ rotuloMenu }}</q-tooltip>
        </q-btn>
        <div class="filtros">
          <q-select
            v-model="p.anos"
            :options="opcoesAnos"
            multiple
            dense
            outlined
            emit-value
            map-options
            options-dense
            :display-value="resumoAnos"
            :loading="p.carregandoMeta"
            class="filtro filtro-anos"
            popup-content-class="menu-anos"
          >
            <template #prepend><q-icon name="calendar_month" size="20px" /></template>
            <template #option="{ itemProps, opt, selected, toggleOption }">
              <q-item v-bind="itemProps">
                <q-item-section side>
                  <q-checkbox
                    :model-value="selected"
                    dense
                    @update:model-value="toggleOption(opt)"
                  />
                </q-item-section>
                <q-item-section>{{ opt.label }}</q-item-section>
                <q-item-section side class="text-caption">{{ fmtNum(opt.casos) }}</q-item-section>
              </q-item>
            </template>
          </q-select>

          <q-btn-toggle
            v-model="atalho"
            :options="atalhos"
            no-caps
            unelevated
            dense
            toggle-color="white"
            toggle-text-color="primary"
            text-color="grey-8"
            class="segmentado"
          />

          <q-select
            v-model="p.provincia"
            :options="opcoesProvincias"
            dense
            outlined
            emit-value
            map-options
            options-dense
            class="filtro filtro-prov"
          >
            <template #prepend><q-icon name="place" size="20px" /></template>
          </q-select>
        </div>

        <div class="accoes">
          <q-btn flat round dense icon="tune" color="grey-8" aria-label="Opções">
            <q-tooltip>Opções avançadas</q-tooltip>
            <q-menu anchor="bottom right" self="top right">
              <q-list style="min-width: 260px" class="q-py-sm">
                <q-item-label header class="q-pb-xs">Fonte de dados</q-item-label>
                <q-item
                  v-for="f in opcoesFonte"
                  :key="f.value"
                  v-close-popup
                  clickable
                  dense
                  @click="p.fonte = f.value"
                >
                  <q-item-section side>
                    <q-radio
                      :model-value="p.fonte"
                      :val="f.value"
                      dense
                      @update:model-value="p.fonte = f.value"
                    />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ f.label }}</q-item-label>
                    <q-item-label caption>{{ f.desc }}</q-item-label>
                  </q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
          <q-btn
            flat
            round
            dense
            icon="refresh"
            color="grey-8"
            :loading="p.carregando"
            aria-label="Recarregar"
            @click="p.recarregar(true)"
          >
            <q-tooltip>Recarregar dados do SISC</q-tooltip>
          </q-btn>
          <span class="separador" />
          <q-btn
            outline
            no-caps
            color="primary"
            icon="manage_accounts"
            :label="$q.screen.width >= 1600 ? 'Relatório de monitoria' : ''"
            class="btn-secundario q-mr-sm"
            :disable="!p.anosOrd.length"
            @click="dialogoMonitoria = true"
          >
            <q-tooltip v-if="$q.screen.width < 1600">Relatório de monitoria</q-tooltip>
          </q-btn>
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="description"
            :label="
              $q.screen.width >= 1600 ? 'Relatório Word' : $q.screen.width >= 1200 ? 'Word' : ''
            "
            class="btn-primario"
            :disable="!p.temDados"
            @click="dialogo = true"
          >
            <q-tooltip v-if="$q.screen.width < 1600">Relatório descritivo em Word</q-tooltip>
          </q-btn>
        </div>
      </div>
      <q-linear-progress
        v-if="p.carregando"
        indeterminate
        color="primary"
        size="2px"
        class="progresso"
      />
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <dialogo-relatorio v-model="dialogo" />
    <dialogo-monitoria v-model="dialogoMonitoria" />

    <sessao-inactiva />
  </q-layout>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { usePainel } from 'stores/painel'
import { useAuth } from 'stores/auth'
import DialogoMonitoria from 'components/DialogoMonitoria.vue'
import DialogoRelatorio from 'components/DialogoRelatorio.vue'
import SessaoInactiva from 'components/SessaoInactiva.vue'
import NavLateral from 'components/NavLateral.vue'
import { fmtNum, intervaloAnos } from 'src/lib/lepra.js'

const $q = useQuasar()
const p = usePainel()
const auth = useAuth()
const menu = ref(false)
const mini = ref(localStorage.getItem('sisc.menuMini') === '1')
function alternarMini(v) {
  mini.value = v
  localStorage.setItem('sisc.menuMini', v ? '1' : '0')
}
const dialogo = ref(false)
const dialogoMonitoria = ref(false)

onMounted(() => p.carregarMeta())

// botão de menu no topo: recolhe/expande o menu lateral (ecrã largo) ou abre-o (ecrã pequeno)
const rotuloMenu = computed(() =>
  $q.screen.gt.sm ? (mini.value ? 'Expandir menu' : 'Recolher menu') : 'Abrir menu',
)
function alternarMenu() {
  if ($q.screen.gt.sm) alternarMini(!mini.value)
  else menu.value = !menu.value
}

function irPara(key) {
  p.secao = key
  if (!$q.screen.gt.sm) menu.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const opcoesAnos = computed(() =>
  (p.meta?.anos || [])
    .map((a) => ({ label: a.ano, value: a.ano, casos: p.fonte === 'evt' ? a.evt : a.trk || a.evt }))
    .reverse(),
)
const resumoAnos = computed(() => {
  const n = p.anos.length
  if (!n) return 'Seleccione os anos'
  return n === 1 ? `Ano ${p.anos[0]}` : `${intervaloAnos(p.anos)} · ${n} anos`
})

const atalhos = [
  { label: 'Último ano', value: 1 },
  { label: '3 anos', value: 3 },
  { label: '5 anos', value: 5 },
  { label: 'Todos', value: 99 },
]
const atalho = computed({
  get() {
    const todos = p.anosDisponiveis
    const sel = p.anosOrd
    for (const a of atalhos) {
      const alvo = todos.slice(-a.value)
      if (alvo.length === sel.length && alvo.every((x, i) => x === sel[i])) return a.value
    }
    return null
  },
  set(v) {
    if (v) p.seleccionarUltimos(v)
  },
})

const opcoesProvincias = computed(() => [
  ...(auth.nacional ? [{ label: 'Nacional', value: 'ALL' }] : []),
  ...(p.meta?.provincias || []).map((x) => ({ label: x.nome, value: x.nome })),
])

const opcoesFonte = [
  { label: 'Automática', value: 'auto', desc: 'Recomendado: tracker com série completa' },
  { label: 'Tracker', value: 'trk', desc: 'Registro de Lepra [TRK]' },
  { label: 'Eventos', value: 'evt', desc: 'Registo de Lepra (2015–2021)' },
  { label: 'Ambos (soma)', value: 'ambos', desc: 'Duplica casos migrados; só para comparação' },
]
</script>

<style scoped lang="scss">
.gaveta :deep(.q-drawer),
:deep(.q-drawer) {
  background: #0a1526;
  border: none;
}
:deep(.q-drawer__content) {
  overflow: hidden;
}
.topo {
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
  color: #0f172a;
  border-bottom: 1px solid #e5e9f0;
}
.topo-linha {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 24px;
}
.btn-menu {
  color: #334155;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  &:hover {
    background: #eef2f7;
  }
}
.btn-primario {
  border-radius: 10px;
  padding: 6px 16px;
  font-weight: 600;
}
.btn-secundario {
  border-radius: 10px;
  padding: 6px 14px;
  font-weight: 600;
  background: #fff;
}
.filtros {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.accoes {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.separador {
  width: 1px;
  height: 24px;
  background: #e2e8f0;
  margin: 0 8px;
}
.filtro {
  :deep(.q-field__control) {
    border-radius: 10px;
    background: white;
    min-height: 38px;
  }
  :deep(.q-field__control:before) {
    border-color: #dbe2ea;
  }
  :deep(.q-field__native) {
    font-weight: 500;
    color: #0f172a;
  }
}
.filtro-anos {
  width: 210px;
}
.filtro-prov {
  width: 190px;
}
.segmentado {
  background: #eef2f7;
  border-radius: 10px;
  padding: 3px;
  :deep(.q-btn) {
    border-radius: 8px !important;
    padding: 4px 12px;
    font-size: 13px;
    font-weight: 500;
    min-height: 30px;
  }
  :deep(.q-btn.bg-white) {
    box-shadow: 0 1px 3px rgba(16, 24, 40, 0.12);
  }
}
.progresso {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
}
@media (max-width: 1023px) {
  .filtros {
    order: 3;
    flex-basis: 100%;
  }
}
@media (max-width: 599px) {
  .topo-linha {
    padding-left: 12px;
    padding-right: 12px;
  }
  .filtros {
    order: 3;
    flex-basis: 100%;
  }
  .filtro-anos,
  .filtro-prov {
    width: calc(50% - 5px);
  }
}
</style>
