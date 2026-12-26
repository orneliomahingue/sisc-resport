<template>
  <q-dialog v-model="aberto" maximized-on-mobile @show="carregar">
    <q-card class="di">
      <!-- Cabeçalho -->
      <header class="di-cab">
        <div class="di-icone"><q-icon name="person_search" size="22px" /></div>
        <div class="col">
          <div class="di-titulo">Rastreio de registos incompletos</div>
          <div class="di-sub">
            <span class="di-tag"><q-icon name="place" size="13px" />{{ p.ambito }}</span>
            <span class="di-tag"
              ><q-icon name="event" size="13px" />Casos novos de {{ p.periodo }}</span
            >
          </div>
        </div>
        <div class="di-exportar">
          <q-btn
            unelevated
            no-caps
            size="sm"
            icon="description"
            label="Exportar Word"
            class="di-btn-word"
            :loading="gerandoWord"
            :disable="!filtrados.length"
            @click="exportarWord"
          >
            <q-tooltip max-width="260px">
              Relatório Word com a lista visível (respeita o filtro e a pesquisa), por província,
              com os supervisores a contactar
            </q-tooltip>
          </q-btn>
          <q-btn
            outline
            no-caps
            size="sm"
            icon="file_download"
            label="CSV"
            class="di-btn-csv"
            :disable="!filtrados.length"
            @click="exportar"
          >
            <q-tooltip>Exportar a lista filtrada para CSV (abre no Excel)</q-tooltip>
          </q-btn>
        </div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Fechar" class="di-fechar" />
      </header>

      <!-- Estados -->
      <div v-if="carregando" class="di-corpo">
        <div class="di-resumo">
          <q-skeleton v-for="i in 5" :key="i" height="62px" class="di-stat" />
        </div>
        <q-skeleton v-for="i in 5" :key="i" height="46px" class="q-mt-sm" />
      </div>
      <div v-else-if="erro" class="di-corpo">
        <div class="di-erro">
          <q-icon name="error_outline" size="18px" /> {{ erro }}
          <q-btn flat dense no-caps size="sm" label="Tentar novamente" @click="carregar" />
        </div>
      </div>
      <div v-else-if="dados && !dados.registos.length" class="di-corpo di-vazio">
        <div class="di-vazio-icone"><q-icon name="task_alt" size="34px" /></div>
        <div class="di-vazio-titulo">Nenhum registo incompleto</div>
        <div>Todos os casos novos de {{ p.periodo }} têm os campos essenciais preenchidos.</div>
      </div>

      <div v-else-if="dados" class="di-corpo">
        <!-- Resumo -->
        <div class="di-resumo">
          <div v-for="r in resumo" :key="r.label" class="di-stat" :class="{ texto: r.texto }">
            <span class="di-stat-icone"><q-icon :name="r.icone" size="17px" /></span>
            <div class="col">
              <div class="di-stat-valor">{{ r.valor }}</div>
              <div class="di-stat-label">{{ r.label }}</div>
            </div>
          </div>
        </div>

        <!-- Barra de ferramentas (fixa ao rolar) -->
        <div class="di-barra">
          <q-input
            v-model="busca"
            dense
            outlined
            clearable
            placeholder="Procurar paciente, NID, utilizador, distrito ou US"
            class="di-busca"
          >
            <template #prepend><q-icon name="search" size="18px" /></template>
          </q-input>
          <div class="di-filtros" role="tablist" aria-label="Filtrar por problema">
            <button
              v-for="f in filtros"
              :key="f.key"
              type="button"
              role="tab"
              :aria-selected="filtro === f.key"
              class="di-chip"
              :class="{ activo: filtro === f.key, grave: f.grave, atencao: f.grave === false }"
              @click="filtro = f.key"
            >
              <q-icon v-if="f.icone" :name="f.icone" size="14px" />
              {{ f.label }}
              <b>{{ fmtNum(f.n) }}</b>
            </button>
          </div>
        </div>

        <!-- Por província -->
        <section
          v-for="g in grupos"
          :key="g.provincia"
          class="di-prov"
          :class="{ recolhida: recolhidas.has(g.provincia) }"
        >
          <div class="di-prov-cab">
            <button
              type="button"
              class="di-prov-toggle"
              :aria-expanded="!recolhidas.has(g.provincia)"
              @click="alternar(g.provincia)"
            >
              <q-icon name="expand_more" size="20px" class="di-chevron" />
              <span class="di-prov-nome">{{ g.provincia }}</span>
              <span class="di-prov-n">{{ plural(g.registos.length, 'registo', 'registos') }}</span>
            </button>

            <div class="di-sup">
              <span class="di-sup-label">Supervisão provincial</span>
              <div v-if="g.supervisores.length" class="di-avatares">
                <span
                  v-for="s in g.supervisores.slice(0, 4)"
                  :key="s.username"
                  class="di-avatar"
                  :style="{ background: corAvatar(s.username) }"
                >
                  {{ iniciais(s.nome) }}
                  <q-tooltip
                    >{{ s.nome
                    }}<template v-if="s.telefone"> · {{ s.telefone }}</template></q-tooltip
                  >
                </span>
                <span v-if="g.supervisores.length > 4" class="di-avatar mais">
                  +{{ g.supervisores.length - 4 }}
                  <q-tooltip max-width="260px">
                    {{
                      g.supervisores
                        .slice(4)
                        .map((s) => s.nome)
                        .join(', ')
                    }}
                  </q-tooltip>
                </span>
                <span class="di-sup-nomes ellipsis">
                  {{ g.supervisores.map((s) => s.nome).join(', ') }}
                </span>
              </div>
              <span v-else class="di-sup-vazio">Sem supervisor de lepra registado</span>
            </div>

            <q-btn
              unelevated
              no-caps
              size="sm"
              :icon="copiada === g.provincia ? 'check' : 'forward_to_inbox'"
              :label="copiada === g.provincia ? 'Mensagem copiada' : 'Copiar mensagem'"
              class="di-copiar"
              :class="{ ok: copiada === g.provincia }"
              @click="copiar(g)"
            >
              <q-tooltip max-width="260px">
                Copia uma mensagem pronta para o supervisor provincial, com a lista dos registos a
                corrigir. Cole-a no e-mail ou no WhatsApp.
              </q-tooltip>
            </q-btn>
          </div>

          <div v-show="!recolhidas.has(g.provincia)" class="di-scroll">
            <table class="di-tabela">
              <colgroup>
                <col style="width: 18%" />
                <col style="width: 10%" />
                <col style="width: 18%" />
                <col style="width: 20%" />
                <col style="width: 21%" />
                <col style="width: 13%" />
              </colgroup>
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Data do caso</th>
                  <th>Local</th>
                  <th>A corrigir</th>
                  <th>Introduzido por</th>
                  <th>Registado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in g.registos" :key="r.id">
                  <td>
                    <div class="di-forte di-paciente" :title="r.paciente">
                      {{ r.paciente || 'Sem nome registado' }}
                    </div>
                    <span class="di-nid">{{ r.nid || 'sem NID' }}</span>
                  </td>
                  <td class="num">{{ data(r.dataCaso) }}</td>
                  <td>
                    <div class="di-forte">{{ r.unidade || '—' }}</div>
                    <div class="di-fraco">{{ r.distrito }}</div>
                  </td>
                  <td>
                    <span
                      v-for="k in r.problemas"
                      :key="k"
                      class="di-pill"
                      :class="TIPOS[k].grave ? 'grave' : 'atencao'"
                    >
                      <q-icon :name="TIPOS[k].icone" size="13px" />{{ rotulo(k, r) }}
                    </span>
                  </td>
                  <td>
                    <div class="di-quem">
                      <span
                        class="di-avatar pequeno"
                        :style="{ background: corAvatar(r.username) }"
                      >
                        {{ iniciais(r.utilizador) }}
                      </span>
                      <div class="col" style="min-width: 0">
                        <div class="di-forte ellipsis">{{ r.utilizador }}</div>
                        <div class="di-fraco ellipsis">@{{ r.username }}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="num">{{ data(r.registadoEm) }}</div>
                    <div class="di-fraco">{{ haQuanto(r.registadoEm) }}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div v-if="!grupos.length" class="di-nada">
          <q-icon name="search_off" size="28px" />
          <div>Nenhum registo corresponde à pesquisa ou ao filtro.</div>
        </div>
      </div>

      <!-- Rodapé -->
      <footer class="di-rodape">
        <q-icon name="lock" size="14px" />
        <span>
          Contém o nome e o NID dos pacientes. Partilhe apenas com o supervisor responsável, pelos
          canais oficiais.
        </span>
        <span v-if="dados" class="di-rodape-dir">
          {{ plural(filtrados.length, 'registo visível', 'registos visíveis') }}
        </span>
      </footer>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { useAuth } from 'stores/auth'
