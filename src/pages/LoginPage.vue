<template>
  <div class="login">
    <main class="lg-centro">
      <!-- Identificação institucional -->
      <header class="lg-inst">
        <img :src="emblema" alt="Emblema da República de Moçambique" class="lg-emblema" />
        <div class="lg-rep">República de Moçambique</div>
        <div class="lg-min">Ministério da Saúde · Direcção Nacional de Saúde Pública</div>
      </header>

      <form class="lg-form" novalidate @submit.prevent="submeter">
        <h1>Painel da Lepra</h1>
        <p class="lg-form-sub">Entre com o seu utilizador e palavra-passe do SISC.</p>

        <transition name="lg-aviso" mode="out-in">
          <div
            v-if="aviso"
            :key="aviso.titulo + (aviso.restantes ?? '')"
            class="lg-aviso"
            :class="aviso.tipo"
            :role="aviso.tipo === 'info' ? 'status' : 'alert'"
            aria-live="assertive"
          >
            <span class="lg-aviso-icone"><q-icon :name="aviso.icone" size="18px" /></span>
            <div class="col">
              <div class="lg-aviso-titulo">{{ aviso.titulo }}</div>
              <div class="lg-aviso-texto">{{ aviso.texto }}</div>
              <div v-if="aviso.restantes != null" class="lg-aviso-tentativas">
                <span
                  v-for="n in 5"
                  :key="n"
                  class="ponto"
                  :class="{ usado: n > aviso.restantes }"
                />
                <span>
                  {{
                    aviso.restantes === 1
                      ? 'Resta 1 tentativa antes do bloqueio de 5 min'
                      : `Restam ${aviso.restantes} tentativas`
                  }}
                </span>
              </div>
            </div>
            <button
              v-if="aviso.tipo !== 'info'"
              type="button"
              class="lg-aviso-fechar"
              aria-label="Fechar aviso"
              @click="erro = null"
            >
              <q-icon name="close" size="16px" />
            </button>
          </div>
        </transition>

        <!-- utilizador lembrado -->
        <div v-if="lembrado && !trocar" class="lg-lembrado">
          <span class="lg-avatar">{{ iniciais }}</span>
          <div class="col" style="min-width: 0">
            <div class="lg-lembrado-t">Continuar como</div>
            <div class="lg-lembrado-u ellipsis">{{ username }}</div>
          </div>
          <button type="button" class="lg-link" @click="trocarUtilizador">Trocar</button>
        </div>

        <template v-else>
          <label class="lg-label" for="lg-user">Nome de utilizador</label>
          <q-input
            ref="campoUser"
            v-model="username"
            for="lg-user"
            outlined
            dense
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            class="lg-campo"
            :disable="aEntrar"
            :error="tentou && !username.trim()"
            error-message="Indique o nome de utilizador"
            hide-bottom-space
          />
        </template>

        <div class="lg-label-linha">
          <label class="lg-label" for="lg-pass">Palavra-passe</label>
          <span v-if="capsLock" class="lg-caps">Caps Lock activo</span>
        </div>
        <q-input
          v-model="password"
          for="lg-pass"
          outlined
          dense
          :type="verPass ? 'text' : 'password'"
          autocomplete="current-password"
          class="lg-campo"
          :disable="aEntrar"
          :error="(tentou && !password) || erroCredenciais"
          :error-message="erroCredenciais ? '' : 'Indique a palavra-passe'"
          hide-bottom-space
          @keyup="capsLock = $event.getModifierState?.('CapsLock')"
        >
          <template #append>
            <q-btn
              flat
              round
              dense
              size="sm"
              :icon="verPass ? 'visibility_off' : 'visibility'"
              :aria-label="verPass ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'"
              @click="verPass = !verPass"
            />
          </template>
        </q-input>

        <q-checkbox
          v-model="lembrar"
          dense
          size="sm"
          label="Lembrar o meu utilizador"
          class="lg-lembrar"
        />

        <q-btn type="submit" unelevated no-caps class="lg-entrar" label="Entrar" :loading="aEntrar">
          <template #loading>
            <q-spinner size="18px" class="q-mr-sm" />A verificar no SISC…
          </template>
        </q-btn>

        <details class="lg-ajuda">
          <summary>Problemas para entrar?</summary>
          <ul>
            <li>Use o mesmo utilizador e palavra-passe com que entra no SISC.</li>
            <li>Se esqueceu a palavra-passe, recupere-a no próprio SISC.</li>
            <li>Se a conta não tem acesso ao programa de lepra, contacte o gestor de dados.</li>
            <li>Depois de 5 tentativas falhadas, aguarde até 5 minutos.</li>
          </ul>
        </details>
      </form>

      <p class="lg-seguranca">
        <q-icon name="lock" size="14px" />
        A palavra-passe é verificada no SISC e não é guardada nesta aplicação.
      </p>
    </main>

    <footer class="lg-rodape">© Ministério da Saúde · Dados do SISC (DHIS2)</footer>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from 'stores/auth'
import { LIMITE_INACTIVIDADE } from 'src/lib/inactividade.js'

