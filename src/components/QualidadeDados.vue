<template>
  <section class="cartao qd">
    <!-- Cabeçalho -->
    <header class="qd-cab">
      <div class="col">
        <div class="qd-titulo">{{ titulo }}</div>
        <div class="qd-sub">{{ subtitulo }}</div>
      </div>
      <div class="qd-indice" :class="geral.nivel.chave">
        <q-icon :name="geral.nivel.icone" size="18px" />
        <div>
          <div class="qd-indice-valor">{{ fmtP(geral.q.pctCompletos) }}</div>
          <div class="qd-indice-label">
            registos completos · {{ geral.nivel.label.toLowerCase() }}
          </div>
        </div>
      </div>
      <q-btn
        unelevated
        no-caps
        size="sm"
        icon="person_search"
        :label="`Rastrear registos${porRastrear ? ` (${fmtNum(porRastrear)})` : ''}`"
        class="qd-rastrear"
        :disable="!geral.q.total"
        @click="rastreio = true"
      >
        <q-tooltip max-width="280px">
          Lista os casos novos com dados em falta ou idade improvável: NID do paciente, unidade
          sanitária, distrito e utilizador que introduziu, para informar o supervisor provincial.
        </q-tooltip>
      </q-btn>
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
    </header>

    <!-- Resumo -->
    <div class="qd-resumo">
      <div v-for="r in resumo" :key="r.label" class="qd-stat">
        <span class="qd-stat-icone" :class="r.classe"><q-icon :name="r.icone" size="16px" /></span>
        <div class="col">
          <div class="qd-stat-valor">{{ r.valor }}</div>
          <div class="qd-stat-label">{{ r.label }}</div>
        </div>
        <q-tooltip max-width="260px">{{ r.ajuda }}</q-tooltip>
      </div>
    </div>

    <!-- Conciliação com os indicadores desagregados do SISC -->
    <div v-if="!porProvincia && conciliacao.some((x) => x.total)" class="qd-conc">
      <div class="qd-conc-cab">
        <span class="qd-conc-icone"><q-icon name="rule_folder" size="18px" /></span>
        <div class="col">
          <div class="qd-conc-titulo">Conciliação com os indicadores do SISC</div>
          <div class="qd-conc-texto">
            O total de casos novos do painel é igual ao indicador oficial
            <b>“Lepra | TRK - Total de casos novos”</b>. A soma dos 8 indicadores desagregados do
            SISC (<i>Novos casos de MB/PB · Adulto/Crianças · F/M</i>) dá um valor maior porque os
            indicadores de adultos usam idade <b>≥ 15</b> e os de crianças <b>≤ 15</b>: quem tem
            <b>exactamente 15 anos é contado duas vezes</b>. O painel segue a OMS (criança &lt; 15
            anos) e conta cada caso uma só vez.
          </div>
        </div>
      </div>

      <div class="qd-conc-linhas">
        <div v-for="x in conciliacao" :key="x.ano" class="qd-conc-linha">
          <div v-if="conciliacao.length > 1" class="qd-conc-ano">{{ x.ano }}</div>
          <div class="qd-conc-num">
            <span>Total oficial (painel)</span><b>{{ fmtNum(x.total) }}</b>
          </div>
          <div class="qd-conc-num">
            <span>Soma dos desagregados SISC</span><b>{{ fmtNum(x.somaSisc) }}</b>
          </div>
          <div class="qd-conc-num" :class="{ alerta: x.idade15 }">
            <span>15 anos contados 2×</span><b>+{{ fmtNum(x.idade15) }}</b>
          </div>
          <div class="qd-conc-num">
            <span>Sem idade, sexo ou classificação</span><b>−{{ fmtNum(x.naoDesagregados) }}</b>
          </div>
        </div>
      </div>

      <div class="qd-conc-accao">
        <q-icon name="build" size="14px" />
        <span>
          <b>Correcção no SISC:</b> alterar o filtro de idade dos 4 indicadores “Novos casos de
          MB/PB Crianças F/M” de <code>&lt;= 15</code> para <code>&lt;= 14</code> (como já fazem os
          indicadores de GD2 em crianças).
          <template v-if="idade5Ultimo.idade5">
            Os indicadores “Novos casos entre 6 e 15 anos” também repetem os casos de 5 anos ({{
              fmtNum(idade5Ultimo.idade5)
            }}<template v-if="conciliacao.length > 1"> em {{ idade5Ultimo.ano }}</template
            >) e incluem os de 15: o filtro correcto é 6–14 anos.
          </template>
          Até lá, use o total oficial como referência.
        </span>
      </div>
    </div>

    <!-- Tabela -->
    <div class="qd-scroll">
      <table class="qd-tabela">
        <thead>
          <tr>
            <th class="esq">{{ porProvincia ? 'Província' : p.umAno ? 'Mês' : 'Ano' }}</th>
            <th>Casos novos</th>
            <th class="qd-col-geral">Registos completos</th>
            <th v-for="c in CAMPOS" :key="c.key">{{ c.label }}</th>
            <th>
              Idade improvável
              <q-tooltip max-width="240px">
                Idade inferior a {{ IDADE_MIN_PLAUSIVEL }} anos ou igual/superior a
                {{ IDADE_MAX_PLAUSIVEL }}: provável erro de digitação ou de data de nascimento.
              </q-tooltip>
            </th>
            <th v-if="!porProvincia" class="esq">Notificação</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in linhas" :key="l.chave" :class="{ 'qd-vazia': !l.q.total }">
            <td class="esq qd-nome">{{ l.label }}</td>
            <td>
              <div class="qd-casos">
                <span class="qd-casos-barra"
                  ><span :style="{ width: `${(l.q.total / maxCasos) * 100}%` }"
                /></span>
                <span class="qd-casos-n">{{ fmtNum(l.q.total) }}</span>
              </div>
            </td>
            <td class="qd-col-geral">
              <div v-if="l.q.total" class="qd-geral">
                <span class="qd-barra" :class="nivelCompletude(l.q.pctCompletos).chave">
                  <span :style="{ width: `${l.q.pctCompletos}%` }" />
                </span>
                <b>{{ fmtP(l.q.pctCompletos) }}</b>
              </div>
              <span v-else class="qd-traco">—</span>
            </td>
            <td v-for="c in CAMPOS" :key="c.key">
              <template v-if="l.q.total">
                <span
                  v-if="!l.q[c.key]"
                  class="qd-ok"
                  :title="`${c.label}: todos os registos preenchidos`"
                >
                  <q-icon name="check" size="14px" />
                </span>
                <span
                  v-else
                  class="qd-falta"
                  :class="nivelCompletude(pctCompleto(l.q[c.key], l.q.total)).chave"
                >
                  <q-icon
                    :name="nivelCompletude(pctCompleto(l.q[c.key], l.q.total)).icone"
                    size="13px"
                  />
                  {{ fmtP(pctCompleto(l.q[c.key], l.q.total)) }}
                  <small>{{ fmtNum(l.q[c.key]) }} em falta</small>
                </span>
              </template>
              <span v-else class="qd-traco">—</span>
            </td>
            <td>
              <span v-if="l.q.idadeImprovavel" class="qd-falta aceitavel">
                <q-icon name="error_outline" size="13px" />{{ fmtNum(l.q.idadeImprovavel) }}
              </span>
              <span v-else-if="l.q.total" class="qd-ok"><q-icon name="check" size="14px" /></span>
              <span v-else class="qd-traco">—</span>
            </td>
            <td v-if="!porProvincia" class="esq">
              <span v-if="l.alerta" class="qd-alerta" :class="l.alerta">
                <q-icon :name="ALERTAS[l.alerta].icone" size="13px" />{{ ALERTAS[l.alerta].label }}
              </span>
              <span v-else class="qd-regular">Regular</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="qd-legenda">
      <span
        ><span class="qd-falta boa"><q-icon name="check_circle" size="12px" /></span> ≥ 98%
        boa</span
      >
      <span
        ><span class="qd-falta aceitavel"><q-icon name="error_outline" size="12px" /></span> 90–98%
        aceitável</span
      >
      <span
        ><span class="qd-falta fraca"><q-icon name="cancel" size="12px" /></span> &lt; 90%
        fraca</span
      >
      <span v-if="!porProvincia">
        Notificação atípica: acima do dobro ou abaixo de metade da mediana dos
        {{ p.umAno ? 'meses' : 'anos' }}
      </span>
    </footer>
    <dialogo-incompletos v-model="rastreio" />
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import DialogoIncompletos from 'components/DialogoIncompletos.vue'
import { exportFile, useQuasar } from 'quasar'
import { usePainel } from 'stores/painel'
import {
  IDADE_MAX_PLAUSIVEL,
  IDADE_MIN_PLAUSIVEL,
  MESES,
  conciliacaoSisc,
  fmtNum,
  nivelCompletude,
  pctCompleto,
  qualidade,
  regularidade,
} from 'src/lib/lepra.js'

