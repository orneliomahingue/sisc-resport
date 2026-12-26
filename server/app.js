// Rotas da API do Relatório SISC (montadas em /api): ponte entre o dashboard (Quasar) e a API do SISC (DHIS2),
// mantendo as credenciais do credenciais.env apenas no servidor.
import express from 'express'
import { contagemPorAno, dados, infoSistema, limparCache, provincias } from './dhis2.js'
import { gerarRelatorio } from './relatorio.js'
import { monitoria } from './monitoria.js'
import { PROBLEMAS, registosIncompletos } from './incompletos.js'
import { gerarRelatorioIncompletos } from './relatorioIncompletos.js'
import { TIPOS_DUPLICADO, registosDuplicados } from './duplicados.js'
import { gerarRelatorioDuplicados } from './relatorioDuplicados.js'
import { gerarRelatorioMonitoria } from './relatorioMonitoria.js'
import { filtrar, intervaloAnos } from '../src/lib/lepra.js'
import {
  entrar,
  exigirSessao,
  lerSessao,
  provinciaPermitida,
  provinciasPermitidas,
  sair,
  sessaoActual,
} from './auth.js'

const PRIMEIRO_ANO = 2005

export const api = express.Router()
api.use(express.json({ limit: '25mb' }))

// ---------- autenticação com as contas do SISC ----------
api.use(lerSessao)
api.post('/auth/login', entrar)
api.post('/auth/logout', sair)
api.get('/auth/sessao', sessaoActual)
// tudo o que vem a seguir exige sessão iniciada
api.use(exigirSessao)

const anoActual = () => new Date().getFullYear()

function anosPedidos(valor) {
  const lista = (Array.isArray(valor) ? valor : String(valor || '').split(','))
    .map((a) => String(a).trim())
    .filter((a) => /^\d{4}$/.test(a) && Number(a) >= 2000 && Number(a) <= anoActual())
  return [...new Set(lista)].sort()
}

const provinciaPedida = (p) => (typeof p === 'string' && p.length < 80 ? p : 'ALL')

const FONTES_VALIDAS = new Set(['auto', 'trk', 'evt', 'ambos'])
const fonteValida = (f) => (FONTES_VALIDAS.has(f) ? f : 'auto')

const rota = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    console.error(e)
    res.status(e.status || 500).json({ erro: e.message })
  })

api.get(
  '/meta',
  rota(async (req, res) => {
    const anos = []
    for (let a = PRIMEIRO_ANO; a <= anoActual(); a++) anos.push(String(a))
    const [contagem, provs, info] = await Promise.all([
      contagemPorAno(anos),
      provincias(),
      infoSistema(),
    ])
    res.json({
      anos: anos
        .map((a) => ({ ano: a, trk: contagem[a]?.trk || 0, evt: contagem[a]?.evt || 0 }))
        .filter((a) => a.trk + a.evt > 0),
      provincias: provinciasPermitidas(req)
        ? provs.filter((x) => provinciasPermitidas(req).includes(x.nome))
        : provs,
      info,
    })
  }),
)

api.get(
  '/dados',
  rota(async (req, res) => {
    const anos = anosPedidos(req.query.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const r = await dados(anos, fonteValida(req.query.fonte))
    const permitidas = provinciasPermitidas(req)
    const rows = permitidas ? r.rows.filter((x) => permitidas.includes(x.p)) : r.rows
    res.json({ rows, fontesPorAno: r.fontesPorAno })
  }),
)

api.post(
  '/relatorio',
  rota(async (req, res) => {
    const { fonte, graficos = [], elaboradoPor } = req.body || {}
    const provincia = provinciaPermitida(req, provinciaPedida(req.body?.provincia))
    const anos = anosPedidos(req.body?.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const [r, info] = await Promise.all([dados(anos, fonteValida(fonte)), infoSistema()])
    const rows = filtrar(r.rows, { anos, provincia })
    const ambito = provincia === 'ALL' ? 'Nacional' : `Província de ${provincia}`
    const buf = await gerarRelatorio({
      rows,
      anos,
      ambito,
      fontesPorAno: r.fontesPorAno,
      info,
      graficos: Array.isArray(graficos) ? graficos.slice(0, 10) : [],
      elaboradoPor: typeof elaboradoPor === 'string' ? elaboradoPor.slice(0, 120) : '',
    })
    const nome = `Relatorio_Lepra_${provincia === 'ALL' ? 'Nacional' : provincia.replace(/\s+/g, '_')}_${intervaloAnos(anos).replace(/[–,\s]+/g, '-')}.docx`
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nome.normalize('NFD').replace(/[^\w.-]/g, '')}"`,
    )
    res.send(buf)
  }),
)

// ---------- Monitoria do registo (utilizadores / supervisores) ----------

