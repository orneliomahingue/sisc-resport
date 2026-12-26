// Fim automático da sessão por inactividade.
// Para mudar os tempos, altere só estas duas constantes.
export const LIMITE_INACTIVIDADE = 10 * 60 * 1000 // termina a sessão ao fim de 10 minutos
export const TEMPO_AVISO = 60 * 1000 // e avisa no último minuto

const CHAVE = 'sisc.ultimaActividade'
let memoria = null // alternativa, se o navegador bloquear o localStorage

/** Hora (ms) da última actividade, partilhada por todos os separadores; null se não houver. */
export function ultimaActividade() {
  try {
    return Number(localStorage.getItem(CHAVE)) || memoria
  } catch {
    return memoria
  }
}

export function registarActividade() {
  memoria = Date.now()
  try {
    localStorage.setItem(CHAVE, String(memoria))
  } catch {
    /* fica só em memória */
  }
}

/** Tempo (ms) que falta para terminar a sessão; <= 0 se o limite já passou. */
export function tempoRestante() {
  const ultima = ultimaActividade()
  return ultima ? ultima + LIMITE_INACTIVIDADE - Date.now() : LIMITE_INACTIVIDADE
}
