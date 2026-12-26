<template>
  <q-dialog v-model="aberto" @show="carregar">
    <q-card class="dialogo">
      <q-card-section class="row items-start no-wrap q-pb-none">
        <div class="dialogo-icone"><q-icon name="manage_accounts" size="24px" /></div>
        <div class="col">
          <div class="text-h6 text-weight-bold">Relatório de monitoria</div>
          <div class="text-body2 text-grey-7">
            Casos introduzidos por supervisor e acesso dos utilizadores ao SISC
          </div>
        </div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Fechar" />
      </q-card-section>

      <q-card-section>
        <div class="contexto">
          <div><span>Âmbito</span>{{ p.ambito }}</div>
          <div><span>Casos de</span>{{ p.periodo }}</div>
          <div><span>Inactivo</span>&gt; {{ resumo?.diasInactivo ?? 30 }} dias sem acesso</div>
        </div>

        <!-- Pré-visualização -->
        <div v-if="carregando" class="q-mt-md">
          <div class="numeros">
            <q-skeleton v-for="i in 4" :key="i" height="64px" class="numero" />
          </div>
          <q-skeleton v-for="i in 3" :key="i" type="text" class="q-mt-sm" />
        </div>
        <div v-else-if="erro" class="erro q-mt-md">
          <q-icon name="error_outline" size="18px" /> {{ erro }}
          <q-btn flat dense no-caps size="sm" label="Tentar novamente" @click="carregar" />
        </div>
        <template v-else-if="resumo">
          <div class="numeros q-mt-md">
            <div class="numero">
              <div class="numero-valor">{{ fmtNum(resumo.totais.registos) }}</div>
              <div class="numero-label">Total de casos</div>
            </div>
            <div class="numero">
              <div class="numero-valor">{{ fmtNum(resumo.totais.novos) }}</div>
              <div class="numero-label">Casos novos</div>
            </div>
            <div class="numero">
              <div class="numero-valor">{{ fmtNum(resumo.totais.comRegistos) }}</div>
              <div class="numero-label">Utilizadores com registos</div>
            </div>
            <div class="numero alerta" :class="{ ok: !resumo.totais.inactivos }">
              <div class="numero-valor">
                <q-icon
                  :name="resumo.totais.inactivos ? 'warning_amber' : 'check_circle'"
                  size="18px"
                />
                {{ fmtNum(resumo.totais.inactivos) }}
              </div>
              <div class="numero-label">Sem acesso &gt; {{ resumo.diasInactivo }} dias</div>
            </div>
          </div>

          <div v-if="resumo.inactivos.length" class="lista">
            <div class="lista-titulo">Há mais tempo sem acesso</div>
            <div v-for="u in resumo.inactivos" :key="u.username" class="lista-linha">
              <div class="col ellipsis">
                <div class="lista-nome ellipsis">
                  {{ u.nome }}
                  <q-badge v-if="u.supervisorLepra" rounded class="badge-sup" label="Supervisor" />
                </div>
                <div class="lista-sub ellipsis">
                  {{ [u.provincia, u.distrito].filter((x) => x && x !== '—').join(' · ') || '—' }}
                  · {{ fmtNum(u.total) }} {{ u.total === 1 ? 'caso' : 'casos' }}
                </div>
              </div>
              <span class="dias" :class="{ nunca: u.dias == null }">
                {{ u.dias == null ? 'Nunca acedeu' : `${fmtNum(u.dias)} dias` }}
              </span>
            </div>
            <div class="text-caption text-grey-6 q-mt-xs">
              A lista completa, por província e distrito, está no relatório.
            </div>
          </div>
        </template>

        <q-input
          v-model="elaboradoPor"
          outlined
          dense
          label="Elaborado por (opcional)"
          maxlength="120"
          class="q-mt-md"
        >
          <template #prepend><q-icon name="badge" /></template>
        </q-input>
        <div class="text-caption text-grey-7 q-mt-sm">
          Documento A4 em Times New Roman 12, espaçamento 1,5 e texto justificado: sumário,
          metodologia, registo por província, casos por supervisor em cada distrito (total e casos
          novos, último registo e último acesso), utilizadores sem acesso há mais de
          {{ resumo?.diasInactivo ?? 30 }} dias, supervisores sem registos e recomendações.
        </div>
      </q-card-section>

      <q-card-actions align="right" class="q-px-md q-pb-md">
        <q-btn v-close-popup flat no-caps label="Cancelar" color="grey-8" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="download"
          label="Gerar .docx"
          :loading="gerando"
          :disable="carregando"
          @click="gerar"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { useAuth } from 'stores/auth'
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import { api } from 'boot/axios'
import { usePainel } from 'stores/painel'
import { fmtNum } from 'src/lib/lepra.js'

