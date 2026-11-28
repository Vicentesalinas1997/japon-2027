import { deletePackage, megabytes, optionalCache, packageStatus, readPackageFile, savePackage } from './tool-storage.js'
import { connectionButtons, connectionMode, consultGoogle, googleAccountRow, googleError, googleIsConnected, mountGoogleAccount } from './google-online.js'

const languageNames = {es:'español', ja:'japonés'}
const routes = {es:['es-en','en-ja'], ja:['ja-en','en-es']}
let speechInstance

export function speakLocally(text, lang, hint) {
  const speech = window.speechSynthesis
  if (!speech || !window.SpeechSynthesisUtterance) {
    hint.textContent = 'Este navegador no ofrece lectura en voz alta. Puedes copiar o mostrar la traducción.'
    return
  }
  const voice = speech.getVoices().find(candidate => candidate.lang.split('-')[0].toLowerCase() === lang)
  speech.cancel()
  speechInstance = new SpeechSynthesisUtterance(text)
  // iOS may not expose its voices until after the first user gesture. Setting
  // the language and leaving voice unset lets the system choose its own voice.
  if (voice) speechInstance.voice = voice
  speechInstance.lang = voice?.lang || (lang === 'ja' ? 'ja-JP' : 'es-ES')
  speechInstance.rate = 0.88
  speechInstance.onstart = () => { hint.textContent = `Reproduciendo en ${languageNames[lang]}…` }
  speechInstance.onend = () => { hint.textContent = '' }
  speechInstance.onerror = event => {
    if (!['canceled','interrupted'].includes(event.error)) hint.textContent = 'No se pudo iniciar la voz. Sube el volumen y revisa que el iPhone no esté en silencio.'
  }
  hint.textContent = 'Iniciando la voz del dispositivo…'
  try {
    speech.speak(speechInstance)
    if (speech.paused) speech.resume()
  } catch {
    hint.textContent = 'No se pudo iniciar la voz. Prueba otra vez después de tocar Reproducir voz.'
  }
}

function translationWorker() {
  const worker = new Worker(new URL('./vendor/bergamot/worker.js', import.meta.url))
  let current, counter = 0
  const finish = (callback,arg) => {
    if (!current) return
    const complete = current[callback]
    clearTimeout(current.timeout)
    current = undefined
    complete(arg)
  }
  worker.onmessage = ({data}) => {
    if (data.id !== current?.id) return
    if (data.error) finish('reject', new Error(data.error.message))
    else finish('resolve', data.result)
  }
  worker.onerror = error => finish('reject',new Error(error.message || 'Falló el motor de traducción'))
  return {
    call(name, args, transfer = []) {
      return new Promise((resolve,reject) => {
        const id = ++counter
        const timeout = setTimeout(() => {
          finish('reject', new Error('El motor tardó demasiado en responder'))
          worker.terminate()
        },90000)
        current = {id,resolve,reject,timeout}
        worker.postMessage({id,name,args},transfer)
      })
    },
    close() {
      finish('reject',new DOMException('Operación cancelada','AbortError'))
      worker.terminate()
    }
  }
}

