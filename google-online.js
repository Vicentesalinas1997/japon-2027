const endpoint = 'https://script.google.com/macros/s/AKfycbxSl5YNoYgjhfBPQW43PgmiLPka9LnBVaUJ4HPNwCFoD7j-C9zLHCQ8TDlMAKctEPaREw/exec'
const accountKey = 'japon-2027-google-account-v1'

let connection
const pending = new Map()
const accounts = new EventTarget()
const announceAccount = () => accounts.dispatchEvent(new Event('change'))
function rememberedAccount() {
  try { return localStorage.getItem(accountKey) || '' } catch { return '' }
}
function rememberAccount(email) {
  if (typeof email !== 'string' || !email.includes('@')) return
  try { localStorage.setItem(accountKey,email.slice(0,254)) } catch {}
}

function openGoogle(choose) {
  const session = crypto.randomUUID()
  const url = new URL(endpoint)
  url.search = new URLSearchParams({session,origin:location.origin})
  const email = rememberedAccount()
  if (email && !choose) {
    url.searchParams.set('authuser',email)
    url.searchParams.set('login_hint',email)
  }
  const chooser = new URL('https://accounts.google.com/AccountChooser')
  chooser.searchParams.set('continue',url.href)
  const popup = window.open(choose ? chooser.href : url.href,'japon-google')
  if (!popup) throw Error('popup')
  connection?.events.dispatchEvent(new Event('replaced'))
  const active = {session, events:new EventTarget(), phase:'connecting', frame:null, origin:null, email:''}
  connection = active
  setTimeout(() => {
    if (connection === active && active.phase === 'connecting') {
      failConnection(active,'sign-in')
    }
  },90000)
  announceAccount()
}

function failConnection(active, error) {
  active.phase = 'failed'
  active.error = error
  active.events.dispatchEvent(new Event('failed'))
  announceAccount()
}

window.addEventListener('message',event => {
  const {data,source,origin} = event
  const active = connection
  if (!active || !data || data.session !== active.session || !source) return
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*googleusercontent\.com$/.test(origin)) return
  if (active.frame && (source !== active.frame || origin !== active.origin)) return
  if (data.type === 'japon-google-ready') {
    active.frame = source
    active.origin = origin
    active.email = typeof data.email === 'string' ? data.email.slice(0,254) : ''
    active.phase = 'ready'
    rememberAccount(active.email)
    active.events.dispatchEvent(new Event('ready'))
    announceAccount()
  } else if (data.type === 'japon-google-status' && active.phase !== 'ready') {
    failConnection(active,data.error || 'unavailable')
  } else if (source === active.frame && ['japon-google-ack','japon-google-reply'].includes(data.type)) {
    pending.get(data.id)?.(data)
  }
})

function waitForGoogle(active, signal) {
  if (signal.aborted) return Promise.reject(Error('cancelled'))
  if (active.phase === 'ready') return Promise.resolve()
  if (active.phase === 'failed') return Promise.reject(Error(active.error))
  return new Promise((resolve,reject) => {
    const events = new AbortController()
    const finish = error => {
      events.abort()
      if (error) reject(Error(error))
      else resolve()
    }
    const options = {once:true, signal:events.signal}
    active.events.addEventListener('ready',() => finish(),options)
    active.events.addEventListener('failed',() => finish(active.error),options)
    active.events.addEventListener('replaced',() => finish('cancelled'),options)
    signal.addEventListener('abort',() => finish('cancelled'),options)
  })
}

export async function consultGoogle(request, signal) {
  const active = connection
  if (!active) throw Error('sign-in')
  await waitForGoogle(active,signal)
  if (signal.aborted || active !== connection) throw Error('cancelled')
  return new Promise((resolve,reject) => {
    const id = crypto.randomUUID()
    const events = new AbortController()
    const retries = []
    let acknowledged = false
    let settled = false
    let deadline
    function finish(error,result) {
      if (settled) return
      settled = true
      pending.delete(id)
      retries.forEach(clearTimeout)
      clearTimeout(deadline)
      events.abort()
      if (error) reject(Error(error))
      else resolve(result)
    }
    function send() {
      if (acknowledged || settled) return
      try {
        active.frame.postMessage({type:'japon-google-request',session:active.session,id,request},active.origin)
      } catch {
        finish('sign-in')
        if (connection === active) failConnection(active,'sign-in')
      }
    }
    pending.set(id,message => {
      if (message.type === 'japon-google-ack') {
        if (acknowledged) return
        acknowledged = true
        clearTimeout(deadline)
        deadline = setTimeout(() => finish('reply-timeout'),22000)
      } else {
        finish(message.result?.error,message.result)
      }
    })
    const options = {once:true, signal:events.signal}
    active.events.addEventListener('replaced',() => finish('cancelled'),options)
    signal.addEventListener('abort',() => finish('cancelled'),options)
    if (signal.aborted) {finish('cancelled');return}
    deadline = setTimeout(() => {
      finish('sign-in')
      if (connection === active) failConnection(active,'sign-in')
    },11000)
    retries.push(setTimeout(send,1400),setTimeout(send,4000))
    send()
  })
}