const props = defineProps({
  // 'periodo' (meses ou anos da selecção) ou 'provincia'
  por: { type: String, default: 'periodo' },
})

const p = usePainel()
const $q = useQuasar()
const porProvincia = computed(() => props.por === 'provincia')

const CAMPOS = [
  { key: 'semClassificacao', label: 'Classificação MB/PB' },
  { key: 'semIdade', label: 'Idade' },
  { key: 'semSexo', label: 'Sexo' },
  { key: 'semDeformidade', label: 'Grau de deformidade' },
]
const ALERTAS = {
  zero: { label: 'Sem notificações', icone: 'block' },
  alto: { label: 'Acima do habitual', icone: 'north_east' },
  baixo: { label: 'Abaixo do habitual', icone: 'south_east' },
}

const fmtP = (v) => `${Number(v).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%`

const titulo = computed(() =>
  porProvincia.value
    ? 'Qualidade dos dados por província'
    : `Qualidade dos dados ${p.umAno ? 'por mês' : 'por ano'}`,
)
const subtitulo = computed(() =>
  porProvincia.value
    ? `${p.periodo} · ordenado da pior para a melhor completude`
    : `${p.ambito} · ${p.periodo} · completude, plausibilidade e regularidade da notificação`,
)

const linhas = computed(() => {
  if (porProvincia.value) {
    const sel = p.rows.filter((r) => p.anosOrd.includes(r.y))
    const provs = [...new Set(sel.map((r) => r.p))]
    return provs
      .map((prov) => ({ chave: prov, label: prov, q: qualidade(sel.filter((r) => r.p === prov)) }))
      .sort((a, b) => a.q.pctCompletos - b.q.pctCompletos || b.q.total - a.q.total)
  }
  const alertas = regularidade(p.serie)
  const campo = p.umAno ? 'm' : 'y'
  return p.serie.map((g) => ({
    chave: g.chave,
    label: p.umAno ? MESES[g.chave - 1] : g.chave,
    q: qualidade(p.sel.filter((r) => r[campo] === g.chave)),
    alerta: alertas.get(g.chave) || null,
  }))
})