export function renderTranslation(phraseCount) {
  return `<div class="wrap tools-page"><header class="page-head">
    <p class="kicker">Español y japonés</p><h1>Traductor</h1>
    <p class="muted">Español y japonés, con y sin señal.</p>
  </header>
  <section class="card translate-card">
    ${connectionButtons()}
    ${googleAccountRow()}
    <label class="field">Idioma de entrada<select id="translate-language">
      <option value="es">Español → japonés</option><option value="ja">Japonés → español</option>
    </select></label>
    <p class="small muted" id="translate-status" role="status">Comprobando los archivos de traducción…</p>
    <progress id="translate-progress" aria-label="Descarga de idiomas" hidden></progress>
    <div class="actions" id="translate-download-row" hidden>
      <button type="button" class="btn" id="translate-download" disabled>Descargar para usar sin señal</button>
      <button type="button" class="btn" id="translate-delete" hidden>Quitar descarga</button></div>
    <form id="translate-form">
      <label class="field">Texto a traducir<textarea id="translate-input" lang="es" maxlength="500" rows="4" placeholder="Ej. ¿Tiene una mesa para seis?" required></textarea>
        <span class="small muted translate-dictation-help" id="translate-dictation-status" role="status">Puedes dictar una frase, corregir el texto y luego traducirlo.</span></label>
      <div class="actions"><button class="btn primary-button" id="translate-submit" type="submit" disabled>Traducir</button>
        <button class="btn" id="translate-dictate" type="button" aria-pressed="false">🎙 Dictar</button>
        <a class="btn" id="translate-online" href="https://translate.google.com/?sl=es&amp;tl=ja&amp;op=translate" target="_blank" rel="noopener noreferrer">Abrir en Google Traductor ↗</a></div>
    </form>
    <div class="translation-result" id="translation-result" hidden>
      <p class="kicker">Traducción</p><output id="translate-output" aria-live="polite"></output>
      <div class="actions"><button type="button" class="btn" id="translate-listen">🔊 Reproducir voz</button></div>
      <p id="translate-voice" class="small muted" role="status"></p>
    </div>
  </section>
  <details class="drawer translation-phrases"><summary>${phraseCount} frases de viaje</summary><div class="grid">
    <label class="field">Buscar una frase <input type="search" id="phrase-search" placeholder="Ej. cuenta, estación o seis"></label>
    <div id="phrase-list" class="grid" aria-live="polite"></div>
  </div></details></div>`
}

