// Lógica partilhada (frontend + backend) para agregar os casos novos de lepra.
//
// Cada linha vinda do backend representa um grupo de casos novos com:
//   y  – ano (string)          m – mês (1–12)          p – província
//   c  – 'MB' | 'PB' | null    s – 'M' | 'F' | null
//   a  – idade (número) | null d – grau máximo de deformidade no diagnóstico 0|1|2|null
//   n  – número de casos       src – 'trk' | 'evt'

export const IDADE_LIMITE_CRIANCA = 15 // criança: < 15 anos (definição OMS)

export const INDICADORES = [
  { key: 'mb', label: 'Multibacilares (MB)', short: 'MB' },
  { key: 'pb', label: 'Paucibacilares (PB)', short: 'PB' },
  { key: 'gd2', label: 'Grau 2 de deformidade (GD2)', short: 'GD2' },
]

export const CATEGORIAS = [
  { key: 'criancas', label: 'Crianças' },
  { key: 'adultos', label: 'Adultos' },
  { key: 'mulheres', label: 'Mulheres' },
  { key: 'homens', label: 'Homens' },
]

export const MESES = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

export const FONTES = {
  trk: 'Registro de Lepra [TRK] (tracker)',
  evt: 'Registo de Lepra (eventos)',
}

function bloco() {
  return {
    total: 0,
    criancas: 0,
    adultos: 0,
    mulheres: 0,
    homens: 0,
    semIdade: 0,
    semSexo: 0,
    // cruzamento idade × sexo
    criancasF: 0,
    criancasM: 0,
    adultosF: 0,
    adultosM: 0,
  }
}

function soma(b, r) {
  b.total += r.n
  const crianca = r.a == null ? null : r.a < IDADE_LIMITE_CRIANCA
  if (crianca === true) b.criancas += r.n
  else if (crianca === false) b.adultos += r.n
  else b.semIdade += r.n
  if (r.s === 'F') b.mulheres += r.n
  else if (r.s === 'M') b.homens += r.n
  else b.semSexo += r.n
  if (crianca != null && r.s) {
    b[(crianca ? 'criancas' : 'adultos') + r.s] += r.n
  }
}

/** Resume um conjunto de linhas em MB, PB, GD2 e indicadores de qualidade. */
export function resumir(rows) {
  const out = {
    total: 0,
    mb: bloco(),
    pb: bloco(),
    gd2: bloco(),
    todos: bloco(),
    semClassificacao: 0,
    semAvaliacaoDeformidade: 0,
  }
  for (const r of rows) {
    out.total += r.n
    soma(out.todos, r)
    if (r.c === 'MB') soma(out.mb, r)
    else if (r.c === 'PB') soma(out.pb, r)
    else out.semClassificacao += r.n
    if (r.d === 2) soma(out.gd2, r)
    if (r.d == null) out.semAvaliacaoDeformidade += r.n
  }
  return out
}

/** Agrupa linhas por uma chave e resume cada grupo. Devolve [{chave, ...resumo}] ordenado. */
export function resumirPor(rows, campo) {
  const grupos = new Map()
  for (const r of rows) {
    const k = r[campo] ?? '—'
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(r)
  }
  return [...grupos.entries()]
    .map(([chave, rs]) => ({ chave, ...resumir(rs) }))
    .sort((a, b) => String(a.chave).localeCompare(String(b.chave), 'pt'))
}

export function filtrar(rows, { anos, provincia } = {}) {
  return rows.filter(
    (r) =>
      (!anos || anos.length === 0 || anos.includes(r.y)) &&
      (!provincia || provincia === 'ALL' || r.p === provincia),
  )
}

export function pct(parte, todo, casas = 1) {
  if (!todo) return 0
  return Number(((parte / todo) * 100).toFixed(casas))
}

export function fmtPct(parte, todo, casas = 1) {
  return `${pct(parte, todo, casas).toLocaleString('pt-PT')}%`
}

const NF = new Intl.NumberFormat('pt-PT', { useGrouping: 'always' })
export function fmtNum(n) {
  return NF.format(Number(n || 0))
}
const casos = (n) => `${fmtNum(n)} ${n === 1 ? 'caso' : 'casos'}`

export function variacao(anterior, actual) {
  if (!anterior) return null
  return ((actual - anterior) / anterior) * 100
}

