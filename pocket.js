const databaseName = 'japon-2027-archivos-privados'
const storeName = 'archivos'
const ticketLimit = 15 * 1000000

function openDatabase() {
  return new Promise((resolve,reject) => {
    if (!window.indexedDB) { reject(new Error('Almacenamiento no disponible')); return }
    const request = indexedDB.open(databaseName,1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName,{keyPath:'id'}).createIndex('day','dayId')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('No se pudo abrir el almacenamiento'))
  })
}

function task(db, mode, action) {
  return new Promise((resolve,reject) => {
    const transaction = db.transaction(storeName,mode)
    const request = action(transaction.objectStore(storeName))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error('Operación no disponible'))
    transaction.onerror = () => reject(transaction.error ?? request.error)
  })
}

async function validTicket(file) {
  if (!(file instanceof Blob) || !file.size) throw Error('Selecciona una entrada o captura para guardar.')
  if (file.size > ticketLimit) throw Error('El archivo debe pesar hasta 15 MB.')
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const tag = start => String.fromCharCode(...bytes.slice(start,start+4))
  const type = tag(0)==='%PDF' ? 'application/pdf'
    : bytes[0]===0x89 && tag(1).slice(0,3)==='PNG' ? 'image/png'
    : bytes[0]===0xff && bytes[1]===0xd8 ? 'image/jpeg'
    : tag(0)==='RIFF' && tag(8)==='WEBP' ? 'image/webp' : ''
  if (!type) throw Error('Elige una captura PNG, JPG, WebP o un archivo PDF.')
  return {buffer:await file.arrayBuffer(),mediaType:type}
}

export async function showDayTickets(link, dayId) {
  let db
  try {
    db = await openDatabase()
    const count = await task(db,'readonly',store => store.index('day').count(dayId))
    if (link.isConnected && count > 0) {
      link.textContent = count === 1 ? '1 entrada guardada' : count + ' entradas guardadas'
      link.hidden = false
    }
  } catch {
    // The itinerary remains available when the browser has disabled private storage.
  } finally {db?.close()}
}

export function renderPocket(id) {
  const tickets = id !== 'direcciones'
  return `<div class="wrap tools-page pocket-page">
  <header class="page-head"><p class="kicker">Herramientas del viaje</p><h1>Entradas y direcciones</h1>
    <p class="muted">Se guardan de forma privada en este dispositivo y se pueden abrir sin señal.</p></header>
  <nav class="tabs pocket-tabs" aria-label="Qué quieres tener a mano">
    <a class="btn tab" href="#a-mano/entradas" ${tickets ? 'aria-current="page"' : ''}>Entradas</a>
    <a class="btn tab" href="#a-mano/direcciones" ${tickets ? '' : 'aria-current="page"'}>Direcciones</a>
  </nav>
  <div class="pocket-content">
    <details class="drawer" id="pocket-add">
      <summary>${tickets ? 'Guardar entrada' : 'Guardar dirección'}</summary>
      <form id="pocket-form">
        <label class="field">Nombre <input name="title" maxlength="80" required placeholder="${tickets ? 'Ej. DisneySea' : 'Ej. Alojamiento en Kioto'}"></label>
      ${tickets ? `<label class="field">Archivo <input name="ticket" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></label>
        <label class="field">Día del itinerario <select name="dayId"><option value="">Sin asociar</option></select></label>
        <p class="small muted">Guarda una captura legible del QR o un PDF. Hasta 15 MB por archivo.</p>`
        : `<label class="field">Dirección para mostrar <textarea name="address" rows="3" maxlength="360" required placeholder="Pega aquí la dirección en japonés"></textarea></label>
           <label class="field">Nota opcional <input name="note" maxlength="160" placeholder="Ej. salida de metro o referencia"></label>`}
        <div class="actions"><button class="btn primary-button" type="submit" disabled>Guardar</button>
        <button class="btn" type="button" id="pocket-cancel" hidden>Cancelar edición</button></div>
      </form>
    </details>
    <p class="small muted" id="pocket-status" role="status" aria-live="polite"></p>
    <div id="pocket-list" class="grid" aria-label="${tickets ? 'Entradas guardadas' : 'Direcciones guardadas'}"></div>
  </div>
  <dialog id="pocket-preview" aria-labelledby="pocket-preview-title"><div class="dialog-head">
    <h2 id="pocket-preview-title"></h2><form method="dialog"><button class="btn close" aria-label="Cerrar vista" autofocus>×</button></form>
    </div><div class="dialog-body" id="pocket-preview-body"></div>
  </dialog></div>`
}

const element = (tag, text, className) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.textContent = text
  return node
}