import { computed, ref } from 'vue'
import { copyToClipboard, exportFile, useQuasar } from 'quasar'
import { api } from 'boot/axios'
import { usePainel } from 'stores/painel'
import { fmtNum } from 'src/lib/lepra.js'

const aberto = defineModel({ type: Boolean, default: false })
const p = usePainel()
const $q = useQuasar()

const dados = ref(null)
const carregando = ref(false)
const erro = ref('')
const filtro = ref('todos')
const busca = ref('')
const recolhidas = ref(new Set())
const copiada = ref('')
const gerandoWord = ref(false)

// aparência de cada tipo de problema (grave: dado em falta; atenção: a confirmar)
const TIPOS = {
  classificacao: { icone: 'category', grave: true },
  idade: { icone: 'cake', grave: true },
  sexo: { icone: 'wc', grave: true },
  deformidade: { icone: 'accessible', grave: false },
  idadeImprovavel: { icone: 'priority_high', grave: false },
}
const plural = (n, um, varios) => `${fmtNum(n)} ${n === 1 ? um : varios}`
const iniciais = (nome) =>
  String(nome || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0].toUpperCase())
    .join('')
const CORES_AVATAR = ['#1b64be', '#0f766e', '#7c3aed', '#b45309', '#be185d', '#475569']
const corAvatar = (txt) =>
  CORES_AVATAR[[...String(txt)].reduce((s, c) => s + c.charCodeAt(0), 0) % CORES_AVATAR.length]