export function textoVariacao(anterior, actual) {
  const v = variacao(anterior, actual)
  if (v == null) return 'sem termo de comparação'
  if (Math.abs(v) < 0.5) return 'estável'
  const dir = v > 0 ? 'aumento' : 'redução'
  return `${dir} de ${Math.abs(v).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%`
}

export function intervaloAnos(anos) {
  const a = [...anos].sort()
  if (a.length === 0) return ''
  if (a.length === 1) return a[0]
  const contiguo = a.every((x, i) => i === 0 || Number(x) === Number(a[i - 1]) + 1)
  return contiguo ? `${a[0]}–${a[a.length - 1]}` : a.join(', ')
}

/**
 * Observações descritivas geradas a partir dos dados (usadas no dashboard e no Word).
 * Devolve uma lista de frases.
 */
export function observacoes(rows, anos) {
  const ordenados = [...anos].sort()
  const res = resumir(rows)
  const porAno = Object.fromEntries(resumirPor(rows, 'y').map((g) => [g.chave, g]))
  const frases = []
  const periodo = intervaloAnos(ordenados)

  frases.push(
    `No período ${periodo} foram notificados ${fmtNum(res.total)} casos novos de lepra, dos quais ` +
      `${fmtNum(res.mb.total)} multibacilares (${fmtPct(res.mb.total, res.total)}) e ` +
      `${fmtNum(res.pb.total)} paucibacilares (${fmtPct(res.pb.total, res.total)}).`,
  )

  if (ordenados.length >= 2) {
    const a0 = porAno[ordenados[0]]
    const a1 = porAno[ordenados[ordenados.length - 1]]
    if (a0 && a1) {
      frases.push(
        `Entre ${ordenados[0]} e ${ordenados[ordenados.length - 1]} o número de casos novos passou de ` +
          `${fmtNum(a0.total)} para ${fmtNum(a1.total)} (${textoVariacao(a0.total, a1.total)}); ` +
          `os casos MB passaram de ${fmtNum(a0.mb.total)} para ${fmtNum(a1.mb.total)} ` +
          `(${textoVariacao(a0.mb.total, a1.mb.total)}) e os casos com GD2 de ${fmtNum(a0.gd2.total)} ` +
          `para ${fmtNum(a1.gd2.total)} (${textoVariacao(a0.gd2.total, a1.gd2.total)}).`,
      )
    }
  }

  const criancas = res.todos.criancas
  frases.push(
    `As crianças (menores de ${IDADE_LIMITE_CRIANCA} anos) representam ${fmtPct(criancas, res.total)} ` +
      `dos casos novos (${fmtNum(criancas)} casos), o que indica transmissão activa recente na comunidade.`,
  )

  frases.push(
    `${fmtNum(res.gd2.total)} casos novos (${fmtPct(res.gd2.total, res.total)}) apresentavam grau 2 de ` +
      `deformidade no momento do diagnóstico, sinal de detecção tardia` +
      (res.gd2.criancas > 0
        ? `; destes, ${fmtNum(res.gd2.criancas)} eram crianças, quando a meta da OMS é zero casos de GD2 em crianças.`
        : '. Não foram registadas crianças com GD2 no período.'),
  )

  const sexoConhecido = res.todos.mulheres + res.todos.homens
  if (sexoConhecido) {
    frases.push(
      `Por sexo, ${fmtPct(res.todos.homens, sexoConhecido)} dos casos novos com sexo registado são homens ` +
        `e ${fmtPct(res.todos.mulheres, sexoConhecido)} mulheres; entre os casos MB a proporção de homens é ` +
        `${fmtPct(res.mb.homens, res.mb.homens + res.mb.mulheres)}.`,
    )
  }

  const provs = resumirPor(rows, 'p').sort((a, b) => b.total - a.total)
  if (provs.length > 1) {
    const top = provs.slice(0, 3)
    const somaTop = top.reduce((s, p) => s + p.total, 0)
    frases.push(
      `As províncias com maior número de casos novos foram ${top
        .map((p) => `${p.chave} (${fmtNum(p.total)})`)
        .join(', ')}, que juntas concentram ${fmtPct(somaTop, res.total)} do total.`,
    )
    const topGd2 = [...provs].sort((a, b) => b.gd2.total - a.gd2.total)[0]
    if (topGd2 && topGd2.gd2.total > 0) {
      frases.push(
        `${topGd2.chave} regista o maior número de casos com GD2 (${fmtNum(topGd2.gd2.total)}, ` +
          `${fmtPct(topGd2.gd2.total, topGd2.total)} dos seus casos novos).`,
      )
    }
  }

  const incompletos = res.semClassificacao + res.todos.semIdade + res.todos.semSexo
  if (incompletos > 0) {
    frases.push(
      `Qualidade dos dados: ${casos(res.semClassificacao)} sem classificação MB/PB, ` +
        `${fmtNum(res.todos.semIdade)} sem idade, ${fmtNum(res.todos.semSexo)} sem sexo e ` +
        `${fmtNum(res.semAvaliacaoDeformidade)} sem avaliação do grau de deformidade.`,
    )
  }
  return frases
}

