<template>
  <q-dialog v-model="aberto">
    <q-card class="dialogo">
      <q-card-section class="row items-start no-wrap q-pb-none">
        <div class="dialogo-icone"><q-icon name="description" size="24px" /></div>
        <div class="col">
          <div class="text-h6 text-weight-bold">Relatório descritivo em Word</div>
          <div class="text-body2 text-grey-7">Para o(a) Director(a) Nacional de Saúde Pública</div>
        </div>
        <q-btn v-close-popup flat round dense icon="close" />
      </q-card-section>

      <q-card-section>
        <div class="resumo-rel">
          <div><span>Âmbito</span>{{ p.ambito }}</div>
          <div><span>Período</span>{{ p.periodo }}</div>
          <div><span>Casos novos</span>{{ fmtNum(p.res.total) }}</div>
        </div>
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
        <q-toggle v-model="incluirGraficos" label="Incluir gráficos" class="q-mt-sm" />
        <div class="text-caption text-grey-7 q-mt-xs">
          <b v-if="p.comparativo"
            >Análise comparativa de {{ p.anosOrd.length }} anos: cada indicador é apresentado por
            ano, com a variação entre {{ p.primeiroAno }} e {{ p.ultimoAno }}.
          </b>
          Documento A4 em Times New Roman 12, espaçamento 1,5 e texto justificado: capa, ficha
          técnica, sumário executivo, introdução, metodologia, resultados (MB, PB e GD2 por idade e
          sexo), províncias, qualidade dos dados, conclusões, recomendações e espaço para
          assinaturas.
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
import {
  opcaoCategorias,
  opcaoComparacaoCategorias,
  opcaoProvinciasAnos,
  opcaoProvincias,
  opcaoTendencia,
  renderizarPNG,
} from 'src/lib/graficos.js'

const aberto = defineModel({ type: Boolean, default: false })
const p = usePainel()
const $q = useQuasar()

const elaboradoPor = ref(
  localStorage.getItem('sisc.elaboradoPor') || useAuth().utilizador?.nome || '',
)
const incluirGraficos = ref(true)
const gerando = ref(false)

async function gerar() {
  gerando.value = true
  localStorage.setItem('sisc.elaboradoPor', elaboradoPor.value)
  try {
    const graficos = []
    if (incluirGraficos.value) {
      const quando = p.umAno ? 'mensal' : 'anual'
      graficos.push({
        titulo: `Evolução ${quando} de casos novos MB, PB e com GD2 — ${p.ambito}, ${p.periodo}`,
        dataUrl: renderizarPNG(opcaoTendencia(p.serie, { mensal: p.umAno })),
      })
      graficos.push({
        titulo: `Casos novos MB, PB e GD2 por faixa etária e por sexo — ${p.ambito}, ${p.periodo}`,
        dataUrl: renderizarPNG(
          p.comparativo
            ? opcaoComparacaoCategorias(p.porAnoMap, p.anosOrd, 'todos')
            : opcaoCategorias(p.res),
        ),
      })
      if (p.provincia === 'ALL' && p.comparativo) {
        graficos.push({
          titulo: `Casos novos por província e ano — ${p.periodo}`,
          dataUrl: renderizarPNG(
            opcaoProvinciasAnos(
              p.provAno((r) => r.total),
              p.anosOrd,
            ),
            1000,
            678,
          ),
        })
      } else if (p.provincia === 'ALL') {
        graficos.push({
          titulo: `Casos novos MB e PB por província — ${p.periodo}`,
          dataUrl: renderizarPNG(opcaoProvincias(p.porProvincia), 1000, 520),
        })
      }
    }
    const resp = await api.post(
      '/relatorio',
      {
        anos: p.anosOrd,
        provincia: p.provincia,
        fonte: p.fonte,
        graficos,
        elaboradoPor: elaboradoPor.value,
      },
      { responseType: 'blob' },
    )
    const nome =
      /filename="([^"]+)"/.exec(resp.headers['content-disposition'] || '')?.[1] ||
      'Relatorio_Lepra.docx'
    const url = URL.createObjectURL(resp.data)
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.click()
    URL.revokeObjectURL(url)
    aberto.value = false
    $q.notify({ type: 'positive', icon: 'task_alt', message: `Relatório gerado: ${nome}` })
  } catch (e) {
    let m = e?.response?.data?.erro || e?.message
    if (e?.response?.data instanceof Blob) {
      try {
        m = JSON.parse(await e.response.data.text()).erro || m
      } catch {
        /* resposta não-JSON */
      }
    }
    $q.notify({ type: 'negative', message: `Falha ao gerar o relatório: ${m}` })
  } finally {
    gerando.value = false
  }
}
</script>

<style scoped lang="scss">
.dialogo {
  width: 480px;
  max-width: 92vw;
  border-radius: 16px;
}
.dialogo-icone {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: #e8f1fc;
  color: #1b64be;
  margin-right: 14px;
  flex: none;
}
.resumo-rel {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  div {
    background: #f8fafc;
    border: 1px solid #eef2f6;
    border-radius: 10px;
    padding: 8px 12px;
    font-weight: 600;
    font-size: 14px;
    color: #0f172a;
  }
  span {
    display: block;
    font-size: 11px;
    font-weight: 500;
    color: #64748b;
  }
}
</style>
