const endpoint = 'https://script.google.com/macros/s/AKfycbxSl5YNoYgjhfBPQW43PgmiLPka9LnBVaUJ4HPNwCFoD7j-C9zLHCQ8TDlMAKctEPaREw/exec'

let connection
const pending = new Map()

function openGoogle() {
  if (connection && !connection.popup.closed) {
    if (!connection.frame) connection.popup.focus()
    return connection
  }
  const session = crypto.randomUUID()
  const url = new URL(endpoint)
  url.search = new URLSearchParams({session,origin:location.origin})
  const popup = window.open(url.href,'japon-google','popup,width=450,height=640')
  if (!popup) throw Error('popup')
  connection = {popup,session,ready:new EventTarget(),frame:null,origin:null}
  return connection
}

window.addEventListener('message',event => {
  const {data,source,origin} = event
  if (!connection || !data || data.session !== connection.session) return
  if (source?.top !== connection.popup || !/^https:\/\/(?:[a-z0-9-]+\.)*googleusercontent\.com$/.test(origin)) return
  if (data.type === 'japon-google-ready') {
    connection.frame = source
    connection.origin = origin
    connection.ready.dispatchEvent(new Event('connected'))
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
      signal.removeEventListener('abort',onAbort)
      if (error) reject(error)
      else resolve()
    }
    const onConnected = () => finish()
    const onAbort = () => finish(Error('cancelled'))
    const interval = setInterval(() => {if (active.popup.closed) finish(Error('sign-in'))},500)
    const timeout = setTimeout(() => finish(Error('sign-in')),120000)
    if (signal.aborted) {onAbort();return}
    active.ready.addEventListener('connected',onConnected,{once:true})
    signal.addEventListener('abort',onAbort,{once:true})
  })
}

export async function consultGoogle(request, signal) {
  const active = openGoogle()
  await waitForGoogle(active,signal)
  if (signal.aborted) throw Error('cancelled')
  return new Promise((resolve,reject) => {
    const id = crypto.randomUUID()
    function finish(error,result) {
      pending.delete(id)
      clearTimeout(timeout)
      signal.removeEventListener('abort',onAbort)
      if (error) reject(Error(error))
      else resolve(result)
    }
    const onAbort = () => finish('cancelled')
    const timeout = setTimeout(() => finish('unavailable'),25000)
    pending.set(id,result => finish(result?.error,result))
    signal.addEventListener('abort',onAbort,{once:true})
    active.frame.postMessage({type:'japon-google-request',session:active.session,id,request},active.origin)
  })
}

export function googleError(error) {
  if (error.message === 'quota') return 'Se alcanzó el límite temporal de Google. Cambia a Local o vuelve a intentarlo cuando se renueve.'
  if (error.message === 'popup') return 'Permite abrir la ventana de Google y vuelve a intentarlo.'
  if (error.message === 'sign-in') return 'Inicia sesión en la ventana de Google. Si la cerraste, vuelve a tocar el botón de consulta.'
  return ''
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
