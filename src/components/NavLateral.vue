<template>
  <nav class="nav" :class="{ mini }" aria-label="Navegação principal">
    <!-- Marca -->
    <div class="marca">
      <img :src="emblema" alt="Emblema da República de Moçambique" class="marca-logo" />
      <div v-if="!mini" class="marca-texto">
        <div class="marca-nome">Painel da Lepra</div>
        <div class="marca-sub">SISC · Saúde Pública</div>
      </div>
    </div>

    <!-- Contexto actual -->
    <div v-if="!mini && p.periodo" class="contexto">
      <q-icon name="tune" size="14px" />
      <span class="ellipsis">{{ p.ambito }} · {{ p.periodo }}</span>
    </div>

    <q-scroll-area
      class="col"
      :thumb-style="{ width: '4px', right: '2px', background: '#ffffff', opacity: 0.15 }"
    >
      <div v-for="g in grupos" :key="g.titulo" class="grupo">
        <div v-if="!mini" class="grupo-titulo">{{ g.titulo }}</div>
        <div v-else class="grupo-sep" />
        <button
          v-for="s in g.itens"
          :key="s.key"
          type="button"
          class="item"
          :class="{ activo: p.secao === s.key }"
          :style="{ '--acento': s.cor || '#338ced' }"
          :aria-current="p.secao === s.key ? 'page' : undefined"
          @click="$emit('navegar', s.key)"
        >
          <span class="item-icone" :class="{ sigla: s.sigla }">
            <template v-if="s.sigla">{{ s.sigla }}</template>
            <q-icon v-else :name="s.icone" size="19px" />
          </span>
          <span v-if="!mini" class="item-texto">
            <span class="item-label">{{ s.label }}</span>
            <span v-if="s.legenda" class="item-legenda">{{ s.legenda }}</span>
          </span>
          <span v-if="!mini && s.valor != null" class="item-valor">{{ fmtNum(s.valor) }}</span>
          <span v-if="!mini && s.alerta" class="item-alerta" :title="s.alerta" />
          <q-tooltip
            v-if="mini"
            anchor="center right"
            self="center left"
            :offset="[12, 0]"
            class="nav-tip"
          >
            {{ s.label }}<template v-if="s.valor != null"> · {{ fmtNum(s.valor) }}</template>
          </q-tooltip>
        </button>
      </div>
    </q-scroll-area>

    <!-- Rodapé: conta + estado da ligação + recolher -->
    <div class="rodape">
      <div class="conta" :class="{ mini }">
        <!-- utilizador -->
        <div v-if="auth.utilizador" class="conta-user">
          <span class="avatar">
            {{ auth.iniciais }}
            <span class="avatar-estado" :class="estado.classe" />
          </span>
          <div v-if="!mini" class="col conta-texto">
            <div class="conta-nome ellipsis">{{ auth.utilizador.nome }}</div>
            <div class="conta-ambito ellipsis">
              {{ auth.nacional ? 'Acesso nacional' : auth.provincias.join(', ') }}
            </div>
          </div>
          <button type="button" class="sair" aria-label="Terminar sessão" @click="confirmarSaida">
            <q-icon name="logout" size="17px" />
            <q-tooltip anchor="center right" self="center left" :offset="[10, 0]">
              Terminar sessão
            </q-tooltip>
          </button>
          <q-tooltip v-if="mini" anchor="center right" self="center left" :offset="[12, 0]">
            {{ auth.utilizador.nome }} · {{ estado.texto }}
          </q-tooltip>
        </div>

        <!-- estado da ligação -->
        <div v-if="!mini" class="conta-estado">
          <div class="estado-linha">
            <span class="estado-pilula" :class="estado.classe">
              <span class="estado" />{{ estado.texto }}
            </span>
            <span v-if="p.meta?.info" class="estado-versao">DHIS2 {{ p.meta.info.versao }}</span>
          </div>
          <dl v-if="p.meta?.info" class="estado-dados">
            <dt>Dados de</dt>
            <dd>
              {{ dataCurta(p.meta.info.ultimaActualizacaoAnalytics) }}
              <q-tooltip
                anchor="top middle"
                self="bottom middle"
                :offset="[0, 6]"
                max-width="240px"
              >
                Última actualização das tabelas de análise do SISC (os registos feitos depois
                aparecem na próxima actualização).
              </q-tooltip>
            </dd>
            <dt>Verificado</dt>
            <dd>{{ horaCurta(p.meta.info.verificadoEm) }} <span>· Maputo</span></dd>
          </dl>
        </div>
      </div>

      <button v-if="recolhivel" type="button" class="recolher" @click="$emit('update:mini', !mini)">
        <q-icon
          :name="mini ? 'keyboard_double_arrow_right' : 'keyboard_double_arrow_left'"
          size="18px"
        />
        <span v-if="!mini">Recolher menu</span>
        <q-tooltip v-if="mini" anchor="center right" self="center left" :offset="[12, 0]"
          >Expandir menu</q-tooltip
        >
      </button>
    </div>

    <!-- Confirmação de saída -->
    <q-dialog
      v-model="pedirSaida"
      :persistent="aSair"
      transition-show="fade"
      transition-hide="fade"
    >
      <div class="saida" role="alertdialog" aria-labelledby="saida-titulo">
        <div class="saida-icone"><q-icon name="logout" size="22px" /></div>
        <h2 id="saida-titulo">Terminar sessão?</h2>
        <p>Vai sair do Painel da Lepra. Para voltar, entre de novo com a sua conta do SISC.</p>

        <div v-if="auth.utilizador" class="saida-conta">
          <span class="saida-avatar">{{ auth.iniciais }}</span>
          <div class="col" style="min-width: 0">
            <div class="saida-nome ellipsis">{{ auth.utilizador.nome }}</div>
            <div class="saida-user ellipsis">
              {{ auth.utilizador.username }} ·
              {{ auth.nacional ? 'Acesso nacional' : auth.provincias.join(', ') }}
            </div>
          </div>
        </div>

        <div class="saida-botoes">
          <q-btn
            v-close-popup
            outline
            no-caps
            label="Cancelar"
            class="saida-cancelar"
            :disable="aSair"
          />
          <q-btn
            unelevated
            no-caps
            label="Terminar sessão"
            class="saida-ok"
            :loading="aSair"
            @click="terminar"
          />
        </div>
      </div>
    </q-dialog>
  </nav>