const geral = computed(() => {
  const rows = porProvincia.value ? p.rows.filter((r) => p.anosOrd.includes(r.y)) : p.sel
  const q = qualidade(rows)
  return { q, nivel: nivelCompletude(q.pctCompletos) }
})

// conciliação com a soma dos indicadores desagregados do SISC, ano a ano (nunca somados)
const conciliacao = computed(() =>
  p.anosOrd.map((a) => ({ ano: a, ...conciliacaoSisc(p.sel.filter((r) => r.y === a)) })),
)
// casos de 5 anos repetidos nos indicadores "6 e 15 anos" (último ano: os anos não se somam)
const idade5Ultimo = computed(() => conciliacao.value.at(-1) || { ano: '', idade5: 0 })

const rastreio = ref(false)
// registos com algum campo em falta ou idade improvável (o que o rastreio lista)
const porRastrear = computed(() => {
  const rows = porProvincia.value ? p.rows.filter((r) => p.anosOrd.includes(r.y)) : p.sel
  return rows.reduce(
    (s, r) =>
      s +
      (!r.c ||
      !r.s ||
      r.d == null ||
      r.a == null ||
      r.a < IDADE_MIN_PLAUSIVEL ||
      r.a >= IDADE_MAX_PLAUSIVEL
        ? r.n
        : 0),
    0,
  )
})

const maxCasos = computed(() => Math.max(1, ...linhas.value.map((l) => l.q.total)))