export function mountPocket(panel, view, filter, days, dayText) {
  const tickets = view !== 'direcciones'
  const form = panel.querySelector('#pocket-form')
  const submit = form.querySelector('[type=submit]')
  const add = panel.querySelector('#pocket-add')
  const list = panel.querySelector('#pocket-list')
  const status = panel.querySelector('#pocket-status')
  const preview = panel.querySelector('#pocket-preview')
  const previewBody = panel.querySelector('#pocket-preview-body')
  const cancel = panel.querySelector('#pocket-cancel')
  const day = days.find(d => d.id === filter)
  const index = new Map(days.map(d => [d.id,dayText(d)+' · '+d.title]))
  const setStatus = text => { status.textContent = text }
  let db, closed = false, previewUrl, editing, working = false

  if (tickets) {
    const daySelect = form.elements.namedItem('dayId')
    for (const [key,label] of index) daySelect.add(new Option(label,key))
    if (day) daySelect.value = day.id
  }

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    previewUrl = undefined
    previewBody.replaceChildren()
  }
  preview.addEventListener('close',clearPreview)

  function show(entry) {
    clearPreview()
    panel.querySelector('#pocket-preview-title').textContent = entry.title
    if (tickets) {
      const file = entry.file ?? new Blob([entry.buffer],{type:entry.mediaType})
      previewUrl = URL.createObjectURL(file)
      if (file.type === 'application/pdf') {
        const frame = document.createElement('iframe')
        frame.src = previewUrl
        frame.title = 'Vista previa del PDF'
        frame.className = 'pocket-pdf'
        previewBody.append(frame)
        const open = element('a','Abrir PDF','btn primary-button')
        open.href = previewUrl
        open.target = '_blank'
        open.rel = 'noopener'
        previewBody.append(open)
      } else {
        const image = document.createElement('img')
        image.src = previewUrl
        image.alt = 'Entrada guardada de ' + entry.title
        image.className = 'pocket-ticket'
        previewBody.append(image)
      }
    } else {
      const address = element('p',entry.address,'pocket-address')
      address.lang = 'ja'
      previewBody.append(address)
      if (entry.note) previewBody.append(element('p',entry.note,'small muted'))
      const feedback = element('p','','small muted')
      feedback.setAttribute('role','status')
      const copy = element('button','Copiar dirección','btn')
      copy.type = 'button'
      copy.addEventListener('click',async () => {
        try {
          await navigator.clipboard.writeText(entry.address)
          feedback.textContent = 'Dirección copiada.'
        } catch {feedback.textContent = 'Mantén presionado el texto para copiarlo.'}
      })
      previewBody.append(copy,feedback)
    }
    preview.showModal()
  }

  function resetForm() {
    editing = undefined
    form.reset()
    if (tickets && day) form.elements.namedItem('dayId').value = day.id
    cancel.hidden = true
  }

  async function refresh() {
    const entries = await task(db,'readonly',store => day && tickets ? store.index('day').getAll(day.id) : store.getAll())
    if (closed) return
    list.replaceChildren()
    if (day && tickets) {
      const row = element('div','','actions')
      const all = element('a','Todas las entradas','btn')
      all.href = '#a-mano/entradas'
      row.append(element('strong',index.get(day.id)),all)
      list.append(row)
    }
    const items = entries.filter(entry => entry.kind === (tickets ? 'ticket' : 'address')).sort((a,b) => b.created - a.created)
    if (!items.length) {
      list.append(element('p',tickets ? 'Todavía no hay entradas guardadas aquí.' : 'Todavía no hay direcciones guardadas.','muted small'))
      return
    }
    for (const entry of items) {
      const article = element('article','','card pocket-item')
      article.append(element('h3',entry.title))
      if (tickets && index.has(entry.dayId) && !day) article.append(element('p',index.get(entry.dayId),'small muted'))
      if (!tickets) article.append(element('p',entry.address,'small pocket-snippet'))
      const actions = element('div','','actions')
      const open = element('button',tickets ? 'Ver entrada' : 'Mostrar dirección','btn primary-button')
      open.type = 'button'
      open.addEventListener('click',()=>show(entry))
      actions.append(open)
      if (!tickets) {
        const edit = element('button','Editar','btn')
        edit.type = 'button'
        edit.addEventListener('click',()=>{
          if (working) return
          editing = entry
          add.open = true
          cancel.hidden = false
          for (const name of ['title','address','note']) form.elements.namedItem(name).value = entry[name] ?? ''
          form.elements.namedItem('title').focus()
        })
        actions.append(edit)
      }
      const remove = element('button','Quitar','btn')
      remove.type = 'button'
      remove.addEventListener('click',async () => {
        if (working || !window.confirm('¿Quitar de este dispositivo «' + entry.title + '»?')) return
        remove.disabled = true
        try {
          await task(db,'readwrite',store => store.delete(entry.id))
          if (editing?.id === entry.id) resetForm()
          await refresh()
          setStatus('Quitado de este dispositivo.')
        } catch {setStatus('No se pudo quitar.');remove.disabled = false}
      })
      actions.append(remove)
      article.append(actions)
      list.append(article)
    }
  }

  cancel.addEventListener('click',resetForm)
  form.addEventListener('submit',async event => {
    event.preventDefault()
    if (!db || working) return
    working = true
    submit.disabled = true
    setStatus('')
    try {
      const data = new FormData(form)
      const title = data.get('title').trim()
      if (!title) throw Error('Escribe un nombre para encontrarlo después.')
      const entry = {id:editing?.id ?? crypto.randomUUID(),title,created:editing?.created ?? Date.now()}
      if (tickets) {
        const file = await validTicket(form.elements.namedItem('ticket').files[0])
        const dayId = data.get('dayId')
        Object.assign(entry,file,{kind:'ticket',dayId:index.has(dayId) ? dayId : ''})
      } else {
        const address = data.get('address').trim()
        if (!address) throw Error('Escribe una dirección para mostrar.')
        Object.assign(entry,{kind:'address',address,note:data.get('note').trim()})
      }
      if (closed) return
      await task(db,'readwrite',store => store.put(entry))
      resetForm()
      add.open = false
      await refresh()
      setStatus('Guardado en este dispositivo.')
    } catch (error) {
      setStatus(error.name === 'QuotaExceededError' ? 'Falta espacio para guardar el archivo.' :
        error.name === 'Error' ? error.message : 'No se pudo guardar en este dispositivo.')
    } finally {working = false;submit.disabled = false}
  })

  openDatabase().then(async database => {
    db = database
    if (closed) {db.close();return}
    await refresh()
    submit.disabled = false
  }).catch(()=> {if (!closed) setStatus('El almacenamiento de entradas y direcciones no está disponible en este navegador.')})
  return () => {
    closed = true
    if (preview.open) preview.close()
    clearPreview()
    db?.close()
  }
}
