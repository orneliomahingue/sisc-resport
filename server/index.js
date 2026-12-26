// Servidor de produção: API em /api + frontend compilado (quasar build → dist/spa).
// Em desenvolvimento não é preciso: o `quasar dev` monta a mesma API (ver quasar.config.js).
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { api } from './app.js'

const PORT = Number(process.env.PORT || 3001)
const HOST = process.env.HOST || '127.0.0.1'

const app = express()
// Atrás de um proxy (nginx/IIS com HTTPS) na mesma máquina: confiar no X-Forwarded-* dele,
// para o IP real (limite de tentativas) e o cookie Secure. TRUST_PROXY permite outro valor.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback')
app.disable('x-powered-by')
app.use('/api', api)

const spa = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'spa')
if (fs.existsSync(spa)) {
  app.use(express.static(spa))
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(spa, 'index.html')))
}

app.listen(PORT, HOST, () => {
  console.log(`Relatório SISC em http://${HOST}:${PORT}`)
})
