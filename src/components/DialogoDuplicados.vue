<template>
  <q-dialog v-model="aberto" maximized-on-mobile @show="aoAbrir">
    <q-card class="dd">
      <!-- Cabeçalho -->
      <header class="dd-cab">
        <div class="dd-icone"><q-icon name="content_copy" size="21px" /></div>
        <div class="col">
          <div class="dd-titulo">Registos duplicados</div>
          <div class="dd-sub">
            <span class="dd-tag"><q-icon name="place" size="13px" />{{ p.ambito }}</span>
            <span class="dd-tag"
              ><q-icon name="event" size="13px" />Casos novos de {{ p.periodo }}</span
            >
            <span v-if="dados" class="dd-tag"
              ><q-icon name="history" size="13px" />Comparados com {{ dados.anoAnterior }}</span
            >
          </div>
        </div>
        <div class="dd-exportar">
          <q-btn
            unelevated
            no-caps
            size="sm"
            icon="description"
            label="Exportar Word"
            class="dd-btn-word"
            :loading="gerandoWord"
            :disable="!filtrados.length"
            @click="exportarWord"
          >
            <q-tooltip max-width="260px">
              Relatório Word com os grupos visíveis (respeita o filtro e a pesquisa)
            </q-tooltip>
          </q-btn>
          <q-btn
            outline
            no-caps
            size="sm"
            icon="file_download"
            label="CSV"
            class="dd-btn-csv"
            :disable="!filtrados.length"
            @click="exportarCsv"
          />
        </div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Fechar" class="dd-fechar" />
      </header>

      <div v-if="dados" class="dd-corpo">
        <!-- Barra (fixa ao rolar) -->
        <div class="dd-barra">
          <q-input
            v-model="busca"
            dense
            outlined
            clearable
            placeholder="Procurar NID, utilizador, distrito ou US"
            class="dd-busca"
          >
            <template #prepend><q-icon name="search" size="18px" /></template>
          </q-input>
          <div class="dd-filtros" role="tablist" aria-label="Filtrar por tipo">
            <button
              v-for="f in filtros"
              :key="f.key"
              type="button"
              role="tab"
              :aria-selected="filtro === f.key"
              class="dd-chip"
              :class="[f.key, { activo: filtro === f.key }]"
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
          v-for="pv in provincias"
          :key="pv.provincia"
          class="dd-prov"
          :class="{ recolhida: recolhidas.has(pv.provincia) }"
        >
          <div class="dd-prov-cab">
            <button
              type="button"
              class="dd-prov-toggle"
              :aria-expanded="!recolhidas.has(pv.provincia)"
              @click="alternar(pv.provincia)"
            >
              <q-icon name="expand_more" size="20px" class="dd-chevron" />
              <span class="dd-prov-nome">{{ pv.provincia }}</span>
              <span class="dd-prov-n">{{ plural(pv.grupos.length, 'grupo', 'grupos') }}</span>
            </button>
            <div class="dd-sup">
              <span class="dd-sup-label">Supervisão provincial</span>
              <span v-if="pv.supervisores.length" class="dd-sup-nomes ellipsis">
                {{ pv.supervisores.map((s) => s.nome).join(', ') }}
                <q-tooltip max-width="320px">
                  {{
                    pv.supervisores
                      .map((s) => (s.telefone ? `${s.nome} (${s.telefone})` : s.nome))
                      .join(', ')
                  }}
                </q-tooltip>
              </span>
              <span v-else class="dd-sup-vazio">Sem supervisor de lepra registado</span>
            </div>
          </div>

          <div v-show="!recolhidas.has(pv.provincia)" class="dd-grupos">
            <article v-for="g in pv.grupos" :key="g.id" class="dd-grupo" :class="g.tipo">
              <div class="dd-grupo-cab">
                <span class="dd-gid">{{ g.id }}</span>
                <span class="dd-tipo" :class="g.tipo">
                  <q-icon :name="ICONES[g.tipo]" size="13px" />{{ dados.tipos[g.tipo].label }}
                </span>
                <span class="dd-motivo">{{ motivo(g) }}</span>
                <span v-if="g.aMais" class="dd-amais">
                  +{{ g.aMais }} {{ g.aMais === 1 ? 'caso a mais' : 'casos a mais' }}
                </span>
              </div>
              <div class="dd-scroll">
                <table class="dd-tabela">
                  <colgroup>
                    <col style="width: 12%" />
                    <col style="width: 11%" />
                    <col style="width: 21%" />
                    <col style="width: 10%" />
                    <col style="width: 18%" />
                    <col style="width: 18%" />
                    <col style="width: 10%" />
                  </colgroup>
                  <tbody>
                    <tr v-for="r in g.registos" :key="r.id" :class="{ fora: r.foraDoPeriodo }">
                      <td>
                        <span v-if="r.original" class="dd-sit original">
                          <q-icon name="verified" size="13px" />Original
                        </span>
                        <span v-else class="dd-sit" :class="g.tipo">
                          <q-icon
                            :name="g.tipo === 'nid' ? 'edit' : 'find_in_page'"
                            size="13px"
                          />{{ g.tipo === 'nid' ? 'Corrigir NID' : 'Verificar' }}
                        </span>
                      </td>
                      <td>
                        <span class="dd-nid">{{ r.nid || 'sem NID' }}</span>
                      </td>
                      <td>
                        <div class="dd-forte">{{ r.nomeCompleto || '—' }}</div>
                        <div class="dd-fraco">
                          {{ r.sexo === 'F' ? 'Feminino' : r.sexo === 'M' ? 'Masculino' : '—' }}
                          · {{ r.idade ?? '?' }} anos
                        </div>
                      </td>
                      <td>
                        <div class="num">{{ data(r.dataCaso) }}</div>
                        <div v-if="r.foraDoPeriodo" class="dd-fraco">fora do período</div>
                      </td>
                      <td>
                        <div class="dd-forte ellipsis">{{ r.unidade }}</div>
                        <div class="dd-fraco ellipsis">{{ r.distrito }}</div>
                      </td>
                      <td>
                        <div class="dd-forte ellipsis">{{ r.utilizador }}</div>
                        <div class="dd-fraco ellipsis">@{{ r.username }}</div>
                      </td>
                      <td>
                        <div class="dd-fraco">registado</div>
                        <div class="num">{{ data(r.registadoEm) }}</div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        </section>

        <div v-if="!provincias.length" class="dd-nada">
          <q-icon name="search_off" size="28px" />
          <div>Nenhum grupo corresponde à pesquisa ou ao filtro.</div>
        </div>
      </div>

      <footer class="dd-rodape">
        <q-icon name="lock" size="14px" />
        <span>
          Contém o nome e o NID dos pacientes. Partilhe apenas com o supervisor responsável. O Word
          e o CSV levam só as iniciais.
        </span>
        <span v-if="dados" class="dd-rodape-dir">
          {{ plural(filtrados.length, 'grupo visível', 'grupos visíveis') }}
        </span>
      </footer>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { useAuth } from 'stores/auth'
