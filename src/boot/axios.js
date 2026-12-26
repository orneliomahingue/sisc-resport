import { defineBoot } from '#q-app/wrappers'
import axios from 'axios'

// Be careful when using SSR for cross-request state pollution
// due to creating a Singleton instance here;
// If any client changes this (global) instance, it might be a
// good idea to move this instance creation inside of the
// "export default () => {}" function below (which runs individually
// for each client)
const api = axios.create({ baseURL: '/api', timeout: 180000 })

// Sessão expirada: volta ao ecrã de entrada (excepto nos próprios pedidos de autenticação)
api.interceptors.response.use(
  (r) => r,
  (e) => {
    const url = e.config?.url || ''
    if (e.response?.status === 401 && !url.startsWith('/auth/')) {
      const volta = encodeURIComponent(window.location.hash.replace(/^#/, '') || '/')
      // import dinâmico: o store de autenticação também usa este cliente
      import('stores/auth').then(({ useAuth }) => {
        useAuth().utilizador = null
        if (!window.location.hash.startsWith('#/login')) {
          window.location.hash = `#/login?volta=${volta}&expirou=1`
        }
      })
    }
    return Promise.reject(e)
  },
)

export default defineBoot(({ app }) => {
  // for use inside Vue files (Options API) through this.$axios and this.$api

  app.config.globalProperties.$axios = axios
  // ^ ^ ^ this will allow you to use this.$axios (for Vue Options API form)
  //       so you won't necessarily have to import axios in each vue file

  app.config.globalProperties.$api = api
  // ^ ^ ^ this will allow you to use this.$api (for Vue Options API form)
  //       so you can easily perform requests against your app's API
})

export { api }