// ---------------------------------------------------------------------------
// Análise comparativa entre anos
// ---------------------------------------------------------------------------

/**
 * Métricas comparáveis entre anos (todas as que o painel e o relatório apresentam).
 * tipo 'n' = contagem; 'pct' = proporção (a variação é dada em pontos percentuais).
 */
export const METRICAS = [
  { key: 'total', grupo: 'Geral', label: 'Total de casos novos', f: (r) => r.total, tipo: 'n' },
  ...INDICADORES.flatMap((ind) => [
    {
      key: `${ind.key}.total`,
      grupo: ind.label,
      label: `${ind.short} — total`,
      f: (r) => r[ind.key].total,
      tipo: 'n',
      ind: ind.key,
      destaque: true,
    },
    ...CATEGORIAS.map((c) => ({
      key: `${ind.key}.${c.key}`,
      grupo: ind.label,
      label: `${ind.short} — ${c.label.toLowerCase()}`,
      f: (r) => r[ind.key][c.key],
      tipo: 'n',
      ind: ind.key,
    })),
  ]),
  {
    key: 'pct.mb',
    grupo: 'Proporções',
    label: '% MB nos casos novos',
    f: (r) => pct(r.mb.total, r.total),
    tipo: 'pct',
  },
  {
    key: 'pct.gd2',
    grupo: 'Proporções',
    label: '% GD2 nos casos novos',
    f: (r) => pct(r.gd2.total, r.total),
    tipo: 'pct',
  },
  {
    key: 'pct.criancas',
    grupo: 'Proporções',
    label: '% crianças nos casos novos',
    f: (r) => pct(r.todos.criancas, r.total),
    tipo: 'pct',
  },
  {
    key: 'pct.mulheres',
    grupo: 'Proporções',
    label: '% mulheres nos casos novos',
    f: (r) => pct(r.todos.mulheres, r.todos.mulheres + r.todos.homens),
    tipo: 'pct',
  },
]

const D1 = { maximumFractionDigits: 1, minimumFractionDigits: 0 }

export function fmtMetrica(m, v) {
  return m.tipo === 'pct' ? `${Number(v || 0).toLocaleString('pt-PT', D1)}%` : fmtNum(v)
}

/** Variação formatada entre dois valores de uma métrica (ex.: "+12,3%", "−1,4 p.p.", "—"). */
export function fmtVariacaoMetrica(m, a, b) {
  if (m.tipo === 'pct') {
    const d = (b || 0) - (a || 0)
    if (Math.abs(d) < 0.05) return '0 p.p.'
    return `${d > 0 ? '+' : '−'}${Math.abs(d).toLocaleString('pt-PT', D1)} p.p.`
  }
  const v = variacao(a, b)
  if (v == null) return b ? 'novo' : '—'
  if (Math.abs(v) < 0.05) return '0%'
  return `${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('pt-PT', D1)}%`
}

/** Variação em % com sinal (texto curto), para contagens. */
export function fmtVar(a, b) {
  return fmtVariacaoMetrica({ tipo: 'n' }, a, b)
}

/** Resumo de cada ano seleccionado: { anos, porAno: {ano: resumo}, primeiro, ultimo, penultimo }. */
export function compararAnos(rows, anos) {
  const ord = [...anos].sort()
  const m = Object.fromEntries(resumirPor(rows, 'y').map((g) => [g.chave, g]))
  const porAno = Object.fromEntries(ord.map((a) => [a, m[a] || { chave: a, ...resumir([]) }]))
  return {
    anos: ord,
    porAno,
    primeiro: ord[0],
    ultimo: ord[ord.length - 1],
    penultimo: ord.length > 1 ? ord[ord.length - 2] : null,
  }
}