export const googleCanConsult = () => ['ready','connecting'].includes(connection?.phase)

export function googleError(error) {
  if (error.message === 'quota') return 'Se alcanzó el límite temporal de Google. Cambia a Local o vuelve a intentarlo cuando se renueve.'
  if (error.message === 'popup') return 'Permite abrir la ventana de Google y vuelve a intentarlo.'
  if (error.message === 'sign-in') return 'Google dejó de responder. Toca “Conectar Google” para retomar la traducción.'
  if (error.message === 'reply-timeout') return 'Google recibió la frase y tardó demasiado en responder. Puedes volver a traducir.'
  if (error.message === 'cancelled') return 'Vuelve a consultar con la cuenta que elijas.'
  if (error.message === 'unavailable') return 'La cuenta se conectó, pero Google no devolvió la traducción. Deja abierta la pestaña de Google y vuelve a intentar; si se repite, cambia a Local.'
  return ''
}

export function googleAccountRow() {
  return `<div class="google-account" data-google-account hidden>
    <p class="small muted" data-google-identity aria-live="polite"></p>
    <button class="btn" type="button">Conectar cuenta</button>
  </div>`
}

export function mountGoogleAccount(panel,signal,onConnect) {
  const row = panel.querySelector('[data-google-account]')
  const status = row.querySelector('[data-google-identity]')
  const button = row.querySelector('button')
  function refresh() {
    const saved = rememberedAccount()
    const phase = connection?.phase
    const name = connection?.email || saved || 'Cuenta de Google'
    if (phase === 'ready') status.textContent = `${name} · traductor conectado`
    else if (phase === 'connecting') status.textContent = 'Verificando el traductor con tu cuenta de Google…'
    else if (phase === 'failed') status.textContent = googleError(Error(connection.error))
    else status.textContent = saved ? `${name} · cuenta guardada` : 'Cuenta de Google sin conectar'
    button.textContent = phase === 'ready' ? 'Cambiar cuenta' : 'Conectar Google'
    button.disabled = phase === 'connecting'
  }
  button.addEventListener('click',() => {
    try {
      openGoogle(connection?.phase === 'ready')
      onConnect?.()
    } catch (error) {status.textContent=googleError(error)}
  },{signal})
  accounts.addEventListener('change',refresh,{signal})
  window.addEventListener('focus',refresh,{signal})
  refresh()
  return row
}

export function connectionButtons() {
  return `<div class="tool-mode" role="group" aria-label="Modo de conexión">
    <button class="btn" type="button" data-mode="online" aria-pressed="false">Online</button>
    <button class="btn" type="button" data-mode="local" aria-pressed="false">Local</button>
  </div>`
}

export function connectionMode(panel, feature, signal, onMode, initialMode, defaultMode = 'online') {
  const buttons = [...panel.querySelectorAll('.tool-mode button')]
  const key = 'japon-2027-modo-' + feature
  let preferred, current
  try {preferred = localStorage.getItem(key)} catch {}
  function choose(mode, force = false) {
    if (mode === 'online' && !navigator.onLine) mode = 'local'
    for (const button of buttons) {
      button.setAttribute('aria-pressed',String(button.dataset.mode === mode))
      button.disabled = button.dataset.mode === 'online' && !navigator.onLine
    }
    if (!force && mode === current) return
    current = mode
    onMode(mode)
  }
  for (const button of buttons) button.addEventListener('click',() => {
    try {localStorage.setItem(key,button.dataset.mode)} catch {}
    choose(button.dataset.mode)
  },{signal})
  window.addEventListener('offline',() => choose('local'),{signal})
  window.addEventListener('online',() => choose(current,true),{signal})
  choose(initialMode ?? (['local','online'].includes(preferred) ? preferred : defaultMode))
}