</template>

<script setup>
import { computed, ref } from 'vue'
import { usePainel } from 'stores/painel'
import { useAuth } from 'stores/auth'
import { fmtNum, fmtPct } from 'src/lib/lepra.js'
import { CORES } from 'src/lib/graficos.js'

defineProps({
  mini: { type: Boolean, default: false },
  recolhivel: { type: Boolean, default: true },
})
defineEmits(['navegar', 'update:mini'])

const p = usePainel()
const auth = useAuth()
const pedirSaida = ref(false)
const aSair = ref(false)

function confirmarSaida() {
  pedirSaida.value = true
}
async function terminar() {
  aSair.value = true
  await auth.sair()
}
const emblema = new URL('../assets/emblema.png', import.meta.url).href

const grupos = computed(() => {
  // modo comparativo: contagens do último ano seleccionado (os anos não são somados)
  const r = p.comparativo ? p.resUltimo : p.res
  const ok = p.temDados
  const emAno = p.comparativo ? ` em ${p.ultimoAno}` : ''
  const share = (v) => (ok ? `${fmtPct(v, r.total)} dos casos${emAno}` : '')
  const incompleto =
    ok && r.total
      ? Math.max(r.semClassificacao, r.todos.semIdade, r.todos.semSexo, r.semAvaliacaoDeformidade) /
          r.total >
        0.02
      : false
  return [
    {
      titulo: 'Painel',
      itens: [
        {
          key: 'resumo',
          label: 'Visão geral',
          icone: 'space_dashboard',
          legenda: ok
            ? p.comparativo
              ? `Comparação de ${p.anosOrd.length} anos`
              : `${fmtNum(r.total)} casos novos`
            : '',
        },
      ],
    },
    {
      titulo: 'Indicadores',
      itens: [
        {
          key: 'mb',
          label: 'Multibacilares',
          sigla: 'MB',
          cor: CORES.mb,
          valor: ok ? r.mb.total : null,
          legenda: share(r.mb.total),
        },
        {
          key: 'pb',
          label: 'Paucibacilares',
          sigla: 'PB',
          cor: CORES.pb,
          valor: ok ? r.pb.total : null,
          legenda: share(r.pb.total),
        },
        {
          key: 'gd2',
          label: 'Deformidade grau 2',
          sigla: 'G2',
          cor: CORES.gd2,
          valor: ok ? r.gd2.total : null,
          legenda: share(r.gd2.total),
        },
      ],
    },
    {
      titulo: 'Análise',
      itens: [
        {
          key: 'provincias',
          label: 'Províncias',
          icone: 'map',
          legenda: ok ? `${p.porProvincia.length} províncias` : '',
        },
        {
          key: 'qualidade',
          label: 'Qualidade dos dados',
          icone: 'verified',
          legenda: 'Completude dos registos',
          alerta: incompleto ? 'Há campos com mais de 2% de registos em falta' : '',
        },
      ],
    },
  ]
})

