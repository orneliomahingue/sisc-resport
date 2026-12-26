<template>
  <q-dialog v-model="avisar" persistent transition-show="fade" transition-hide="fade">
    <div
      class="inact"
      role="alertdialog"
      aria-labelledby="inact-titulo"
      aria-describedby="inact-txt"
    >
      <div class="inact-icone"><q-icon name="schedule" size="22px" /></div>
      <h2 id="inact-titulo">Ainda está aí?</h2>
      <p id="inact-txt">Por segurança, a sessão vai terminar por falta de actividade.</p>
      <div class="inact-tempo" role="timer">{{ contagem }}</div>
      <div class="inact-botoes">
        <q-btn
          outline
          no-caps
          label="Terminar sessão"
          class="inact-sair"
          :disable="aSair"
          @click="terminar(false)"
        />
        <q-btn
          unelevated
          no-caps
          autofocus
          color="primary"
          label="Continuar"
          :disable="aSair"
          @click="continuar"
        />
      </div>
    </div>
  </q-dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAuth } from 'stores/auth'
import { TEMPO_AVISO, registarActividade, tempoRestante } from 'src/lib/inactividade.js'

const auth = useAuth()
const avisar = ref(false)
const aSair = ref(false)
const segundos = ref(0)
const contagem = computed(
  () => `${Math.floor(segundos.value / 60)}:${String(segundos.value % 60).padStart(2, '0')}`,
)

const EVENTOS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']
const OPCOES = { capture: true, passive: true }
let relogio = null
let ultimoRegisto = 0

async function terminar(porInactividade) {
  if (aSair.value) return
  aSair.value = true
  await auth.sair({ porInactividade })
}

// Compara horas em vez de contar segundos: funciona mesmo que o computador suspenda ou que o
// navegador abrande os temporizadores. Actividade noutro separador também fecha o aviso.
function verificar() {
  if (aSair.value) return
  const falta = tempoRestante()
  if (falta <= 0) {
    terminar(true)
    return
  }
  segundos.value = Math.ceil(falta / 1000)
  avisar.value = falta <= TEMPO_AVISO
}

function aoMexer() {
  if (Date.now() - ultimoRegisto < 1000) return
  verificar() // ao voltar depois do limite, termina em vez de renovar
  if (avisar.value || aSair.value) return // com o aviso aberto, só o botão "Continuar" renova
  ultimoRegisto = Date.now()
  registarActividade()
}

function continuar() {
  verificar()
  if (aSair.value) return
  registarActividade()
  verificar()
}

onMounted(() => {
  registarActividade()
  for (const e of EVENTOS) window.addEventListener(e, aoMexer, OPCOES)
  document.addEventListener('visibilitychange', verificar)
  relogio = setInterval(verificar, 1000)
})
onBeforeUnmount(() => {
  clearInterval(relogio)
  for (const e of EVENTOS) window.removeEventListener(e, aoMexer, OPCOES)
  document.removeEventListener('visibilitychange', verificar)
})
</script>

<style scoped lang="scss">
.inact {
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
.inact-icone {
  width: 48px;
  height: 48px;
  margin: 0 auto;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #b45309;
  background: #fef3c7;
  box-shadow: 0 0 0 6px #fffbeb;
}
.inact-tempo {
  margin-top: 16px;
  font-size: 32px;
  font-weight: 700;
  line-height: 1.2;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.inact-botoes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 20px;
  .q-btn {
    height: 42px;
    border-radius: 8px;
    font-weight: 600;
    font-size: 14px;
  }
}
.inact-sair {
  color: #334155;
  &:before {
    border-color: #cbd5e1;
  }
}
</style>