const emblema = new URL('../assets/emblema.png', import.meta.url).href
const auth = useAuth()
const route = useRoute()
const router = useRouter()

const guardado = localStorage.getItem('sisc.ultimoUtilizador') || ''
const username = ref(guardado)
const lembrado = ref(!!guardado)
const trocar = ref(false)
const lembrar = ref(localStorage.getItem('sisc.lembrar') !== '0')
const password = ref('')
const verPass = ref(false)
const capsLock = ref(false)
const aEntrar = ref(false)
const tentou = ref(false)
const erro = ref(null) // { status, mensagem, restantes, minutos }
const erroCredenciais = computed(() => erro.value?.status === 401 && !password.value)

// mensagem clara para cada situação
const aviso = computed(() => {
  const e = erro.value
  if (!e) {
    if (inactivo.value)
      return {
        tipo: 'info',
        icone: 'schedule',
        titulo: 'Sessão terminada por inactividade',
        texto: `Esteve ${LIMITE_INACTIVIDADE / 60000} minutos sem usar o painel. Entre de novo para continuar.`,
      }
    return expirou.value
      ? {
          tipo: 'info',
          icone: 'schedule',
          titulo: 'A sua sessão terminou',
          texto: 'Por segurança, entre de novo para continuar onde estava.',
        }
      : null
  }
  if (e.status === 401)
    return {
      tipo: 'erro',
      icone: 'person_off',
      titulo: 'Utilizador ou palavra-passe incorrectos',
      texto: 'Confirme os dados e escreva de novo a palavra-passe.',
      restantes: e.restantes,
    }
  if (e.status === 429)
    return {
      tipo: 'alerta',
      icone: 'lock_clock',
      titulo: 'Entrada bloqueada temporariamente',
      texto: `Houve demasiadas tentativas falhadas. Aguarde ${e.minutos || 5} min e tente de novo.`,
    }
  if (e.status === 403)
    return {
      tipo: 'alerta',
      icone: 'block',
      titulo: 'Sem acesso ao Painel da Lepra',
      texto: e.mensagem,
    }
  if (e.status === 400)
    return { tipo: 'erro', icone: 'edit_note', titulo: 'Dados em falta', texto: e.mensagem }
  return {
    tipo: 'alerta',
    icone: 'cloud_off',
    titulo: 'Não foi possível contactar o SISC',
    texto:
      e.mensagem ||
      'Verifique a ligação à internet ou tente daqui a alguns minutos. Se persistir, contacte o gestor de dados.',
  }
})
const expirou = ref(route.query.expirou === '1')
const inactivo = ref(route.query.inactivo === '1')
const campoUser = ref(null)

const iniciais = computed(() =>
  username.value
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase(),
)

const focarPass = () => document.getElementById('lg-pass')?.focus()

onMounted(() => {
  if (!username.value) campoUser.value?.focus()
  else focarPass()
})

async function trocarUtilizador() {
  trocar.value = true
  username.value = ''
  await nextTick()
  campoUser.value?.focus()
}

async function submeter() {
  tentou.value = true
  erro.value = null
  if (!username.value.trim() || !password.value) return
  aEntrar.value = true
  try {
    await auth.entrar(username.value.trim(), password.value)
    localStorage.setItem('sisc.lembrar', lembrar.value ? '1' : '0')
    if (lembrar.value) localStorage.setItem('sisc.ultimoUtilizador', username.value.trim())
    else localStorage.removeItem('sisc.ultimoUtilizador')
    password.value = ''
    const volta = typeof route.query.volta === 'string' ? route.query.volta : '/'
    await router.replace(volta.startsWith('/') && !volta.startsWith('/login') ? volta : '/')
  } catch (e) {
    const r = e.response
    erro.value = {
      status: r?.status || 0,
      mensagem: r?.status && r.status < 500 ? r.data?.erro : null,
      restantes: r?.data?.restantes,
      minutos: r?.data?.minutos,
    }
    if (e.code === 'ECONNABORTED')
      erro.value.mensagem = 'O SISC demorou a responder. Tente novamente.'
    expirou.value = false
    inactivo.value = false
    password.value = ''
    tentou.value = false // a mensagem de erro já explica; não marcar o campo vazio
    setTimeout(focarPass, 50)
  } finally {
    aEntrar.value = false
  }
}
</script>

<style scoped lang="scss">
$azul: #1b64be;
$texto: #0f172a;
$suave: #64748b;
$borda: #e2e8f0;

.login {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f4f6f9;
}
.lg-centro {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px 24px;
}

/* identificação institucional */
.lg-inst {
  text-align: center;
  margin-bottom: 24px;
}
.lg-emblema {
  width: 64px;
  height: 69px;
  object-fit: contain;
  display: block;
  margin: 0 auto 12px;
}
.lg-rep {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: $texto;
}
.lg-min {
  font-size: 12.5px;
  color: $suave;
  margin-top: 3px;
}