const resumo = computed(() => {
  const q = geral.value.q
  const incompletos = q.total - q.completos
  const unidade = porProvincia.value ? 'províncias' : p.umAno ? 'meses' : 'anos'
  const comFalta = linhas.value.filter((l) => l.q.total && l.q.completos < l.q.total).length
  const base = [
    {
      label: 'registos com algum campo em falta',
      valor: fmtNum(incompletos),
      icone: incompletos ? 'rule' : 'task_alt',
      classe: incompletos ? 'aceitavel' : 'boa',
      ajuda: 'Casos novos sem classificação, idade, sexo ou grau de deformidade.',
    },
    {
      label: `${unidade} com registos incompletos`,
      valor: `${comFalta} de ${linhas.value.filter((l) => l.q.total).length}`,
      icone: 'event_busy',
      classe: comFalta ? 'aceitavel' : 'boa',
      ajuda: `Número de ${unidade} com pelo menos um caso novo com campos em falta.`,
    },
    {
      label: 'idades improváveis',
      valor: fmtNum(q.idadeImprovavel),
      icone: 'cake',
      classe: q.idadeImprovavel ? 'aceitavel' : 'boa',
      ajuda: `Casos com idade inferior a ${IDADE_MIN_PLAUSIVEL} anos ou igual/superior a ${IDADE_MAX_PLAUSIVEL}: verificar a data de nascimento.`,
    },
  ]
  if (!porProvincia.value) {
    const atipicos = linhas.value.filter((l) => l.alerta).length
    base.push({
      label: `${unidade} com notificação atípica`,
      valor: String(atipicos),
      icone: 'insights',
      classe: atipicos ? 'aceitavel' : 'boa',
      ajuda:
        'Períodos sem notificações ou com valores acima do dobro / abaixo de metade da mediana: ' +
        'podem indicar atrasos ou lotes de registo.',
    })
  }
  return base
})

function exportar() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = [
    porProvincia.value ? 'Província' : p.umAno ? 'Mês' : 'Ano',
    'Casos novos',
    'Registos completos (%)',
    ...CAMPOS.map((c) => `${c.label} em falta`),
    'Idade improvável',
    ...(porProvincia.value ? [] : ['Notificação']),
  ]
  const corpo = linhas.value.map((l) =>
    [
      l.label,
      l.q.total,
      l.q.pctCompletos.toLocaleString('pt-PT'),
      ...CAMPOS.map((c) => l.q[c.key]),
      l.q.idadeImprovavel,
      ...(porProvincia.value ? [] : [l.alerta ? ALERTAS[l.alerta].label : 'Regular']),
    ]
      .map(esc)
      .join(';'),
  )
  const ok = exportFile(
    `qualidade_${props.por}_${p.periodo}.csv`,
    '\ufeff' + [cab.map(esc).join(';'), ...corpo].join('\r\n'),
    'text/csv',
  )
  if (ok !== true) $q.notify({ type: 'negative', message: 'O navegador bloqueou a transferência.' })
}
</script>

<style scoped lang="scss">
$boa: #166534;
$boa-bg: #dcfce7;
$ace: #9a3412;
$ace-bg: #ffedd5;
$fra: #991b1b;
$fra-bg: #fee2e2;