function alternar(prov) {
  const s = new Set(recolhidas.value)
  if (s.has(prov)) s.delete(prov)
  else s.add(prov)
  recolhidas.value = s
}

/** "há 3 dias", "há 2 meses"… */
function haQuanto(iso) {
  if (!iso) return ''
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000)
  if (d < 1) return 'hoje'
  if (d === 1) return 'ontem'
  if (d < 31) return `há ${d} dias`
  const m = Math.round(d / 30.4)
  if (m < 12) return `há ${m} ${m === 1 ? 'mês' : 'meses'}`
  const a = Math.round(d / 365)
  return `há ${a} ${a === 1 ? 'ano' : 'anos'}`
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  filtro.value = 'todos'
  busca.value = ''
  recolhidas.value = new Set()
  try {
    const { data } = await api.get('/qualidade/incompletos', {
      params: { anos: p.anosOrd.join(','), prov: p.provincia },
    })
    dados.value = data
  } catch (e) {
    erro.value = `Não foi possível obter os registos: ${e.response?.data?.erro || e.message}`
  } finally {
    carregando.value = false
  }
}

const filtros = computed(() => {
  if (!dados.value) return []
  return [
    { key: 'todos', label: 'Todos', n: dados.value.registos.length },
    ...Object.entries(dados.value.problemas)
      .map(([key, label]) => ({ key, label, n: dados.value.contagem[key] || 0, ...TIPOS[key] }))
      .filter((f) => f.n > 0),
  ]
})

// resumo do topo (sobre todos os registos, não só os filtrados)
const resumo = computed(() => {
  const rs = dados.value?.registos || []
  const top = filtros.value.filter((f) => f.key !== 'todos').sort((a, b) => b.n - a.n)[0]
  return [
    { label: 'registos a corrigir', valor: fmtNum(rs.length), icone: 'assignment_late' },
    {
      label: 'províncias',
      valor: fmtNum(new Set(rs.map((r) => r.provincia)).size),
      icone: 'map',
    },
    {
      label: 'distritos',
      valor: fmtNum(new Set(rs.map((r) => `${r.provincia}|${r.distrito}`)).size),
      icone: 'location_city',
    },
    {
      label: 'utilizadores a contactar',
      valor: fmtNum(new Set(rs.map((r) => r.username)).size),
      icone: 'badge',
    },
    ...(top
      ? [{ label: 'problema mais frequente', valor: top.label, icone: top.icone, texto: true }]
      : []),
  ]
})