// Casos novos com dados incompletos: NID, local e utilizador que introduziu (rastreio)
api.get(
  '/qualidade/incompletos',
  rota(async (req, res) => {
    const anos = anosPedidos(req.query.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    res.setHeader('Cache-Control', 'no-store')
    res.json(
      await registosIncompletos({
        anos,
        provincia: provinciaPermitida(req, provinciaPedida(req.query.prov)),
      }),
    )
  }),
)

// Registos duplicados de casos novos (mesmo paciente, mesmo NID na US ou mesmo nome)
api.get(
  '/qualidade/duplicados',
  rota(async (req, res) => {
    const anos = anosPedidos(req.query.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    res.setHeader('Cache-Control', 'no-store')
    res.json(
      await registosDuplicados({
        anos,
        provincia: provinciaPermitida(req, provinciaPedida(req.query.prov)),
      }),
    )
  }),
)

api.post(
  '/qualidade/duplicados/relatorio',
  rota(async (req, res) => {
    const { elaboradoPor, tipo, busca } = req.body || {}
    const provincia = provinciaPermitida(req, provinciaPedida(req.body?.provincia))
    const anos = anosPedidos(req.body?.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const d = await registosDuplicados({ anos, provincia })
    const ambito = provincia === 'ALL' ? 'Nacional' : `Província de ${provincia}`
    const buf = await gerarRelatorioDuplicados(d, {
      ambito,
      elaboradoPor: typeof elaboradoPor === 'string' ? elaboradoPor.slice(0, 120) : '',
      tipo: Object.hasOwn(TIPOS_DUPLICADO, tipo) ? tipo : 'todos',
      busca: typeof busca === 'string' ? busca.slice(0, 100) : '',
    })
    const nome = `Duplicados_Lepra_${provincia === 'ALL' ? 'Nacional' : provincia.replace(/\s+/g, '_')}_${intervaloAnos(anos).replace(/[–,\s]+/g, '-')}.docx`
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nome.normalize('NFD').replace(/[^\w.-]/g, '')}"`,
    )
    res.send(buf)
  }),
)

// Mesma lista em Word (respeita o filtro de problema e a pesquisa do ecrã)
api.post(
  '/qualidade/incompletos/relatorio',
  rota(async (req, res) => {
    const { elaboradoPor, problema, busca } = req.body || {}
    const provincia = provinciaPermitida(req, provinciaPedida(req.body?.provincia))
    const anos = anosPedidos(req.body?.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const d = await registosIncompletos({ anos, provincia })
    const ambito = provincia === 'ALL' ? 'Nacional' : `Província de ${provincia}`
    const buf = await gerarRelatorioIncompletos(d, {
      ambito,
      elaboradoPor: typeof elaboradoPor === 'string' ? elaboradoPor.slice(0, 120) : '',
      problema: Object.hasOwn(PROBLEMAS, problema) ? problema : 'todos',
      busca: typeof busca === 'string' ? busca.slice(0, 100) : '',
    })
    const nome = `Rastreio_Incompletos_Lepra_${provincia === 'ALL' ? 'Nacional' : provincia.replace(/\s+/g, '_')}_${intervaloAnos(anos).replace(/[–,\s]+/g, '-')}.docx`
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nome.normalize('NFD').replace(/[^\w.-]/g, '')}"`,
    )
    res.send(buf)
  }),
)

api.get(
  '/monitoria',
  rota(async (req, res) => {
    const anos = anosPedidos(req.query.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const m = await monitoria({
      anos,
      provincia: provinciaPermitida(req, provinciaPedida(req.query.prov)),
    })
    // resumo para o diálogo (sem a lista completa de registos)
    res.json({
      totais: m.totais,
      diasInactivo: m.diasInactivo,
      inactivos: m.utilizadores
        .filter((u) => u.inactivo && !u.desactivado && u.encontrado)
        .sort((a, b) => (b.dias ?? 1e9) - (a.dias ?? 1e9))
        .slice(0, 8)
        .map(
          ({
            nome,
            username,
            provincia,
            distrito,
            ultimoAcesso,
            dias,
            total,
            supervisorLepra,
          }) => ({
            nome,
            username,
            provincia,
            distrito,
            ultimoAcesso,
            dias,
            total,
            supervisorLepra,
          }),
        ),
    })
  }),
)

api.post(
  '/monitoria/relatorio',
  rota(async (req, res) => {
    const { elaboradoPor } = req.body || {}
    const provincia = provinciaPermitida(req, provinciaPedida(req.body?.provincia))
    const anos = anosPedidos(req.body?.anos)
    if (anos.length === 0) return res.status(400).json({ erro: 'Seleccione pelo menos um ano.' })
    const m = await monitoria({ anos, provincia })
    const ambito = provincia === 'ALL' ? 'Nacional' : `Província de ${provincia}`
    const buf = await gerarRelatorioMonitoria(m, {
      ambito,
      elaboradoPor: typeof elaboradoPor === 'string' ? elaboradoPor.slice(0, 120) : '',
    })
    const nome = `Monitoria_Lepra_${provincia === 'ALL' ? 'Nacional' : provincia.replace(/\s+/g, '_')}_${intervaloAnos(anos).replace(/[–,\s]+/g, '-')}.docx`
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nome.normalize('NFD').replace(/[^\w.-]/g, '')}"`,
    )
    res.send(buf)
  }),
)

api.post('/cache/limpar', (_req, res) => {
  limparCache()
  res.json({ ok: true })
})
