import { createGoogleTranslator } from './browser-client.mjs'
import { clientId, deploymentId } from './google-config.js'
export { connectionButtons, connectionMode } from './connection-mode.js'

const state = new EventTarget()
const notify = () => state.dispatchEvent(new Event('change'))
let translator, loading, connecting = false, hadSession = false, lastError

// Remove the account hint stored by the previous implementation.
try { localStorage.removeItem('japon-2027-google-account-v1') } catch {}

export function prepareGoogle() {
  if (translator || loading) return
  if (!clientId || !deploymentId) {
    lastError = new Error('setup')
    notify()
    return
  }

  function create() {
    translator = createGoogleTranslator({oauth2: window.google.accounts.oauth2, clientId, deploymentId})
    loading = undefined
    lastError = undefined
    notify()
  }

  if (window.google?.accounts?.oauth2) {
    create()
    return
  }

  const script = document.createElement('script')
  const retry = () => {
    clearTimeout(loading)
    script.remove()
    loading = undefined
    lastError = new Error('library')
    notify()
  }
  script.src = 'https://accounts.google.com/gsi/client'
  script.async = true
  script.onload = () => {
    if (!window.google?.accounts?.oauth2) return retry()
    clearTimeout(loading)
    create()
  }
  script.onerror = retry
  loading = setTimeout(retry, 15000)
  document.head.append(script)
  notify()
}

export const googleCanConsult = () => Boolean(translator?.connected())

export async function consultGoogle({from, text}, signal) {
  if (!googleCanConsult()) throw new Error('renew-authorization')
  const timeout = setTimeout(() => deadline.abort(new Error('reply-timeout')), 25000)
  const deadline = new AbortController()
  const abort = () => deadline.abort(signal.reason)
  signal.addEventListener('abort', abort, {once: true})
  if (signal.aborted) abort()
  try {
    return {text: await translator.translate(text, from, deadline.signal)}
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
    notify()
  }
}

export function googleError(error) {
  const messages = {
    setup: 'La conexión directa aún no está configurada.',
    library: 'Google no cargó. Revisa la conexión y toca Conectar Google para reintentar.',
    'authorization-failed': 'Google no pudo autorizar la sesión.',
    'authorization-closed': 'La ventana de Google se cerró. Vuelve a tocar Conectar Google.',
    'authorization-timeout': 'Google tardó demasiado. Vuelve a tocar Conectar Google.',
    'permission-denied': 'Google no recibió el permiso necesario para conectar.',
    'renew-authorization': 'El permiso de Google venció. Toca Renovar conexión para enviar la frase.',
    'google-api-error': 'Google rechazó la consulta. Revisa el acceso de tu cuenta.',
    'google-execution-error': 'Google no pudo ejecutar la traducción.',
    'reply-timeout': 'Google tardó demasiado en responder. Puedes reintentar.',
    quota: 'Se alcanzó el límite temporal de Google. Puedes cambiar a Local.',
  }
  return messages[error.message] ?? 'No se pudo traducir con Google. Puedes reintentar o cambiar a Local.'
}

export function googleAccountRow() {
  return `<div class="google-account" data-google-account hidden>
    <p class="small muted" data-google-identity aria-live="polite"></p>
    <button class="btn" type="button">Conectar Google</button>
  </div>`
}

export function mountGoogleAccount(panel, signal, onConnect) {
  const row = panel.querySelector('[data-google-account]')
  const status = row.querySelector('[data-google-identity]')
  const button = row.querySelector('button')

  function refresh() {
    const connected = googleCanConsult()
    button.textContent = connected ? 'Cambiar cuenta' : hadSession ? 'Renovar conexión' : 'Conectar Google'
    button.disabled = connecting || Boolean(loading)
    if (connecting) status.textContent = 'Autoriza la conexión en Google.'
    else if (loading) status.textContent = 'Cargando el inicio de sesión de Google…'
    else if (lastError) status.textContent = googleError(lastError)
    else if (connected) status.textContent = 'Google conectado para esta sesión.'
    else if (hadSession) status.textContent = 'El permiso temporal venció.'
    else status.textContent = 'Conecta tu cuenta en Google para traducir.'
  }

  button.addEventListener('click', async () => {
    if (!translator) {
      prepareGoogle()
      return
    }
    const chooseAccount = !hadSession || googleCanConsult()
    connecting = true
    lastError = undefined
    refresh()
    try {
      await translator.connect({chooseAccount})
      hadSession = true
      if (!signal.aborted) onConnect?.()
    } catch (error) {
      lastError = error
    } finally {
      connecting = false
      notify()
    }
  }, {signal})
  state.addEventListener('change', refresh, {signal})
  window.addEventListener('focus', refresh, {signal})
  const poll = setInterval(refresh, 15000)
  signal.addEventListener('abort', () => clearInterval(poll), {once: true})
  refresh()
  return row
}