const filtrados = computed(() => {
  if (!dados.value) return []
  const q = (busca.value || '').trim().toLowerCase()
  return dados.value.registos.filter(
    (r) =>
      (filtro.value === 'todos' || r.problemas.includes(filtro.value)) &&
      (!q ||
        [r.paciente, r.nid, r.utilizador, r.username, r.distrito, r.unidade, r.provincia]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  )
})

const grupos = computed(() => {
  const m = new Map()
  for (const r of filtrados.value) {
    if (!m.has(r.provincia)) {
      m.set(r.provincia, {
        provincia: r.provincia,
        supervisores: dados.value.supervisores[r.provincia] || [],
        registos: [],
      })
    }
    m.get(r.provincia).registos.push(r)
  }
  return [...m.values()]
})

const data = (iso) =>
  iso
    ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('pt-PT', {
        timeZone: 'Africa/Maputo',
      })
    : '—'

function rotulo(k, r) {
  if (k === 'idadeImprovavel') return `Idade improvável (${r.idade})`
  return dados.value.problemas[k]
}

async function copiar(g) {
  const linhas = g.registos.map(
    (r) =>
      `• NID ${r.nid || '(sem NID)'} — ${r.distrito}, US ${r.unidade}, caso de ${data(r.dataCaso)}: ` +
      `${r.problemas.map((k) => rotulo(k, r).toLowerCase()).join(', ')}. ` +
      `Introduzido por ${r.utilizador} (${r.username}).`,
  )
  const nomes = g.supervisores.map((s) => s.nome).join(', ')
  const texto = [
    `Caro(a) supervisor(a)${nomes ? ` ${nomes}` : ''},`,
    '',
    `Na verificação da qualidade dos dados de lepra no SISC (casos novos de ${p.periodo}), ` +
      `foram identificados ${g.registos.length} registo(s) da Província de ${g.provincia} com ` +
      'informação em falta ou a confirmar:',
    '',
    ...linhas,
    '',
    'Solicitamos que os registos sejam corrigidos no SISC junto dos utilizadores indicados.',
    '',
    'Com os melhores cumprimentos,',
    'Gestão de Dados — Programa Nacional de Controlo da Lepra',
  ].join('\n')
  try {
    await copyToClipboard(texto)
    copiada.value = g.provincia
    setTimeout(() => {
      if (copiada.value === g.provincia) copiada.value = ''
    }, 2500)
    $q.notify({
      type: 'positive',
      icon: 'content_copy',
      message: `Mensagem para ${g.provincia} copiada. Cole-a no e-mail ou no WhatsApp.`,
    })
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível copiar a mensagem.' })
  }
}

async function exportarWord() {
  gerandoWord.value = true
  try {
    const resp = await api.post(
      '/qualidade/incompletos/relatorio',
      {
        anos: p.anosOrd,
        provincia: p.provincia,
        problema: filtro.value,
        busca: busca.value || '',
        elaboradoPor: localStorage.getItem('sisc.elaboradoPor') || useAuth().utilizador?.nome || '',
      },
      { responseType: 'blob', timeout: 180000 },
    )
    const nome =
      /filename="([^"]+)"/.exec(resp.headers['content-disposition'] || '')?.[1] ||
      'Rastreio_Incompletos.docx'
    const url = URL.createObjectURL(resp.data)
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    $q.notify({ type: 'positive', icon: 'description', message: `Relatório Word gerado: ${nome}` })
  } catch (e) {
    let msg = e.message
    try {
      msg = JSON.parse(await e.response?.data?.text?.())?.erro || msg
    } catch {
      /* resposta não é JSON */
    }
    $q.notify({ type: 'negative', message: `Não foi possível gerar o Word: ${msg}` })
  } finally {
    gerandoWord.value = false
  }
}

function exportar() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = [
    'Província',
    'Distrito',
    'Unidade sanitária',
    'NID',
    'Data do caso',
    'A corrigir',
    'Introduzido por',
    'Utilizador',
    'Registado em',
    'Supervisor(es) provincial(is)',
  ]
  const corpo = filtrados.value.map((r) =>
    [
      r.provincia,
      r.distrito,
      r.unidade,
      r.nid,
      data(r.dataCaso),
      r.problemas.map((k) => rotulo(k, r)).join('; '),
      r.utilizador,
      r.username,
      data(r.registadoEm),
      (dados.value.supervisores[r.provincia] || []).map((s) => s.nome).join('; '),
    ]
      .map(esc)
      .join(';'),
  )
  const ok = exportFile(
    `registos_incompletos_${p.provincia === 'ALL' ? 'Nacional' : p.provincia}_${p.periodo}.csv`,
    '\ufeff' + [cab.map(esc).join(';'), ...corpo].join('\r\n'),
    'text/csv',
  )
  if (ok !== true) $q.notify({ type: 'negative', message: 'O navegador bloqueou a transferência.' })
}
</script>