import { computed, ref } from 'vue'
import { exportFile, useQuasar } from 'quasar'
import { api } from 'boot/axios'
import { usePainel } from 'stores/painel'
import { fmtNum } from 'src/lib/lepra.js'

const props = defineProps({ dados: { type: Object, default: null } })
const aberto = defineModel({ type: Boolean, default: false })
const p = usePainel()
const $q = useQuasar()

const filtro = ref('todos')
const busca = ref('')
const recolhidas = ref(new Set())
const gerandoWord = ref(false)

const ICONES = { confirmado: 'error', provavel: 'report', possivel: 'help', nid: 'badge' }
const plural = (n, um, varios) => `${fmtNum(n)} ${n === 1 ? um : varios}`

function aoAbrir() {
  filtro.value = 'todos'
  busca.value = ''
  recolhidas.value = new Set()
}
function alternar(prov) {
  const s = new Set(recolhidas.value)
  if (s.has(prov)) s.delete(prov)
  else s.add(prov)
  recolhidas.value = s
}

const filtros = computed(() => {
  const d = props.dados
  if (!d) return []
  return [
    { key: 'todos', label: 'Todos', n: d.grupos.length },
    ...Object.entries(d.tipos)
      .map(([key, t]) => ({ key, label: t.label, n: d.contagem[key] || 0, icone: ICONES[key] }))
      .filter((f) => f.n > 0),
  ]
})

const filtrados = computed(() => {
  const d = props.dados
  if (!d) return []
  const q = (busca.value || '').trim().toLowerCase()
  return d.grupos.filter(
    (g) =>
      (filtro.value === 'todos' || g.tipo === filtro.value) &&
      (!q ||
        g.registos
          .map((r) =>
            [r.nid, r.utilizador, r.username, r.distrito, r.unidade, r.provincia].join(' '),
          )
          .join(' ')
          .toLowerCase()
          .includes(q)),
  )
})

