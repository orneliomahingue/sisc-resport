import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from 'boot/axios'

// Sessão do utilizador (conta do SISC). A palavra-passe nunca fica no navegador nem no servidor.
export const useAuth = defineStore('auth', () => {
  const utilizador = ref(null)
  const verificado = ref(false)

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
      utilizador.value = data.utilizador
    } catch {
      utilizador.value = null
    } finally {
      verificado.value = true
    }
    return utilizador.value
  }

  async function entrar(username, password) {
    const { data } = await api.post('/auth/login', { username, password })
    utilizador.value = data.utilizador
    verificado.value = true
    return data.utilizador
  }

  async function sair() {
    try {
      await api.post('/auth/logout')
    } finally {
      utilizador.value = null
      // recarrega para limpar todo o estado do painel
      window.location.replace(`${window.location.pathname}#/login`)
      window.location.reload()
    }
  }

  return { utilizador, verificado, nacional, provincias, iniciais, verificar, entrar, sair }
})