<style scoped lang="scss">
$grave: #b91c1c;
$grave-bg: #fef2f2;
$grave-borda: #fecaca;
$atencao: #9a3412;
$atencao-bg: #fff7ed;
$atencao-borda: #fed7aa;
$azul: #1b64be;

.di {
  width: 1120px;
  max-width: 96vw;
  max-height: 90vh;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 30px 80px -20px rgba(15, 23, 42, 0.35);
}

/* ---------- cabeçalho ---------- */
.di-cab {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid #eef2f6;
  background: linear-gradient(180deg, #fffaf5 0%, #fff 100%);
}
.di-icone {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  flex: none;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #fb923c 0%, #c2410c 100%);
  box-shadow: 0 8px 18px -6px rgba(194, 65, 12, 0.55);
}
.di-titulo {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #0f172a;
}
.di-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 5px;
}
.di-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #475569;
  background: #f1f5f9;
  border-radius: 999px;
  padding: 2px 9px 2px 7px;
}
.di-exportar {
  display: flex;
  gap: 8px;
}
.di-btn-word {
  border-radius: 10px;
  background: #1b64be;
  color: #fff;
  font-weight: 600;
}
.di-btn-csv {
  border-radius: 10px;
  color: #334155;
  font-weight: 600;
}
.di-fechar {
  color: #64748b;
}

/* ---------- corpo ---------- */
.di-corpo {
  padding: 18px 22px 22px;
  overflow: auto;
  flex: 1 1 auto;
  background: #fbfcfe;
}

.di-resumo {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
}
.di-stat {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 14px;
  padding: 11px 13px;
  &:first-child {
    border-color: $atencao-borda;
    background: $atencao-bg;
    .di-stat-icone {
      background: #ffedd5;
      color: $atencao;
    }
    .di-stat-valor {
      color: $atencao;
    }
  }
  &.texto .di-stat-valor {
    font-size: 14px;
    line-height: 1.3;
  }
}
.di-stat-icone {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex: none;
  display: grid;
  place-items: center;
  background: #eef4fc;
  color: $azul;
}
.di-stat-valor {
  font-size: 20px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.di-stat-label {
  font-size: 11.5px;
  color: #64748b;
}

/* ---------- barra de ferramentas ---------- */
.di-barra {
  position: sticky;
  top: -18px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin: 16px -22px 14px;
  padding: 12px 22px;
  background: rgba(251, 252, 254, 0.94);
  backdrop-filter: blur(6px);
  border-top: 1px solid #eef2f6;
  border-bottom: 1px solid #eef2f6;
}
.di-busca {
  flex: 0 1 320px;
  :deep(.q-field__control) {
    border-radius: 11px;
    background: #fff;
  }
}
.di-filtros {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.di-chip {
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #334155;
  border-radius: 999px;
  padding: 5px 11px;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
  b {
    font-variant-numeric: tabular-nums;
    background: #f1f5f9;
    border-radius: 999px;
    padding: 0 7px;
    font-size: 11.5px;
  }
  &.grave .q-icon {
    color: $grave;
  }
  &.atencao .q-icon {
    color: $atencao;
  }
  &:hover {
    border-color: #94a3b8;
  }
  &:focus-visible {
    outline: 2px solid $azul;
    outline-offset: 2px;
  }
  &.activo {
    background: #0f172a;
    border-color: #0f172a;
    color: #fff;
    .q-icon {
      color: #fff;
    }
    b {
      background: rgba(255, 255, 255, 0.18);
    }
  }
}

/* ---------- província ---------- */
.di-prov {
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  & + & {
    margin-top: 12px;
  }
}
.di-prov-cab {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 14px 12px 10px;
  border-bottom: 1px solid #eef2f6;
}
.recolhida .di-prov-cab {
  border-bottom: 0;
}
.di-prov-toggle {
  font: inherit;
  width: 250px;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: 0;
  padding: 4px 6px;
  border-radius: 8px;
  cursor: pointer;
  flex: none;
  &:hover {
    background: #f1f5f9;
  }
  &:focus-visible {
    outline: 2px solid $azul;
  }
}
.di-chevron {
  color: #64748b;
  transition: transform 0.2s;
}
.recolhida .di-chevron {
  transform: rotate(-90deg);
}
.di-prov-nome {
  font-weight: 700;
  font-size: 15px;
  color: #0f172a;
}
.di-prov-n {
  font-size: 11.5px;
  font-weight: 600;
  color: $atencao;
  background: #ffedd5;
  border-radius: 999px;
  padding: 2px 9px;
}
.di-sup {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-left: 16px;
  border-left: 1px solid #eef2f6;
}
.di-sup-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}
.di-avatares {
  display: flex;
  align-items: center;
  min-width: 0;
  .di-avatar + .di-avatar {
    margin-left: -7px;
  }
}
.di-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  flex: none;
  display: inline-grid;
  place-items: center;
  font-size: 10.5px;
  font-weight: 700;
  color: #fff;
  border: 2px solid #fff;
  cursor: default;
  &.mais {
    background: #e2e8f0;
    color: #334155;
  }
  &.pequeno {
    width: 28px;
    height: 28px;
    border: 0;
  }
}
.di-sup-nomes {
  margin-left: 8px;
  font-size: 12.5px;
  color: #334155;
  min-width: 0;
}
.di-sup-vazio {
  font-size: 12.5px;
  color: #94a3b8;
}
.di-copiar {
  flex: none;
  border-radius: 10px;
  background: #eef4fc;
  color: #1757ac;
  font-weight: 600;
  &.ok {
    background: #dcfce7;
    color: #166534;
  }
}