const provincias = computed(() => {
  const m = new Map()
  for (const g of filtrados.value) {
    if (!m.has(g.provincia)) {
      m.set(g.provincia, {
        provincia: g.provincia,
        supervisores: props.dados.supervisores[g.provincia] || [],
        grupos: [],
      })
    }
    m.get(g.provincia).grupos.push(g)
  }
  return [...m.values()]
})

function motivo(g) {
  const r = g.registos[0]
  if (g.tipo === 'confirmado') return `A mesma ficha tem ${g.registos.length} registos de caso novo`
  if (g.tipo === 'provavel') return `NID ${r.nid} repetido em ${r.unidade}, mesmo sexo e idade`
  if (g.tipo === 'possivel')
    return `Mesmo nome (${r.nomeCompleto}), sexo e idade no distrito de ${r.distrito}`
  return `NID ${r.nid} usado para doentes diferentes em ${r.unidade}`
}

const data = (iso) =>
  iso
    ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('pt-PT', {
        timeZone: 'Africa/Maputo',
      })
    : '—'

async function exportarWord() {
  gerandoWord.value = true
  try {
    const resp = await api.post(
      '/qualidade/duplicados/relatorio',
      {
        anos: p.anosOrd,
        provincia: p.provincia,
        tipo: filtro.value,
        busca: busca.value || '',
        elaboradoPor: localStorage.getItem('sisc.elaboradoPor') || useAuth().utilizador?.nome || '',
      },
      { responseType: 'blob', timeout: 180000 },
    )
    const nome =
      /filename="([^"]+)"/.exec(resp.headers['content-disposition'] || '')?.[1] ||
      'Duplicados_Lepra.docx'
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

function exportarCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = [
    'Grupo',
    'Tipo',
    'Situação',
    'Província',
    'Distrito',
    'Unidade sanitária',
    'NID',
    'Iniciais',
    'Sexo',
    'Idade',
    'Data do caso',
    'Introduzido por',
    'Utilizador',
    'Registado em',
  ]
  const linhas = filtrados.value.flatMap((g) =>
    g.registos.map((r) =>
      [
        g.id,
        props.dados.tipos[g.tipo].label,
        r.original ? 'Original' : g.tipo === 'nid' ? 'Corrigir NID' : 'Verificar',
        r.provincia,
        r.distrito,
        r.unidade,
        r.nid,
        r.iniciais,
        r.sexo,
        r.idade ?? '',
        data(r.dataCaso),
        r.utilizador,
        r.username,
        data(r.registadoEm),
      ]
        .map(esc)
        .join(';'),
    ),
  )
  const ok = exportFile(
    `duplicados_${p.provincia === 'ALL' ? 'Nacional' : p.provincia}_${p.periodo}.csv`,
    '\ufeff' + [cab.map(esc).join(';'), ...linhas].join('\r\n'),
    'text/csv',
  )
  if (ok !== true) $q.notify({ type: 'negative', message: 'O navegador bloqueou a transferência.' })
}
</script>

<style scoped lang="scss">
$verm: #b91c1c;
$verm-bg: #fef2f2;
$verm-borda: #fecaca;
$lar: #9a3412;
$lar-bg: #fff7ed;
$lar-borda: #fed7aa;
$azul: #1b64be;

