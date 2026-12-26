import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from 'boot/axios'
import { registarActividade, tempoRestante } from 'src/lib/inactividade.js'

// Sessão do utilizador (conta do SISC). A palavra-passe nunca fica no navegador nem no servidor.
export const useAuth = defineStore('auth', () => {
  const utilizador = ref(null)
  const verificado = ref(false)
  const inactivo = ref(false) // a sessão terminou por inactividade

  const nacional = computed(() => !!utilizador.value?.nacional)
  const provincias = computed(() => utilizador.value?.provincias || [])
  const iniciais = computed(() =>
    String(utilizador.value?.nome || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0].toUpperCase())
      .join(''),
  )

  async function verificar() {
    try {
      const { data } = await api.get('/auth/sessao')
      // página reaberta depois do limite de inactividade: a sessão já não vale
      if (tempoRestante() <= 0) {
        inactivo.value = true
        utilizador.value = null
        await api.post('/auth/logout')
      } else utilizador.value = data.utilizador
    } catch {
      utilizador.value = null
    } finally {
      verificado.value = true
    }
    return utilizador.value
  }

  async function entrar(username, password) {
    const { data } = await api.post('/auth/login', { username, password })
    registarActividade()
    inactivo.value = false
    utilizador.value = data.utilizador
    verificado.value = true
    return data.utilizador
  }

  async function sair({ porInactividade = false } = {}) {
    try {
      await api.post('/auth/logout', null, { timeout: 10000 })
    } catch {
      /* sem ligação: sai do painel na mesma */
    } finally {
      utilizador.value = null
      // recarrega para limpar todo o estado do painel
      window.location.replace(
        `${window.location.pathname}#/login${porInactividade ? '?inactivo=1' : ''}`,
      )
      window.location.reload()
    }
  }

  return {
    utilizador,
    verificado,
    inactivo,
    nacional,
    provincias,
    iniciais,
    verificar,
    entrar,
    sair,
  }
})
