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

function openGoogle(choose = false, force = false) {
  // On iOS, Safari may report the opener as closed after focus returns to the
  // installed app even though the authenticated Apps Script frame is alive.
  // The frame handshake is the reliable signal for reusing that session.
  // A cross-origin WindowProxy can report `closed` incorrectly on iOS/PWA.
  // Once the authenticated frame has answered its handshake, keep reusing it.
  if (!choose && !force && connection?.frame) return connection
  if (!choose && !force && connection) {
    if (!connection.frame) { try { connection.popup.focus() } catch {} }
    return connection
  }
  const session = crypto.randomUUID()
  const url = new URL(endpoint)
  url.search = new URLSearchParams({session,origin:location.origin})
  const email = rememberedAccount()
  if (email && !choose) {
    // Let Google skip its account chooser when this device has already picked an account.
    url.searchParams.set('authuser',email)
    url.searchParams.set('login_hint',email)
  }
  const chooser = new URL('https://accounts.google.com/AccountChooser')
  chooser.searchParams.set('continue',url.href)
  const popup = window.open(choose ? chooser.href : url.href,'japon-google','popup,width=450,height=640')
  if (!popup) throw Error('popup')
  connection?.ready.dispatchEvent(new Event('replaced'))
  connection = {popup,session,ready:new EventTarget(),frame:null,origin:null,email:''}
  announceAccount()
  return connection
}

window.addEventListener('message',event => {
  const {data,source,origin} = event
  if (!connection || !data || data.session !== connection.session) return
  if (!source || !/^https:\/\/(?:[a-z0-9-]+\.)*googleusercontent\.com$/.test(origin)) return
  if (data.type === 'japon-google-ready') {
    if (connection.frame && (source !== connection.frame || origin !== connection.origin)) return
    connection.frame = source
    connection.origin = origin
    connection.email = typeof data.email === 'string' ? data.email.slice(0,254) : ''
    rememberAccount(connection.email)
    connection.pingResolve?.()
    connection.ready.dispatchEvent(new Event('connected'))
    announceAccount()
  } else if (source === connection.frame && origin === connection.origin && data.type === 'japon-google-reply') {
    pending.get(data.id)?.(data.result)
  }
})

function waitForGoogle(active, signal) {
  if (active.frame) return Promise.resolve()
  return new Promise((resolve,reject) => {
    function finish(error) {
      clearInterval(interval)
      clearTimeout(timeout)
      active.ready.removeEventListener('connected',onConnected)
      active.ready.removeEventListener('replaced',onAbort)
      signal.removeEventListener('abort',onAbort)
      if (error) reject(error)
      else resolve()
    }
    const onConnected = () => finish()
    const onAbort = () => finish(Error('cancelled'))
    const interval = setInterval(() => {
      if (active.frame?.closed || (!active.frame && active.popup.closed)) finish(Error('sign-in'))
    },500)
    const timeout = setTimeout(() => finish(Error('sign-in')),120000)
    if (signal.aborted) {onAbort();return}
    active.ready.addEventListener('connected',onConnected,{once:true})
    active.ready.addEventListener('replaced',onAbort,{once:true})
    signal.addEventListener('abort',onAbort,{once:true})
  })
}

function pingGoogle(active, signal) {
  if (!active.frame || !active.origin) return Promise.reject(Error('sign-in'))
  return new Promise((resolve,reject) => {
    let settled = false
    const timeout = setTimeout(() => finish(Error('sign-in')),6000)
    function finish(error) {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      signal.removeEventListener('abort',onAbort)
      if (active.pingResolve === onReply) active.pingResolve = undefined
      if (error) reject(error)
      else resolve()
    }
    const onReply = () => finish()
    const onAbort = () => finish(Error('cancelled'))
    active.pingResolve = onReply
    if (signal.aborted) {onAbort();return}
    signal.addEventListener('abort',onAbort,{once:true})
    try {
      active.frame.postMessage({type:'japon-google-ping',session:active.session},active.origin)
    } catch {finish(Error('sign-in'))}
  })
}

export async function consultGoogle(request, signal) {
  const hasLiveFrame = Boolean(connection?.frame)
  const hasPendingLogin = connection && !connection.popup.closed && !connection.frame
  // Reuse an authenticated frame for every request in this app session. If
  // iOS discarded the page context, resume once with the stored account hint.
  const active = hasLiveFrame || hasPendingLogin ? connection : openGoogle()
  await waitForGoogle(active,signal)
  if (signal.aborted) throw Error('cancelled')
  try { await pingGoogle(active,signal) }
  catch (error) {
    if (error.message === 'cancelled') throw error
    if (connection === active) {connection = undefined;announceAccount()}
    throw Error('sign-in')
  }
  return new Promise((resolve,reject) => {
    const id = crypto.randomUUID()
    function finish(error,result) {
      pending.delete(id)
      clearTimeout(timeout)
      active.ready.removeEventListener('replaced',onAbort)
      signal.removeEventListener('abort',onAbort)
      if (error) reject(Error(error))
      else resolve(result)
    }
    const onAbort = () => finish('cancelled')
    const timeout = setTimeout(() => finish('unavailable'),25000)
    pending.set(id,result => finish(result?.error,result))
    active.ready.addEventListener('replaced',onAbort,{once:true})
    signal.addEventListener('abort',onAbort,{once:true})
    try {
      active.frame.postMessage({type:'japon-google-request',session:active.session,id,request},active.origin)
    } catch {
      finish('sign-in')
    }
  })
}

export function googleIsConnected() {
  return Boolean(connection?.frame)
}

export function googleError(error) {
  if (error.message === 'quota') return 'Se alcanzó el límite temporal de Google. Cambia a Local o vuelve a intentarlo cuando se renueve.'
  if (error.message === 'popup') return 'Permite abrir la ventana de Google y vuelve a intentarlo.'
  if (error.message === 'sign-in') return 'La pestaña de Google ya no respondió. Toca “Conectar Google” para renovar la conexión y vuelve a traducir.'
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

export function mountGoogleAccount(panel,signal) {
  const row = panel.querySelector('[data-google-account]')
  const status = row.querySelector('[data-google-identity]')
  const button = row.querySelector('button')
  function refresh() {
    const saved = rememberedAccount()
    status.textContent = connection?.frame ?
      `${connection.email || 'Cuenta de Google'} · sesión activa` : saved ?
      `${saved} · cuenta guardada; conecta Google para esta sesión` : 'Cuenta de Google sin conectar'
    button.textContent = connection?.frame ? 'Cambiar cuenta' : 'Conectar Google'
  }
  button.addEventListener('click',() => {
    try {openGoogle(Boolean(connection?.frame),!connection?.frame)}
    catch (error) {status.textContent=googleError(error)}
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

export function connectionMode(panel, feature, signal, onMode, initialMode) {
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
  choose(initialMode ?? (preferred === 'local' ? 'local' : 'online'))
}