/* cartão */
.lg-form {
  width: 100%;
  max-width: 400px;
  background: #fff;
  border: 1px solid $borda;
  border-radius: 12px;
  padding: 32px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  h1 {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.25;
    margin: 0;
    color: $texto;
    text-align: center;
  }
}
.lg-form-sub {
  margin: 6px 0 24px;
  font-size: 14px;
  color: $suave;
  text-align: center;
}
.lg-label-linha {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.lg-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  margin: 16px 0 6px;
}
.lg-campo {
  :deep(.q-field__control) {
    border-radius: 8px;
    height: 44px;
  }
  :deep(.q-field__control:before) {
    border-color: #cbd5e1;
  }
  :deep(input:-webkit-autofill),
  :deep(input:-webkit-autofill:hover),
  :deep(input:-webkit-autofill:focus) {
    -webkit-box-shadow: 0 0 0 60px #fff inset;
    -webkit-text-fill-color: $texto;
  }
}
.lg-caps {
  font-size: 12px;
  font-weight: 600;
  color: #b45309;
}
.lg-lembrado {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid $borda;
  background: #f8fafc;
}
.lg-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  color: #fff;
  background: $azul;
}
.lg-lembrado-t {
  font-size: 12px;
  color: $suave;
}
.lg-lembrado-u {
  font-weight: 600;
  color: $texto;
  font-size: 14px;
}
.lg-link {
  all: unset;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: $azul;
  padding: 4px 6px;
  border-radius: 6px;
  &:hover {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: 2px solid $azul;
  }
}
.lg-lembrar {
  margin-top: 14px;
  font-size: 13px;
  color: #475569;
}
.lg-entrar {
  width: 100%;
  margin-top: 20px;
  height: 44px;
  border-radius: 8px;
  background: $azul;
  color: #fff;
  font-weight: 600;
  font-size: 15px;
  &:hover {
    background: #1757ac;
  }
}
.lg-aviso {
  --c: #dc2626;
  --fundo: #fef2f2;
  --borda: #fecaca;
  --titulo: #7f1d1d;
  --texto: #991b1b;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  position: relative;
  background: var(--fundo);
  border: 1px solid var(--borda);
  border-left: 4px solid var(--c);
  border-radius: 10px;
  padding: 12px 10px 12px 12px;
  margin-bottom: 10px;
  &.alerta {
    --c: #d97706;
    --fundo: #fffbeb;
    --borda: #fde68a;
    --titulo: #78350f;
    --texto: #92400e;
  }
  &.info {
    --c: #2563eb;
    --fundo: #eff6ff;
    --borda: #bfdbfe;
    --titulo: #1e3a8a;
    --texto: #1e40af;
  }
}
.lg-aviso-icone {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  color: var(--c);
  background: #fff;
  box-shadow: 0 0 0 1px var(--borda);
}
.lg-aviso-titulo {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--titulo);
}
.lg-aviso-texto {
  font-size: 13px;
  line-height: 1.45;
  color: var(--texto);
  margin-top: 2px;
}
.lg-aviso-tentativas {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--titulo);
  .ponto {
    width: 14px;
    height: 4px;
    border-radius: 2px;
    background: var(--c);
    &.usado {
      background: var(--borda);
    }
    &:nth-of-type(5) {
      margin-right: 6px;
    }
  }
}
.lg-aviso-fechar {
  all: unset;
  cursor: pointer;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  flex: none;
  display: grid;
  place-items: center;
  color: var(--texto);
  opacity: 0.7;
  &:hover {
    opacity: 1;
    background: rgba(0, 0, 0, 0.05);
  }
  &:focus-visible {
    outline: 2px solid var(--c);
  }
}
.lg-aviso-enter-active {
  animation: lg-tremer 0.4s ease;
}
.lg-aviso-leave-active {
  transition: opacity 0.12s;
}
.lg-aviso-leave-to {
  opacity: 0;
}
@keyframes lg-tremer {
  0% {
    opacity: 0;
    transform: translateY(-4px);
  }
  40% {
    opacity: 1;
    transform: translateX(-4px);
  }
  70% {
    transform: translateX(3px);
  }
  100% {
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lg-aviso-enter-active {
    animation: none;
  }
}
.lg-ajuda {
  margin-top: 20px;
  text-align: center;
  font-size: 13px;
  color: #475569;
  summary {
    cursor: pointer;
    list-style: none;
    color: $azul;
    font-weight: 500;
    display: inline-block;
    &::-webkit-details-marker {
      display: none;
    }
    &:hover {
      text-decoration: underline;
    }
  }
  ul {
    text-align: left;
    margin: 12px 0 0;
    padding: 12px 12px 12px 30px;
    line-height: 1.6;
    background: #f8fafc;
    border-radius: 8px;
  }
}
.lg-seguranca {
  max-width: 400px;
  line-height: 1.5;
  .q-icon {
    vertical-align: -2px;
    margin-right: 4px;
  }
  margin: 18px 0 0;
  font-size: 12.5px;
  color: $suave;
  text-align: center;
}
.lg-rodape {
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
  padding: 16px;
}

@media (max-width: 480px) {
  .lg-form {
    padding: 24px 20px;
  }
}
</style>