export function mountTranslation(panel, phrases, initialMode) {
  const $ = id => panel.querySelector('#'+id)
  const state = $('translate-status'), meter = $('translate-progress'), input = $('translate-input')
  const lang = $('translate-language'), download = $('translate-download'), submit = $('translate-submit')
  const dictate = $('translate-dictate'), dictationStatus = $('translate-dictation-status')
  const remove = $('translate-delete')
  const output = $('translate-output'), result = $('translation-result')
  const controller = new AbortController()
  const account = mountGoogleAccount(panel,controller.signal)
  let cache, catalog, currentWorker, loadedDirection, mode, onlineRequest, busy = false, installed = false
  let localNotice = 'Comprobando los idiomas guardados…'
  let recognition, recognizing = false, dictatedBase = '', hadDictationResult = false, dictationFailed = false, recognitionRetries = 0
  const direction = () => lang.value
  const models = () => routes[direction()].map(pair => catalog.models[pair])
  const files = () => [...catalog.runtime,...models().flatMap(model => model.files)]
  const total = () => files().reduce((n,file) => n+file.bytes,0)
  const targetLang = () => direction() === 'es' ? 'ja' : 'es'

  function updateGoogleLink() {
    const url = new URL('https://translate.google.com/')
    url.search = new URLSearchParams({sl:direction(),tl:targetLang(),text:input.value.trim(),op:'translate'})
    $('translate-online').href = url.href
  }
  input.addEventListener('input',updateGoogleLink)

  function stopDictation(abort = false) {
    if (!recognition) return
    recognizing = false
    try { abort ? recognition.abort() : recognition.stop() } catch {}
    dictate.textContent = '🎙 Dictar'
    dictate.setAttribute('aria-pressed','false')
  }
  dictate.addEventListener('click',() => {
    if (recognizing) {
      stopDictation()
      dictationStatus.textContent = input.value.trim() ? 'Dictado listo. Corrige el texto si quieres y toca Traducir.' : 'Dictado detenido. Puedes escribir o volver a tocar Dictar.'
      return
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      dictationStatus.textContent = 'Este navegador no permite dictar aquí. En iPhone, toca el cuadro y usa el micrófono del teclado.'
      input.focus()
      return
    }
    recognition = new SpeechRecognition()
    recognition.lang = direction() === 'es' ? 'es-CL' : 'ja-JP'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    dictatedBase = input.value.trim()
    hadDictationResult = false
    dictationFailed = false
    recognitionRetries = 0
    recognizing = true
    dictate.textContent = '■ Detener'
    dictate.setAttribute('aria-pressed','true')
    dictationStatus.textContent = 'Te escucho… Puedes editar el texto antes de traducirlo.'
    recognition.onresult = event => {
      hadDictationResult = true
      recognitionRetries = 0
      let transcript = ''
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript
      input.value = [dictatedBase,transcript.trim()].filter(Boolean).join(dictatedBase ? ' ' : '')
      updateGoogleLink()
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    recognition.onerror = event => {
      const messages = {
        'not-allowed':'Permite el micrófono para esta página y vuelve a tocar Dictar.',
        'service-not-allowed':'El servicio de reconocimiento está desactivado. En iPhone, revisa que Siri esté activado o usa el micrófono del teclado.',
        'no-speech':'No alcancé a oír una frase; sigo escuchando. Toca Detener cuando termines.',
        'audio-capture':'No encontré un micrófono disponible. Puedes usar el micrófono del teclado.',
        'network':'El dictado necesita que el servicio de voz esté disponible. Revisa la conexión o usa el micrófono del teclado.'
      }
      dictationStatus.textContent = messages[event.error] || 'No pude reconocer la voz. Puedes corregir el texto o usar el micrófono del teclado.'
      if (event.error === 'network') {
        recognitionRetries++
        if (recognitionRetries <= 4) {
          dictationStatus.textContent = `El servicio de voz no respondió; reintentando (${recognitionRetries}/4)…`
        } else {
          dictationFailed = true
          recognizing = false
          dictate.textContent = '🎙 Dictar'
          dictate.setAttribute('aria-pressed','false')
          dictationStatus.textContent = 'El servicio de voz no respondió. Revisa la conexión o usa el micrófono del teclado.'
        }
      }
      if (['not-allowed','service-not-allowed','audio-capture'].includes(event.error)) {
        dictationFailed = true
        recognizing = false
        dictate.textContent = '🎙 Dictar'
        dictate.setAttribute('aria-pressed','false')
      }
    }
    recognition.onend = () => {
      if (recognizing && !controller.signal.aborted) {
        dictationStatus.textContent = 'Sigo escuchando… Toca Detener cuando termines.'
        const retryDelay = recognitionRetries ? Math.min(1000 * 2 ** (recognitionRetries - 1),8000) : 350
        setTimeout(() => {
          if (recognizing && !controller.signal.aborted) {
            try { recognition.start() }
            catch {
              recognizing = false
              dictate.textContent = '🎙 Dictar'
              dictate.setAttribute('aria-pressed','false')
              dictationStatus.textContent = 'El reconocimiento se detuvo. Corrige el texto o vuelve a tocar Dictar.'
            }
          }
        },retryDelay)
        return
      }
      recognizing = false
      dictate.textContent = '🎙 Dictar'
      dictate.setAttribute('aria-pressed','false')
      if (hadDictationResult && !dictationFailed) dictationStatus.textContent = 'Dictado listo. Corrige el texto si quieres y toca Traducir.'
    }
    try { recognition.start() }
    catch {
      recognizing = false
      dictate.textContent = '🎙 Dictar'
      dictate.setAttribute('aria-pressed','false')
      dictationStatus.textContent = 'No se pudo iniciar el micrófono. Inténtalo otra vez o usa el micrófono del teclado.'
    }
  },{signal:controller.signal})

  function updateButtons() {
    download.disabled = !catalog || busy || installed || !navigator.onLine
    remove.disabled = busy
    submit.disabled = busy
    lang.disabled = busy
  }

  function localStatus(message) {
    localNotice = message
    if (mode === 'local') state.textContent = message
  }

  connectionMode(panel,'traductor',controller.signal,next => {
    if (mode !== next) {
      onlineRequest?.abort()
      onlineRequest = undefined
      if (busy) busy = false
      result.hidden = true
    }
    mode = next
    const local = mode === 'local'
    account.hidden = local
    $('translate-download-row').hidden = !local
    $('translate-online').hidden = local
    state.textContent = local ? localNotice : 'Al traducir se envía el texto a Google. La cuenta elegida se recordará en este dispositivo.'
    updateButtons()
  },initialMode)

  async function refresh() {
    if (!catalog || controller.signal.aborted) return
    const observed = direction()
    const bytes = total()
    const saved = await packageStatus(cache,files())
    if (observed !== direction() || controller.signal.aborted) return
    installed = saved === bytes
    const modelBytes = await packageStatus(cache,models().flatMap(model=>model.files))
    if (observed !== direction() || controller.signal.aborted) return
    remove.hidden = !modelBytes
    download.textContent = installed ? 'Idiomas guardados' : `Descargar este sentido · ${megabytes(bytes)}`
    localStatus(installed ? 'Listo para traducir sin señal.' : 'Descarga los idiomas de este sentido con conexión. Las frases guardadas ya funcionan.')
    updateButtons()
  }

  async function init() {
    try {
      const response = await fetch('./data/translator.json', {signal:controller.signal})
      if (!response.ok) throw new Error('Catálogo no disponible')
      const data = await response.json()
      cache = await optionalCache()
      catalog = data
      await refresh()
    } catch {
      if (!controller.signal.aborted) {
        localStatus('No se pudo preparar la descarga. Las frases guardadas siguen disponibles.')
        updateButtons()
      }
    }
  }

  download.addEventListener('click',async () => {
    if (!catalog || busy) return
    busy = true
    updateButtons()
    meter.hidden = false
    meter.max = total()
    meter.value = 0
    localStatus('Descargando los idiomas…')
    try {
      await savePackage(cache,files(),controller.signal,(loaded,size)=>{
        meter.value = loaded
        localStatus(`${megabytes(loaded)} de ${megabytes(size)} guardados.`)
      })
      busy = false
      await refresh()
    } catch (error) {
      if (!controller.signal.aborted) {
        busy = false
        localStatus('La descarga quedó incompleta. Vuelve a intentarlo con Wi-Fi y espacio disponible.')
        updateButtons()
      }
    } finally { meter.hidden = true }
  })

  remove.addEventListener('click',async () => {
    if (!catalog || busy || !window.confirm('¿Quitar esta descarga de idiomas de este dispositivo?')) return
    busy = true
    updateButtons()
    currentWorker?.close()
    currentWorker = undefined
    loadedDirection = undefined
    result.hidden = true
    try {
      const otherDirection = targetLang()
      const other = routes[otherDirection].flatMap(pair=>catalog.models[pair].files)
      const otherPaths = new Set(other.map(file=>file.path ?? file.url))
      const keepRuntime = await packageStatus(cache,other) > 0
      const runtimePaths = new Set(catalog.runtime.map(file=>file.path ?? file.url))
      await deletePackage(cache,files().filter(file=>{
        const path = file.path ?? file.url
        return !otherPaths.has(path) && (!keepRuntime || !runtimePaths.has(path))
      }))
      await refresh()
    } catch {localStatus('No se pudo quitar la descarga. Intenta de nuevo.')}
    finally {busy = false;updateButtons()}
  })

  lang.addEventListener('change',() => {
    updateGoogleLink()
    input.lang = direction() === 'es' ? 'es' : 'ja'
    currentWorker?.close()
    currentWorker = undefined
    loadedDirection = undefined
    installed = false
    result.hidden = true
    input.placeholder = direction() === 'es' ? 'Ej. ¿Tiene una mesa para seis?' : '例：駅はどこですか？'
    refresh().catch(()=>localStatus('No se pudo comprobar la descarga.'))
  })

  function showTranslation(text) {
    output.textContent = text
    output.lang = targetLang()
    result.hidden = false
    $('translate-voice').textContent = ''
  }

  async function translateOnline(text) {
    if (!googleIsConnected()) {
      state.textContent = 'Conecta Google con el botón de arriba y vuelve a tocar Traducir. Una cuenta guardada no siempre significa que la sesión siga abierta.'
      return
    }
    const request = new AbortController()
    onlineRequest = request
    let timedOut = false
    const timeout = setTimeout(() => { timedOut = true; request.abort() },45000)
    busy = true
    updateButtons()
    result.hidden = true
    state.textContent = 'Consultando a Google con la cuenta guardada…'
    try {
      const reply = await consultGoogle({action:'translate',from:direction(),text},request.signal)
      if (request.signal.aborted) return
      if (typeof reply.text !== 'string' || !reply.text.trim()) throw Error('unavailable')
      showTranslation(reply.text)
      state.textContent = 'Traducción de Google.'
    } catch (error) {
      if (timedOut) state.textContent = 'Google tardó más de 45 segundos. La consulta se canceló y ya puedes volver a intentarlo. Si sigue fallando, revisa la pestaña de Google o cambia a Local.'
      else if (!request.signal.aborted) state.textContent = googleError(error) || 'Google no respondió. Prueba de nuevo, abre Google Traductor o cambia a Local.'
    } finally {
      clearTimeout(timeout)
      if (onlineRequest === request) {
        onlineRequest = undefined
        busy = false
        updateButtons()
      }
    }
  }

  $('translate-form').addEventListener('submit',async event=>{
    event.preventDefault()
    if (busy) return
    const text = input.value.trim()
    if (!text) return
    if (mode === 'online') { await translateOnline(text); return }
    const source = direction() === 'es' ? 1 : 2
    const exact = phrases.find(phrase => comparable(phrase[source]) === comparable(text))
    if (!exact && !installed) {
      localStatus('Descarga este sentido para traducir texto libre. Puedes usar las frases guardadas mientras tanto.')
      return
    }
    busy = true
    updateButtons()
    result.hidden = true
    try {
      let translated = exact?.[source === 1 ? 2 : 1]
      if (!translated) {
        localStatus('Traduciendo en este teléfono…')
        if (loadedDirection !== direction()) {
          currentWorker?.close()
          currentWorker = translationWorker()
          const raw = await Promise.all(catalog.runtime.map(async file=>(await readPackageFile(cache,file)).blob()))
          const wasm = await new Blob(raw).arrayBuffer()
          const runtimePath = new URL('./vendor/bergamot/',import.meta.url).href
          await currentWorker.call('init',{runtimePath,wasm},[wasm])
          for (const model of models()) {
            const buffers = await Promise.all(model.files.map(async file=>(await readPackageFile(cache,file)).arrayBuffer()))
            const [weights,lex,...vocabs] = buffers
            await currentWorker.call('loadModel',{key:model.pair,modelName:model.files[0].url.split('/').at(-1),model:weights,lex,vocabs},buffers)
          }
          loadedDirection = direction()
        }
        ;[translated] = await currentWorker.call('translate',{route:routes[direction()],texts:[text],html:false})
      }
      if (mode === 'local') showTranslation(translated)
      localStatus(installed ? 'Listo para traducir sin señal.' : 'Frase encontrada en las frases guardadas.')
    } catch (error) {
      currentWorker?.close()
      currentWorker = undefined
      loadedDirection = undefined
      if (!controller.signal.aborted) localStatus('El navegador no pudo traducir el texto. Prueba una frase más corta o usa las frases guardadas.')
    } finally {
      busy = false
      updateButtons()
    }
  })
  $('translate-listen').addEventListener('click',()=>speakLocally(output.textContent,targetLang(),$('translate-voice')))
  init()
  return () => {stopDictation(true);controller.abort();onlineRequest?.abort();currentWorker?.close();window.speechSynthesis?.cancel()}
}

function comparable(text) {
  return text.normalize('NFKC').toLocaleLowerCase('es-CL').replace(/[¿?¡!。]/g,'').trim()
}
