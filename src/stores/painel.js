import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from 'boot/axios'
import { useAuth } from 'stores/auth'
import { filtrar, intervaloAnos, provinciasPorAno, resumir, resumirPor } from 'src/lib/lepra.js'

const msgErro = (e) => e?.response?.data?.erro || e?.message || 'Erro desconhecido'

export const usePainel = defineStore('painel', () => {
  // ---------- estado ----------
  const meta = ref(null)
  const carregandoMeta = ref(false)
  const carregando = ref(false)
  const erro = ref('')
  const rows = ref([])
  const rowsAnteriores = ref([])
  const fontesPorAno = ref({})

  // estado inicial a partir do URL (?sec=mb&anos=2024,2025&prov=Nampula) para partilhar ligações
  const q = new URLSearchParams(window.location.search)
  const anos = ref((q.get('anos') || '').split(',').filter((a) => /^\d{4}$/.test(a)))
  const provincia = ref(q.get('prov') || 'ALL')
  const fonte = ref('auto')
  const secao = ref(q.get('sec') || 'resumo')

  watch(
    [secao, anos, provincia],
    () => {
      const u = new URLSearchParams()
      if (secao.value !== 'resumo') u.set('sec', secao.value)
      if (anos.value.length) u.set('anos', [...anos.value].sort().join(','))
      if (provincia.value !== 'ALL') u.set('prov', provincia.value)
      const qs = u.toString()
      window.history.replaceState(
        window.history.state,
        '',
        qs ? `?${qs}` : window.location.pathname,
      )
    },
    { deep: true },
  )

  // ---------- derivados ----------
  const anosDisponiveis = computed(() => (meta.value?.anos || []).map((a) => a.ano).sort())
  const anosOrd = computed(() => [...anos.value].sort())
  const periodo = computed(() => intervaloAnos(anosOrd.value))
  const ambito = computed(() => (provincia.value === 'ALL' ? 'Nacional' : provincia.value))
  // vista mensal: um só ano seleccionado e dados com o mês (m); caso contrário, vista anual
  const umAno = computed(
    () => anosOrd.value.length === 1 && rows.value.some((r) => Number.isInteger(r.m) && r.m > 0),
  )
  /** Vários anos seleccionados: o painel compara os anos em vez de os somar. */
  const comparativo = computed(() => anosOrd.value.length > 1)
  const ultimoAno = computed(() => anosOrd.value[anosOrd.value.length - 1])
  const primeiroAno = computed(() => anosOrd.value[0])
  const penultimoAno = computed(() =>
    comparativo.value ? anosOrd.value[anosOrd.value.length - 2] : null,
  )
  /** A selecção inclui o ano corrente, cujos dados ainda estão incompletos. */
  const incluiAnoCorrente = computed(() => anosOrd.value.includes(String(new Date().getFullYear())))

  /** Período de comparação: mesmo número de anos imediatamente antes (só se a selecção for contígua). */
  const anosAnteriores = computed(() => {
    const a = anosOrd.value
    if (!a.length) return []
    const contiguo = a.every((x, i) => i === 0 || Number(x) === Number(a[i - 1]) + 1)
    if (!contiguo) return []
    const ant = a.map((x) => String(Number(x) - a.length))
    return ant.every((x) => anosDisponiveis.value.includes(x)) ? ant : []
  })
  const periodoAnterior = computed(() => intervaloAnos(anosAnteriores.value))

  const sel = computed(() =>
    filtrar(rows.value, { anos: anosOrd.value, provincia: provincia.value }),
  )
  const res = computed(() => resumir(sel.value))
  const resAnterior = computed(() =>
    anosAnteriores.value.length
      ? resumir(
          filtrar(rowsAnteriores.value, { anos: anosAnteriores.value, provincia: provincia.value }),
        )
      : null,
  )
  const temDados = computed(() => sel.value.length > 0)

  const porAno = computed(() => {
    const m = Object.fromEntries(resumirPor(sel.value, 'y').map((g) => [g.chave, g]))
    return anosOrd.value.map((a) => m[a] || { chave: a, ...resumir([]) })
  })
  const porMes = computed(() => {
    const m = Object.fromEntries(resumirPor(sel.value, 'm').map((g) => [g.chave, g]))
    return Array.from({ length: 12 }, (_, i) => m[i + 1] || { chave: i + 1, ...resumir([]) })
  })
  /** Série temporal usada no dashboard: mensal se houver um só ano, anual caso contrário. */
  const serie = computed(() => (umAno.value ? porMes.value : porAno.value))

  const porAnoMap = computed(() => Object.fromEntries(porAno.value.map((g) => [g.chave, g])))
  const resUltimo = computed(() => porAnoMap.value[ultimoAno.value] || resumir([]))
  const resPenultimo = computed(() =>
    penultimoAno.value ? porAnoMap.value[penultimoAno.value] : null,
  )
  const resPrimeiro = computed(() => porAnoMap.value[primeiroAno.value] || resumir([]))

  /** Províncias × anos (todas as províncias, independentemente do filtro de âmbito). */
  const rowsAnos = computed(() => rows.value.filter((r) => anosOrd.value.includes(r.y)))
  const provAno = (f) => provinciasPorAno(rowsAnos.value, anosOrd.value, f)
  /** Resumo por província apenas do último ano (para rankings no modo comparativo). */
  const porProvinciaUltimo = computed(() =>
    resumirPor(
      rows.value.filter((r) => r.y === ultimoAno.value),
      'p',
    ).sort((a, b) => b.total - a.total),
  )

  const porProvincia = computed(() =>
    resumirPor(
      rows.value.filter((r) => anosOrd.value.includes(r.y)),
      'p',
    ).sort((a, b) => b.total - a.total),
  )

  // ---------- acções ----------
  function seleccionarUltimos(n) {
    anos.value = anosDisponiveis.value.slice(-n)
  }

  async function carregarMeta() {
    carregandoMeta.value = true
    try {
      const { data } = await api.get('/meta')
      meta.value = data
      // utilizador provincial: só as suas províncias (o servidor também o garante)
      const auth = useAuth()
      if (auth.utilizador && !auth.nacional) {
        const nomes = data.provincias.map((x) => x.nome)
        if (!nomes.includes(provincia.value)) provincia.value = nomes[0] || 'ALL'
      }
      if (anos.value.length === 0) {
        // por omissão: últimos 5 anos completos (exclui o ano corrente)
        const corrente = String(new Date().getFullYear())
        const todos = data.anos.map((a) => a.ano)
        const completos = todos.filter((a) => a !== corrente)
        anos.value = (completos.length ? completos : todos).slice(-5)
      }
    } catch (e) {
      erro.value = `Não foi possível ligar ao SISC: ${msgErro(e)}`
    } finally {
      carregandoMeta.value = false
    }
  }

  let pedido = 0
  async function recarregar(limparCache = false) {
    if (anos.value.length === 0) {
      rows.value = []
      return
    }
    const id = ++pedido
    carregando.value = true
    erro.value = ''
    try {
      if (limparCache) {
        await api.post('/cache/limpar')
        await carregarMeta() // renova também a hora de verificação
      }
      if (!meta.value) await carregarMeta()
      const pedir = (lista) =>
        api
          .get('/dados', { params: { anos: lista.join(','), fonte: fonte.value } })
          .then((r) => r.data)
      const [actual, anterior] = await Promise.all([
        pedir(anosOrd.value),
        anosAnteriores.value.length ? pedir(anosAnteriores.value) : Promise.resolve({ rows: [] }),
      ])
      if (id !== pedido) return
      rows.value = actual.rows
      fontesPorAno.value = actual.fontesPorAno
      rowsAnteriores.value = anterior.rows
    } catch (e) {
      if (id === pedido) erro.value = `Erro ao obter dados: ${msgErro(e)}`
    } finally {
      if (id === pedido) carregando.value = false
    }
  }

  watch([anos, fonte], () => recarregar(), { deep: true })
  if (anos.value.length) recarregar()

  return {
    meta,
    carregandoMeta,
    carregando,
    erro,
    rows,
    fontesPorAno,
    anos,
    provincia,
    fonte,
    secao,
    anosDisponiveis,
    anosOrd,
    periodo,
    ambito,
    umAno,
    comparativo,
    ultimoAno,
    primeiroAno,
    penultimoAno,
    porAnoMap,
    resUltimo,
    resPenultimo,
    resPrimeiro,
    provAno,
    porProvinciaUltimo,
    incluiAnoCorrente,
    anosAnteriores,
    periodoAnterior,
    sel,
    res,
    resAnterior,
    temDados,
    porAno,
    porMes,
    serie,
    porProvincia,
    seleccionarUltimos,
    carregarMeta,
    recarregar,
  }
})