const aberto = defineModel({ type: Boolean, default: false })
const p = usePainel()
const $q = useQuasar()
const elaboradoPor = ref(
  localStorage.getItem('sisc.elaboradoPor') || useAuth().utilizador?.nome || '',
)
const gerando = ref(false)
const carregando = ref(false)
const erro = ref('')
const resumo = ref(null)

const msgErro = async (e) => {
  let m = e?.response?.data?.erro || e?.message
  if (e?.response?.data instanceof Blob) {
    try {
      m = JSON.parse(await e.response.data.text()).erro || m
    } catch {
      /* resposta não-JSON */
    }
  }
  return m
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  try {
    const { data } = await api.get('/monitoria', {
      params: { anos: p.anosOrd.join(','), prov: p.provincia },
    })
    resumo.value = data
  } catch (e) {
    erro.value = `Não foi possível obter a monitoria: ${await msgErro(e)}`
  } finally {
    carregando.value = false
  }
}

async function gerar() {
  gerando.value = true
  localStorage.setItem('sisc.elaboradoPor', elaboradoPor.value)
  try {
    const resp = await api.post(
      '/monitoria/relatorio',
      { anos: p.anosOrd, provincia: p.provincia, elaboradoPor: elaboradoPor.value },
      { responseType: 'blob' },
    )
    const nome =
      /filename="([^"]+)"/.exec(resp.headers['content-disposition'] || '')?.[1] ||
      'Monitoria_Lepra.docx'
    const url = URL.createObjectURL(resp.data)
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.click()
    URL.revokeObjectURL(url)
    aberto.value = false
    $q.notify({ type: 'positive', icon: 'task_alt', message: `Relatório gerado: ${nome}` })
  } catch (e) {
    $q.notify({ type: 'negative', message: `Falha ao gerar o relatório: ${await msgErro(e)}` })
  } finally {
    gerando.value = false
  }
}
</script>

<style scoped lang="scss">
.dialogo {
  width: 560px;
  max-width: 94vw;
  border-radius: 16px;
}
.dialogo-icone {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: #ede9fe;
  color: #6a4ce2;
  margin-right: 14px;
  flex: none;
}
.contexto {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  div {
    background: #f8fafc;
    border: 1px solid #eef2f6;
    border-radius: 10px;
    padding: 8px 10px;
    font-size: 13px;
    font-weight: 600;
    color: #0f172a;
  }
  span {
    display: block;
    font-size: 11px;
    font-weight: 500;
    color: #64748b;
  }
}
.numeros {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
@media (max-width: 520px) {
  .numeros,
  .contexto {
    grid-template-columns: repeat(2, 1fr);
  }
}
.numero {
  border-radius: 12px;
  padding: 10px 12px;
  background: #f1f5f9;
  &.alerta {
    background: #ffedd5;
    color: #9a3412;
    .numero-valor,
    .numero-label {
      color: #9a3412;
    }
  }
  &.alerta.ok {
    background: #dcfce7;
    .numero-valor,
    .numero-label {
      color: #166534;
    }
  }
}
.numero-valor {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 20px;
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.numero-label {
  font-size: 11.5px;
  color: #475569;
  line-height: 1.25;
}
.lista {
  margin-top: 14px;
  border: 1px solid #eef2f6;
  border-radius: 12px;
  padding: 10px 12px;
}
.lista-titulo {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
  margin-bottom: 4px;
}
.lista-linha {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid #f1f5f9;
  &:last-of-type {
    border-bottom: 0;
  }
}
.lista-nome {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
}
.lista-sub {
  font-size: 11.5px;
  color: #64748b;
}
.badge-sup {
  background: #ede9fe;
  color: #5b3fc4;
  font-size: 10px;
  margin-left: 4px;
  vertical-align: 1px;
}
.dias {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  color: #9a3412;
  background: #ffedd5;
  &.nunca {
    color: #991b1b;
    background: #fee2e2;
  }
}
.erro {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #991b1b;
  background: #fee2e2;
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 13px;
}
</style>