/** Tabela por província × ano para uma métrica: [{ provincia, valores: {ano: n} }] ordenada pelo último ano. */
export function provinciasPorAno(rows, anos, f = (r) => r.total) {
  const ord = [...anos].sort()
  const porProv = resumirPor(rows, 'p').map((g) => g.chave)
  const lista = porProv.map((p) => {
    const rp = rows.filter((r) => r.p === p)
    const valores = Object.fromEntries(ord.map((a) => [a, f(resumir(rp.filter((r) => r.y === a)))]))
    return { provincia: p, valores }
  })
  const ult = ord[ord.length - 1]
  return lista.sort((a, b) => b.valores[ult] - a.valores[ult])
}

/** Frases de análise comparativa entre os anos seleccionados (painel e relatório). */
export function observacoesComparativas(rows, anos) {
  const { porAno, primeiro: a0, ultimo: a1 } = compararAnos(rows, anos)
  const r0 = porAno[a0]
  const r1 = porAno[a1]
  const frases = []
  const ord = Object.keys(porAno).sort()

  frases.push({
    tipo: 'total',
    texto:
      `Os casos novos passaram de ${fmtNum(r0.total)} em ${a0} para ${fmtNum(r1.total)} em ${a1} ` +
      `(${textoVariacao(r0.total, r1.total)}).`,
  })
  for (const ind of INDICADORES) {
    frases.push({
      tipo: ind.key,
      texto:
        `${ind.label}: ${fmtNum(r0[ind.key].total)} em ${a0} e ${fmtNum(r1[ind.key].total)} em ${a1} ` +
        `(${textoVariacao(r0[ind.key].total, r1[ind.key].total)}).`,
    })
  }
  const pico = [...ord].sort((x, y) => porAno[y].total - porAno[x].total)[0]
  if (ord.length > 2) {
    frases.push({
      tipo: 'pico',
      texto: `O ano com mais casos novos foi ${pico} (${fmtNum(porAno[pico].total)}).`,
    })
  }
  const g0 = pct(r0.gd2.total, r0.total)
  const g1 = pct(r1.gd2.total, r1.total)
  frases.push({
    tipo: 'gd2pct',
    texto:
      `A proporção de casos com GD2 passou de ${g0.toLocaleString('pt-PT', D1)}% para ` +
      `${g1.toLocaleString('pt-PT', D1)}% (${fmtVariacaoMetrica({ tipo: 'pct' }, g0, g1)}), ` +
      (g1 < g0
        ? 'o que sugere melhoria na detecção precoce.'
        : g1 > g0
          ? 'o que indica agravamento do diagnóstico tardio.'
          : 'sem alteração.'),
  })
  frases.push({
    tipo: 'criancas',
    texto:
      `Crianças: ${fmtNum(r0.todos.criancas)} casos novos em ${a0} e ${fmtNum(r1.todos.criancas)} em ${a1} ` +
      `(${textoVariacao(r0.todos.criancas, r1.todos.criancas)}); crianças com GD2: ` +
      ord.map((a) => `${fmtNum(porAno[a].gd2.criancas)} em ${a}`).join(', ') +
      '.',
  })
  const provs = provinciasPorAno(rows, ord)
  if (provs.length > 1) {
    const dif = provs.map((p) => ({ p: p.provincia, d: p.valores[a1] - p.valores[a0] }))
    const sobe = [...dif].sort((x, y) => y.d - x.d)[0]
    const desce = [...dif].sort((x, y) => x.d - y.d)[0]
    if (sobe && sobe.d > 0) {
      frases.push({
        tipo: 'prov+',
        texto: `Maior aumento entre ${a0} e ${a1}: ${sobe.p} (+${fmtNum(sobe.d)} casos).`,
      })
    }
    if (desce && desce.d < 0) {
      frases.push({
        tipo: 'prov-',
        texto: `Maior redução entre ${a0} e ${a1}: ${desce.p} (−${fmtNum(-desce.d)} casos).`,
      })
    }
  }
  return frases
}

// ---------------------------------------------------------------------------
// Qualidade dos dados
// ---------------------------------------------------------------------------
export const IDADE_MIN_PLAUSIVEL = 2 // lepra antes dos 2 anos é muito rara (incubação longa)
export const IDADE_MAX_PLAUSIVEL = 100