.dd {
  width: 1140px;
  max-width: 96vw;
  max-height: 90vh;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 30px 80px -20px rgba(15, 23, 42, 0.35);
}
.dd-cab {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid #eef2f6;
  background: linear-gradient(180deg, #fff6f6 0%, #fff 100%);
}
.dd-icone {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  flex: none;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #f87171 0%, #b91c1c 100%);
  box-shadow: 0 8px 18px -6px rgba(185, 28, 28, 0.5);
}
.dd-titulo {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #0f172a;
}
.dd-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 5px;
}
.dd-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #475569;
  background: #f1f5f9;
  border-radius: 999px;
  padding: 2px 9px 2px 7px;
}
.dd-exportar {
  display: flex;
  gap: 8px;
}
.dd-btn-word {
  border-radius: 10px;
  background: $azul;
  color: #fff;
  font-weight: 600;
}
.dd-btn-csv {
  border-radius: 10px;
  color: #334155;
  font-weight: 600;
}
.dd-fechar {
  color: #64748b;
}
.dd-corpo {
  padding: 0 22px 22px;
  overflow: auto;
  flex: 1 1 auto;
  background: #fbfcfe;
}
.dd-barra {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin: 0 -22px 14px;
  padding: 12px 22px;
  background: rgba(251, 252, 254, 0.95);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid #eef2f6;
}
.dd-busca {
  flex: 0 1 320px;
  :deep(.q-field__control) {
    border-radius: 11px;
    background: #fff;
  }
}
.dd-filtros {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dd-chip {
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
  b {
    font-variant-numeric: tabular-nums;
    background: #f1f5f9;
    border-radius: 999px;
    padding: 0 7px;
    font-size: 11.5px;
  }
  &.confirmado .q-icon,
  &.provavel .q-icon {
    color: $verm;
  }
  &.possivel .q-icon {
    color: $lar;
  }
  &.nid .q-icon {
    color: #475569;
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

/* província */
.dd-prov {
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 16px;
  overflow: hidden;
  & + & {
    margin-top: 12px;
  }
}
.dd-prov-cab {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 14px 12px 10px;
  border-bottom: 1px solid #eef2f6;
}
.recolhida .dd-prov-cab {
  border-bottom: 0;
}
.dd-prov-toggle {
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
}
.dd-chevron {
  color: #64748b;
  transition: transform 0.2s;
}
.recolhida .dd-chevron {
  transform: rotate(-90deg);
}
.dd-prov-nome {
  font-weight: 700;
  font-size: 15px;
  color: #0f172a;
}
.dd-prov-n {
  font-size: 11.5px;
  font-weight: 600;
  color: $verm;
  background: #fee2e2;
  border-radius: 999px;
  padding: 2px 9px;
}
.dd-sup {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 16px;
  border-left: 1px solid #eef2f6;
}
.dd-sup-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}
.dd-sup-nomes {
  font-size: 12.5px;
  color: #334155;
}
.dd-sup-vazio {
  font-size: 12.5px;
  color: #94a3b8;
}

/* grupos */
.dd-grupos {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dd-grupo {
  border: 1px solid #eef2f6;
  border-left: 3px solid #94a3b8;
  border-radius: 12px;
  overflow: hidden;
  &.confirmado,
  &.provavel {
    border-left-color: $verm;
  }
  &.possivel {
    border-left-color: #ea580c;
  }
}
.dd-grupo-cab {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #fafbfd;
  border-bottom: 1px solid #f1f5f9;
}
.dd-gid {
  font-family: Consolas, 'Cascadia Mono', monospace;
  font-size: 12px;
  font-weight: 700;
  color: #64748b;
}
.dd-tipo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: 7px;
  padding: 2px 8px 2px 6px;
  border: 1px solid;
  &.confirmado,
  &.provavel {
    background: $verm-bg;
    color: $verm;
    border-color: $verm-borda;
  }
  &.possivel {
    background: $lar-bg;
    color: $lar;
    border-color: $lar-borda;
  }
  &.nid {
    background: #f1f5f9;
    color: #475569;
    border-color: #e2e8f0;
  }
}
.dd-motivo {
  font-size: 12.5px;
  color: #475569;
}
.dd-amais {
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 700;
  color: $verm;
}
.dd-scroll {
  overflow-x: auto;
}
.dd-tabela {
  width: 100%;
  min-width: 880px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 13px;
  td {
    padding: 8px 12px;
    border-bottom: 1px solid #f5f7fa;
    vertical-align: middle;
    color: #1e293b;
  }
  tr:last-child td {
    border-bottom: 0;
  }
  tr.fora td {
    background: #fcfcfd;
    color: #64748b;
  }
  .num {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
}
.dd-sit {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  &.original {
    color: #166534;
  }
  &.confirmado,
  &.provavel {
    color: $verm;
  }
  &.possivel {
    color: $lar;
  }
  &.nid {
    color: #475569;
  }
}
.dd-nid {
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
.dd-forte {
  font-weight: 600;
  color: #0f172a;
}
.dd-fraco {
  font-size: 11.5px;
  color: #64748b;
}
.dd-nada {
  text-align: center;
  color: #64748b;
  padding: 32px;
}
.dd-rodape {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 22px;
  border-top: 1px solid #eef2f6;
  background: #fff;
  font-size: 12px;
  color: #64748b;
}
.dd-rodape-dir {
  margin-left: auto;
  font-weight: 600;
  color: #334155;
  white-space: nowrap;
}
@media (max-width: 760px) {
  .dd-cab {
    flex-wrap: wrap;
  }
  .dd-prov-cab {
    flex-wrap: wrap;
  }
  .dd-prov-toggle {
    width: auto;
  }
  .dd-sup {
    border-left: 0;
    padding-left: 6px;
    flex-basis: 100%;
  }
  .dd-busca {
    flex-basis: 100%;
  }
}
</style>