.qd {
  padding: 0;
  overflow: hidden;
}
.qd-conc {
  margin: 4px 20px 16px;
  border: 1px solid #fed7aa;
  background: linear-gradient(180deg, #fff7ed 0%, #fffbf5 100%);
  border-radius: 14px;
  padding: 14px 16px;
}
.qd-conc-cab {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.qd-conc-icone {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  flex: none;
  display: grid;
  place-items: center;
  background: #ffedd5;
  color: $ace;
}
.qd-conc-titulo {
  font-weight: 600;
  font-size: 14px;
  color: #0f172a;
}
.qd-conc-texto {
  font-size: 12.5px;
  line-height: 1.55;
  color: #475569;
  margin-top: 2px;
}
.qd-conc-linhas {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 12px 0 10px 44px;
}
.qd-conc-linha {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 8px;
}
.qd-conc-ano {
  display: grid;
  place-items: center;
  min-width: 52px;
  font-weight: 700;
  font-size: 13px;
  color: #334155;
  background: #fff;
  border: 1px solid #f1e4d4;
  border-radius: 10px;
}
.qd-conc-num {
  flex: 1 1 150px;
  background: #fff;
  border: 1px solid #f1e4d4;
  border-radius: 10px;
  padding: 7px 12px;
  display: flex;
  flex-direction: column;
  span {
    font-size: 11.5px;
    color: #64748b;
  }
  b {
    font-size: 17px;
    color: #0f172a;
    font-variant-numeric: tabular-nums;
  }
  &.alerta {
    background: $ace-bg;
    border-color: #fdba74;
    b,
    span {
      color: $ace;
    }
  }
}
.qd-conc-accao {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-left: 44px;
  font-size: 12.5px;
  line-height: 1.5;
  color: #475569;
  .q-icon {
    margin-top: 3px;
    color: $ace;
  }
  code {
    font-size: 11.5px;
    background: #fff;
    border: 1px solid #f1e4d4;
    border-radius: 5px;
    padding: 0 5px;
    color: #0f172a;
  }
}
@media (max-width: 600px) {
  .qd-conc-linhas,
  .qd-conc-accao {
    margin-left: 0;
  }
}
.qd-rastrear {
  background: #fff1e6;
  color: #9a3412;
  border-radius: 9px;
  font-weight: 600;
}
.qd-cab {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
  padding: 18px 20px 14px;
}
.qd-titulo {
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
}
.qd-sub {
  font-size: 12.5px;
  color: #64748b;
  margin-top: 2px;
}
.qd-indice {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px 6px 10px;
  border-radius: 12px;
  &.boa {
    color: $boa;
    background: $boa-bg;
  }
  &.aceitavel {
    color: $ace;
    background: $ace-bg;
  }
  &.fraca {
    color: $fra;
    background: $fra-bg;
  }
}
.qd-indice-valor {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.qd-indice-label {
  font-size: 11px;
  font-weight: 500;
}

.qd-resumo {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
  padding: 0 20px 16px;
}
.qd-stat {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #eef2f6;
  border-radius: 12px;
  background: #fbfcfe;
  cursor: help;
}
.qd-stat-icone {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex: none;
  &.boa {
    color: $boa;
    background: $boa-bg;
  }
  &.aceitavel {
    color: $ace;
    background: $ace-bg;
  }
}
.qd-stat-valor {
  font-size: 17px;
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.qd-stat-label {
  font-size: 11.5px;
  color: #64748b;
}

.qd-scroll {
  overflow-x: auto;
}
.qd-tabela {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  th {
    background: #f8fafc;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #64748b;
    padding: 10px 12px;
    text-align: center;
    border-top: 1px solid #eef2f6;
    border-bottom: 1px solid #e2e8f0;
    white-space: nowrap;
  }
  td {
    padding: 7px 12px;
    font-size: 13px;
    color: #1e293b;
    text-align: center;
    border-bottom: 1px solid #f1f5f9;
    white-space: nowrap;
    height: 44px;
  }
  .esq {
    text-align: left;
  }
  th:first-child,
  td:first-child {
    padding-left: 20px;
  }
  th:last-child,
  td:last-child {
    padding-right: 20px;
  }
  tbody tr:hover td {
    background: #f8fafc;
  }
}
.qd-nome {
  font-weight: 600;
}
.qd-vazia td {
  color: #94a3b8;
}
.qd-casos {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  .qd-casos-n {
    min-width: 40px;
    text-align: right;
  }
}
.qd-casos-barra {
  width: 60px;
  height: 5px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
  span {
    display: block;
    height: 100%;
    background: #94a3b8;
    border-radius: 999px;
  }
}
.qd-col-geral {
  min-width: 170px;
}
.qd-geral {
  display: flex;
  align-items: center;
  gap: 10px;
  b {
    min-width: 46px;
    text-align: right;
  }
}
.qd-barra {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
  span {
    display: block;
    height: 100%;
    border-radius: 999px;
  }
  &.boa span {
    background: #22a05a;
  }
  &.aceitavel span {
    background: #f59e0b;
  }
  &.fraca span {
    background: #dc2626;
  }
}
.qd-ok {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  color: $boa;
  background: $boa-bg;
}
.qd-falta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  small {
    font-weight: 400;
    margin-left: 4px;
    opacity: 0.85;
  }
  &.boa {
    color: $boa;
    background: $boa-bg;
  }
  &.aceitavel {
    color: $ace;
    background: $ace-bg;
  }
  &.fraca {
    color: $fra;
    background: $fra-bg;
  }
}
.qd-traco {
  color: #cbd5e1;
}
.qd-alerta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: $ace;
  background: $ace-bg;
  &.zero {
    color: $fra;
    background: $fra-bg;
  }
}
.qd-regular {
  font-size: 12px;
  color: #94a3b8;
}
.qd-legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  padding: 12px 20px 14px;
  font-size: 11.5px;
  color: #64748b;
  .qd-falta {
    padding: 2px 5px;
    margin-right: 4px;
  }
}
</style>