/** Classificação de uma percentagem de completude: boa ≥ 98%, aceitável ≥ 90%, fraca < 90%. */
export function nivelCompletude(p) {
  if (p >= 98) return { chave: 'boa', label: 'Boa', icone: 'check_circle' }
  if (p >= 90) return { chave: 'aceitavel', label: 'Aceitável', icone: 'error_outline' }
  return { chave: 'fraca', label: 'Fraca', icone: 'cancel' }
}

/** Percentagem de completude arredondada para baixo (só é 100% se não faltar nenhum registo). */
export function pctCompleto(falta, total) {
  if (!total) return 100
  return Math.floor((1 - falta / total) * 1000) / 10
}

/** Indicadores de qualidade de um conjunto de linhas. */
export function qualidade(rows) {
  const q = {
    total: 0,
    semClassificacao: 0,
    semIdade: 0,
    semSexo: 0,
    semDeformidade: 0,
    completos: 0,
    idadeImprovavel: 0,
  }
  for (const r of rows) {
    q.total += r.n
    if (!r.c) q.semClassificacao += r.n
    if (r.a == null) q.semIdade += r.n
    else if (r.a < IDADE_MIN_PLAUSIVEL || r.a >= IDADE_MAX_PLAUSIVEL) q.idadeImprovavel += r.n
    if (!r.s) q.semSexo += r.n
    if (r.d == null) q.semDeformidade += r.n
    if (r.c && r.a != null && r.s && r.d != null) q.completos += r.n
  }
  q.pctCompletos = pctCompleto(q.total - q.completos, q.total)
  return q
}

// ---------------------------------------------------------------------------
// Conciliação com os indicadores desagregados do SISC
// ---------------------------------------------------------------------------
// No SISC, os 8 indicadores "Novos casos de MB/PB Adulto/Crianças F/M" usam idade >= 15 para
// adultos e idade <= 15 para crianças: um caso com exactamente 15 anos entra nos dois. Os
// indicadores "Novos casos entre 6 e 15 anos" usam idade >= 5, repetindo os casos de 5 anos já
// contados em "Casos novos ≤ 5 anos". O painel conta cada caso uma só vez (criança: < 15 anos).
export const INDICADORES_SISC_COM_SOBREPOSICAO = [
  'LEPRA| Novos casos de MB Crianças F',
  'LEPRA| Novos casos de MB Crianças M',
  'LEPRA| Novos casos de PB Crianças F',
  'LEPRA| Novos casos de PB Crianças M',
]

/** Reconstrói a soma dos 8 indicadores desagregados do SISC e explica a diferença. */
export function conciliacaoSisc(rows) {
  const o = { total: 0, desagregaveis: 0, idade15: 0, idade5: 0 }
  for (const r of rows) {
    o.total += r.n
    // só entram nos desagregados do SISC os casos com classificação, sexo e idade
    if (!r.c || !r.s || r.a == null) continue
    o.desagregaveis += r.n
    if (r.a === IDADE_LIMITE_CRIANCA) o.idade15 += r.n
    if (r.a === 5) o.idade5 += r.n
  }
  o.somaSisc = o.desagregaveis + o.idade15 // os casos de 15 anos contam duas vezes
  o.naoDesagregados = o.total - o.desagregaveis
  o.diferenca = o.somaSisc - o.total
  return o
}

/**
 * Regularidade da notificação numa série (mensal ou anual): períodos sem casos e períodos
 * atípicos (acima do dobro ou abaixo de metade da mediana dos períodos com casos).
 * Devolve um Map chave → 'zero' | 'alto' | 'baixo'.
 */
export function regularidade(serie) {
  const vals = serie
    .map((s) => s.total)
    .filter((v) => v > 0)
    .sort((a, b) => a - b)
  const out = new Map()
  if (vals.length < 3) {
    for (const s of serie) if (!s.total) out.set(s.chave, 'zero')
    return out
  }
  const meio = Math.floor(vals.length / 2)
  const mediana = vals.length % 2 ? vals[meio] : (vals[meio - 1] + vals[meio]) / 2
  for (const s of serie) {
    if (!s.total) out.set(s.chave, 'zero')
    else if (s.total > 2 * mediana) out.set(s.chave, 'alto')
    else if (s.total < 0.5 * mediana) out.set(s.chave, 'baixo')
  }
  return out
}