/* ---------- tabela ---------- */
.di-scroll {
  overflow-x: auto;
}
.di-tabela {
  width: 100%;
  min-width: 860px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 13px;
  th {
    text-align: left;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #94a3b8;
    padding: 9px 14px;
    background: #fafbfd;
    border-bottom: 1px solid #eef2f6;
    white-space: nowrap;
  }
  td {
    padding: 11px 14px;
    border-bottom: 1px solid #f1f5f9;
    color: #1e293b;
    vertical-align: middle;
  }
  tr:last-child td {
    border-bottom: 0;
  }
  tbody tr {
    transition: background 0.12s;
  }
  tbody tr:hover td {
    background: #f8fbff;
  }
  .num {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
}
.di-paciente {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 4px;
}
.di-nid {
  display: inline-block;
  font-family: Consolas, 'Cascadia Mono', monospace;
  font-size: 12.5px;
  font-weight: 700;
  color: #0f172a;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  padding: 2px 8px;
  white-space: nowrap;
  user-select: all;
}
.di-forte {
  font-weight: 600;
  color: #0f172a;
}
.di-fraco {
  font-size: 11.5px;
  color: #64748b;
}
.di-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: 8px;
  padding: 3px 9px 3px 7px;
  margin: 2px 4px 2px 0;
  border: 1px solid;
  &.grave {
    background: $grave-bg;
    color: $grave;
    border-color: $grave-borda;
  }
  &.atencao {
    background: $atencao-bg;
    color: $atencao;
    border-color: $atencao-borda;
  }
}
.di-quem {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

/* ---------- estados ---------- */
.di-erro {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #991b1b;
  background: #fee2e2;
  border-radius: 12px;
  padding: 12px 14px;
}
.di-vazio {
  text-align: center;
  color: #475569;
  padding: 48px 20px;
}
.di-vazio-icone {
  width: 64px;
  height: 64px;
  margin: 0 auto;
  border-radius: 20px;
  display: grid;
  place-items: center;
  background: #dcfce7;
  color: #16a34a;
}
.di-vazio-titulo {
  font-weight: 700;
  font-size: 17px;
  color: #0f172a;
  margin: 12px 0 4px;
}
.di-nada {
  text-align: center;
  color: #64748b;
  padding: 32px;
  .q-icon {
    color: #94a3b8;
    margin-bottom: 6px;
  }
}

/* ---------- rodapé ---------- */
.di-rodape {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 22px;
  border-top: 1px solid #eef2f6;
  background: #fff;
  font-size: 12px;
  color: #64748b;
}
.di-rodape-dir {
  margin-left: auto;
  font-weight: 600;
  color: #334155;
  white-space: nowrap;
}

@media (max-width: 760px) {
  .di-prov-cab {
    flex-wrap: wrap;
  }
  .di-prov-toggle {
    width: auto;
  }
  .di-sup {
    border-left: 0;
    padding-left: 6px;
    flex-basis: 100%;
    order: 3;
  }
  .di-busca {
    flex-basis: 100%;
  }
}
</style>