const estado = computed(() =>
  p.erro
    ? { texto: 'Sem ligação ao SISC', classe: 'erro' }
    : p.carregando || !p.meta
      ? { texto: 'A sincronizar…', classe: 'aguarda' }
      : { texto: 'Ligado ao SISC', classe: 'ok' },
)

// sempre na hora de Moçambique, qualquer que seja o fuso do computador
const FUSO = 'Africa/Maputo'
const dataCurta = (d) =>
  d
    ? new Date(d).toLocaleString('pt-PT', {
        timeZone: FUSO,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'
const horaCurta = (d) =>
  d
    ? new Date(d).toLocaleTimeString('pt-PT', {
        timeZone: FUSO,
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'
</script>

<style scoped lang="scss">
.nav {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #0d1b31 0%, #0a1526 100%);
  color: #c7d2e1;
  border-right: 1px solid rgba(255, 255, 255, 0.04);
}

/* ---------- marca ---------- */
.marca {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 18px 16px;
}
.mini .marca {
  justify-content: center;
  padding: 20px 0 16px;
}
.marca-logo {
  width: 42px;
  height: 44px;
  flex: none;
  object-fit: contain;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.35));
}
.marca-nome {
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  letter-spacing: -0.01em;
  line-height: 1.2;
}
.marca-sub {
  font-size: 12px;
  color: #7f93ae;
}

/* ---------- contexto ---------- */
.contexto {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 14px 8px;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 12px;
  color: #a9b8cc;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

/* ---------- grupos ---------- */
.grupo {
  padding: 6px 12px 4px;
}
.mini .grupo {
  padding: 4px 10px;
}
.grupo-titulo {
  padding: 14px 10px 8px;
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #5f7491;
}
.grupo-sep {
  height: 1px;
  margin: 10px 8px;
  background: rgba(255, 255, 255, 0.07);
}

/* ---------- itens ---------- */
.item {
  all: unset;
  box-sizing: border-box;
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px 10px;
  margin-bottom: 2px;
  border-radius: 10px;
  cursor: pointer;
  color: #c7d2e1;
  transition:
    background 0.15s ease,
    color 0.15s ease;
  &:hover {
    background: rgba(255, 255, 255, 0.05);
    color: #fff;
    .item-icone {
      color: #fff;
    }
  }
  &:focus-visible {
    outline: 2px solid #4a9bf0;
    outline-offset: 1px;
  }
  &.activo {
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    &::before {
      content: '';
      position: absolute;
      left: -12px;
      top: 8px;
      bottom: 8px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--acento);
    }
    .item-icone:not(.sigla) {
      color: #fff;
      background: var(--acento);
    }
    .item-label {
      font-weight: 600;
    }
  }
}
.mini .item {
  justify-content: center;
  padding: 8px 0;
  &.activo::before {
    left: -10px;
  }
}
.item-icone {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  flex: none;
  display: grid;
  place-items: center;
  color: #8ea3bf;
  background: rgba(255, 255, 255, 0.05);
  transition: all 0.15s ease;
  &.sigla {
    font-size: 11.5px;
    font-weight: 800;
    letter-spacing: 0.02em;
    color: var(--acento);
    background: color-mix(in srgb, var(--acento) 16%, transparent);
    border: 1px solid color-mix(in srgb, var(--acento) 30%, transparent);
  }
}
.item.activo .item-icone.sigla {
  color: #fff;
  background: var(--acento);
  border-color: transparent;
  box-shadow: 0 4px 12px color-mix(in srgb, var(--acento) 40%, transparent);
}
.item-texto {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.item-label {
  font-size: 13.5px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.item-legenda {
  font-size: 11.5px;
  color: #6f84a1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.item.activo .item-legenda {
  color: #9fb0c7;
}
.item-valor {
  flex: none;
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #c7d2e1;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
}
.item.activo .item-valor {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}
.item-alerta {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f5b300;
  box-shadow: 0 0 0 3px rgba(245, 179, 0, 0.18);
  flex: none;
}

/* ---------- rodapé ---------- */
.rodape {
  padding: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.conta {
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  overflow: hidden;
  &.mini {
    background: none;
    border: none;
  }
}
.conta-user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 8px 10px 10px;
}
.mini .conta-user {
  flex-direction: column;
  padding: 4px 0;
  gap: 8px;
}
.avatar {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #4a9bf0 0%, #1757ac 100%);
}
.avatar-estado {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid #0f1b33;
  background: #94a3b8;
  &.ok {
    background: #22c55e;
  }
  &.aguarda {
    background: #f5b300;
  }
  &.erro {
    background: #ef4444;
  }
}
.conta-texto {
  min-width: 0;
}
.conta-nome {
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}
.conta-ambito {
  color: #8ea3c4;
  font-size: 11.5px;
}
.sair {
  all: unset;
  box-sizing: border-box;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  color: #8ea3c4;
  cursor: pointer;
  flex: none;
  &:hover {
    background: rgba(239, 68, 68, 0.15);
    color: #fca5a5;
  }
  &:focus-visible {
    outline: 2px solid #4a9bf0;
  }
}
.conta-estado {
  padding: 10px 12px 11px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(0, 0, 0, 0.12);
}
.estado-linha {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.estado-pilula {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: #86efac;
  &.aguarda {
    color: #fcd34d;
  }
  &.erro {
    color: #fca5a5;
  }
}
.estado-versao {
  font-size: 10.5px;
  color: #6f84a1;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 1px 6px;
}
.estado-dados {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 10px;
  margin: 8px 0 0;
  font-size: 11.5px;
  dt {
    color: #6f84a1;
  }
  dd {
    margin: 0;
    color: #c5d2e4;
    text-align: right;
    font-variant-numeric: tabular-nums;
    span {
      color: #6f84a1;
    }
  }
}
.estado {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: currentColor;
  box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 22%, transparent);
}
.aguarda .estado {
  animation: pulsar 1.2s ease-in-out infinite;
}
@keyframes pulsar {
  50% {
    opacity: 0.35;
  }
}
.recolher {
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12.5px;
  color: #7f93ae;
  cursor: pointer;
  &:hover {
    background: rgba(255, 255, 255, 0.05);
    color: #fff;
  }
  &:focus-visible {
    outline: 2px solid #4a9bf0;
  }
}
.mini .recolher {
  justify-content: center;
}

/* ---------- confirmação de saída ---------- */
.saida {
  width: 380px;
  max-width: calc(100vw - 32px);
  background: #fff;
  border-radius: 16px;
  padding: 28px 24px 20px;
  text-align: center;
  box-shadow: 0 24px 60px -20px rgba(15, 23, 42, 0.35);
  h2 {
    margin: 14px 0 6px;
    font-size: 19px;
    font-weight: 700;
    line-height: 1.3;
    color: #0f172a;
  }
  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: #64748b;
  }
}
.saida-icone {
  width: 48px;
  height: 48px;
  margin: 0 auto;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #dc2626;
  background: #fee2e2;
  box-shadow: 0 0 0 6px #fef2f2;
}
.saida-conta {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  margin-top: 18px;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
}
.saida-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: #1b64be;
}
.saida-nome {
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}
.saida-user {
  font-size: 12px;
  color: #64748b;
}
.saida-botoes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 22px;
  .q-btn {
    height: 42px;
    border-radius: 8px;
    font-weight: 600;
    font-size: 14px;
  }
}
.saida-cancelar {
  color: #334155;
  &:before {
    border-color: #cbd5e1;
  }
}
.saida-ok {
  background: #dc2626;
  color: #fff;
  &:hover {
    background: #b91c1c;
  }
}
</style>
