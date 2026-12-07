(() => {
  const body = document.body
  if (body.dataset.mapNavigation === 'ready') return
  body.dataset.mapNavigation = 'ready'
  body.classList.add('map-nav-enabled')

  const page = location.pathname.split('/').pop() || ''
  const isTokyo = page === 'tokio.html' && typeof window.setTokyoPhase === 'function'
  const city = page === 'tokio.html' ? 'Tokio' : page === 'kioto.html' ? 'Kioto' : 'Osaka y alrededores'
  const motif = page === 'tokio.html' ? '🗼' : page === 'kioto.html' ? '⛩️' : '🏯'
  const shade = document.createElement('div')
  shade.className = 'map-nav-shade'
  shade.setAttribute('aria-hidden', 'true')

  const edge = document.createElement('aside')
  edge.className = 'map-edge'
  edge.setAttribute('aria-label', `Navegación del mapa de ${city}`)
  edge.innerHTML = `
    <button class="map-nav-toggle" type="button" aria-expanded="false" aria-controls="map-day-panel">
      <span aria-hidden="true">☰</span><b>Días</b>
    </button>
    <section class="map-edge-panel" id="map-day-panel" aria-label="Itinerario por días">
      <header class="map-edge-head">
        <div><p>${motif} ${city} · Japón 2027</p><h2>Días del viaje</h2></div>
        <button class="map-edge-close" type="button" aria-label="Cerrar menú">×</button>
      </header>
      <p class="map-edge-help">Elige un día para enfocar la ruta y ver el plan.</p>
      <div class="map-phase-slot"></div>
      <nav class="map-day-list" aria-label="Elegir día"></nav>
      <details class="map-extras"><summary>Extras y ampliaciones</summary><div class="map-extra-list"></div></details>
    </section>`
  body.append(shade, edge)

  const toggle = edge.querySelector('.map-nav-toggle')
  const list = edge.querySelector('.map-day-list')
  const extraList = edge.querySelector('.map-extra-list')
  const phaseSlot = edge.querySelector('.map-phase-slot')
  const jump = document.querySelector('#day-choice')
  let days = []
  let places = []
  let activeDay = ''

  function setOpen(value) {
    edge.classList.toggle('is-open', value)
    body.classList.toggle('map-nav-open', value)
    shade.classList.toggle('is-visible', value)
    toggle.setAttribute('aria-expanded', String(value))
    shade.setAttribute('aria-hidden', String(!value))
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
    setTimeout(() => window.dispatchEvent(new Event('resize')), 320)
  }
  toggle.addEventListener('click', () => setOpen(!edge.classList.contains('is-open')))
  edge.querySelector('.map-edge-close').addEventListener('click', () => setOpen(false))
  shade.addEventListener('click', () => setOpen(false))
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setOpen(false) })

  const numberOf = day => Number(day.label?.match(/\d+/)?.[0] || day.id?.match(/(\d+)$/)?.[1] || 0)
  const dayTones = ['#a63059', '#16685c', '#235d8b', '#8b4e9e', '#a86a32']
  const dateText = day => day.date
    ? new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day.date}T12:00:00Z`))
    : day.label || 'Fecha por confirmar'
  function dayIcon(title = '') {
    if (/fuji|kawaguchi/i.test(title)) return '🗻'
    if (/disney|universal|warner|parque temático/i.test(title)) return '🎡'
    if (/arte|museo|ghibli/i.test(title)) return '🎨'
    if (/templo|santuario|kioto/i.test(title)) return '⛩️'
    if (/ueno|jardín|parque|minoh|nara/i.test(title)) return '🌸'
    if (/mercado|tsukiji|nishiki|comida/i.test(title)) return '🍣'
    if (/compras|akihabara|ikebukuro/i.test(title)) return '🛍️'
    if (/shinjuku|noche|bares/i.test(title)) return '🏮'
    return motif
  }
  function mark(id) {
    activeDay = String(id || '')
    list.querySelectorAll('.map-day-card').forEach(card => card.setAttribute('aria-current', String(card.dataset.dayId === activeDay)))
  }
  function dayButton(day, index) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'map-day-card'
    button.dataset.dayId = day.id
    button.style.setProperty('--day-tone', dayTones[((day.number || index + 1) - 1) % dayTones.length])
    button.innerHTML = '<span class="map-day-num"></span><span class="map-day-copy"><strong></strong><small></small></span><span class="map-day-arrow" aria-hidden="true">›</span>'
    button.querySelector('.map-day-num').textContent = String(day.number || index + 1)
    button.querySelector('strong').textContent = `${dayIcon(day.title)} ${day.title}`
    const phase = isTokyo ? `Fase ${day.number <= 5 ? '1' : '2'}` : ''
    button.querySelector('small').textContent = [dateText(day), phase, day.summary].filter(Boolean).join(' · ')
    button.addEventListener('click', () => {
      mark(day.id)
      setOpen(false)
      setTimeout(day.activate, 320)
    })
    return button
  }
  function rebuildDays(sourceDays) {
    days = sourceDays
    list.replaceChildren(...days.map(dayButton))
    if (activeDay) mark(activeDay)
  }

  function activateTripDay(day) {
    const n = numberOf(day)
    if (isTokyo) {
      window.setTokyoPhase(n <= 5 ? '1' : '2', String(n))
      if (jump) jump.value = String(n)
      location.hash = `dia-${n}`
      return
    }
    const tripDayNumber = Number(day.id?.match(/(\d+)$/)?.[1] || 0)
    const sourceKeys = new Set([day.anchor, `d${tripDayNumber}`, `day${n}`, String(n)].filter(Boolean))
    const source = [...document.querySelectorAll('#days [data-day]')]
      .find(button => (button.title || '').includes(day.title) || sourceKeys.has(button.dataset.day))
    if (source) {
      source.click()
      if (day.anchor) location.hash = day.anchor
      return
    }
    const target = document.querySelector(`a.target.day[href="#${CSS.escape(day.anchor || `day${n}`)}"]`)
    if (target) target.click()
    else location.hash = (day.anchor || `day${n}`).replace(/^#/, '')
  }
  function fallbackDays() {
    if (jump) {
      return [...jump.options].filter(option => option.value !== 'all').map(option => ({
        id: `tokio-${option.value}`,
        number: Number(option.value),
        title: option.textContent.replace(/^Día\s*\d+\s*[·–-]\s*/i, ''),
        summary: 'Abrir el recorrido de este día',
        anchor: `dia-${option.value}`,
        activate: () => {
          jump.value = option.value
          jump.dispatchEvent(new Event('change', { bubbles: true }))
          location.hash = `dia-${option.value}`
        }
      }))
    }
    const source = [...document.querySelectorAll('#days [data-day]')]
    if (source.length) return source.map((button, index) => ({
      id: `day-${index + 1}`, number: index + 1,
      title: button.title || button.textContent.trim() || `Día ${index + 1}`,
      summary: 'Abrir el recorrido de este día', anchor: button.dataset.day,
      activate: () => button.click()
    }))
    return [...document.querySelectorAll('a.target.day')].map((target, index) => ({
      id: `day-${index + 1}`, number: index + 1,
      title: target.getAttribute('aria-label') || `Día ${index + 1}`,
      summary: 'Abrir el recorrido de este día',
      anchor: (target.getAttribute('href') || `#day${index + 1}`).slice(1),
      activate: () => target.click()
    }))
  }

  function addTokyoControls() {
    if (!isTokyo) return
    const bar = document.createElement('div')
    bar.className = 'map-phase-controls'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'Cambiar fase de Tokio')
    bar.innerHTML = '<span>Ver fase</span><button type="button" data-phase="1" aria-pressed="true">1 · Ene</button><button type="button" data-phase="2" aria-pressed="false">2 · Feb</button>'
    bar.addEventListener('click', event => {
      const button = event.target.closest('button[data-phase]')
      if (!button) return
      window.setTokyoPhase(button.dataset.phase, 'all')
    })
    phaseSlot.append(bar)
    document.addEventListener('tokyo-phase-change', event => {
      bar.querySelectorAll('button[data-phase]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.phase === event.detail.phase)))
    })
  }
  function openTokyoFuji() {
    setOpen(false)
    if (isTokyo) {
      setTimeout(() => {
        window.setTokyoPhase('2', '11')
        if (jump) jump.value = '11'
        mark('tokio-11')
        location.hash = 'dia-11'
      }, 320)
      return
    }
    const fuji = places.find(place => /fuji|kawaguchi/i.test(place.title))
    if (fuji) openPlace(fuji)
  }
  function openPlace(place) {
    const target = document.querySelector(`[data-place="${CSS.escape(place.id)}"]`)
      || [...document.querySelectorAll('.target.place')].find(item => item.getAttribute('aria-label') === place.title)
    if (target) target.click()
    else if (place.anchor) location.hash = place.anchor
  }
  function renderExtras() {
    extraList.replaceChildren()
    if (isTokyo) {
      const fuji = document.createElement('button')
      fuji.type = 'button'
      fuji.className = 'map-extra-card'
      fuji.innerHTML = '<span aria-hidden="true">🗻</span><span><b>Fuji y Kawaguchiko</b><small>Extra del día 11 · ruta sujeta al clima</small></span><span aria-hidden="true">↗</span>'
      fuji.addEventListener('click', openTokyoFuji)
      extraList.append(fuji)
    }
    places.filter(place => place.optional).forEach(place => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'map-extra-card'
      button.innerHTML = '<span class="map-extra-icon" aria-hidden="true"></span><span><b></b><small>Alternativa · abrir ficha del lugar</small></span><span aria-hidden="true">↗</span>'
      button.querySelector('.map-extra-icon').textContent = place.icon || '✦'
      button.querySelector('b').textContent = place.title
      button.addEventListener('click', () => { setOpen(false); setTimeout(() => openPlace(place), 320) })
      extraList.append(button)
    })
    if (!extraList.childElementCount) {
      const note = document.createElement('p')
      note.className = 'map-extras-empty'
      note.textContent = 'Aquí aparecerán las opciones adicionales de este mapa.'
      extraList.append(note)
    }
  }

  function clickMapControl(selector) {
    const control = document.querySelector(selector)
    if (control) control.click()
  }
  function addMapControls() {
    const controls = document.createElement('div')
    controls.className = 'map-bottom-controls'
    controls.setAttribute('role', 'group')
    controls.setAttribute('aria-label', 'Controles del mapa')
    controls.innerHTML = '<button type="button" data-control="out" aria-label="Alejar">−</button><button type="button" data-control="in" aria-label="Ampliar">+</button><button type="button" data-control="fit">Ver todo</button><button type="button" data-control="places">Lugares</button>'
    body.append(controls)
    controls.addEventListener('click', event => {
      const action = event.target.closest('button[data-control]')?.dataset.control
      if (action === 'in') clickMapControl('.gesture-controls [data-zoom="in"], .tools [data-action="zoom"][data-delta="1"]')
      if (action === 'out') clickMapControl('.gesture-controls [data-zoom="out"], .tools [data-action="zoom"][data-delta="-1"]')
      if (action === 'places') clickMapControl('.gesture-controls [data-places], .tools [data-action="places"]')
      if (action === 'fit') {
        if (isTokyo) window.setTokyoPhase(document.querySelector('.map-canvas')?.dataset.phase || '1', 'all')
        if (jump) { jump.value = 'all'; jump.dispatchEvent(new Event('change', { bubbles: true })) }
        clickMapControl('.gesture-controls [data-fit], .tools [data-action="fit"]')
        setOpen(false)
      }
    })
  }

  addTokyoControls()
  addMapControls()
  rebuildDays(fallbackDays())

  fetch(new URL('../data/trip.json', location.href), { cache: 'default' })
    .then(response => { if (!response.ok) throw Error('trip'); return response.json() })
    .then(trip => {
      const dayItems = trip.days.filter(day => {
        if (page === 'tokio.html') return day.dest?.includes('tokio')
        if (page === 'kioto.html') return day.map === 'kioto'
        if (page === 'osaka-nara-kobe.html') return day.id.startsWith('kansai-')
        return false
      }).map(day => ({ ...day, number: numberOf(day), activate: () => activateTripDay(day) }))
      if (dayItems.length) rebuildDays(dayItems)
      const dayDests = new Set(dayItems.flatMap(day => day.dest || []))
      places = trip.places.filter(place => page === 'tokio.html'
        ? place.dest === 'tokio'
        : page === 'kioto.html'
          ? place.dest === 'kioto'
          : dayDests.has(place.dest))
      renderExtras()
    })
    .catch(renderExtras)

  if (jump) jump.addEventListener('change', () => mark(`tokio-${jump.value}`))
  else window.addEventListener('hashchange', () => {
    const match = location.hash.match(/(?:d|day)(\d+)/)
    if (match) {
      const selected = days.find(day => day.number === Number(match[1]))
      if (selected) mark(selected.id)
    }
  })

  requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'))
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'))
      if (!location.hash) {
        if (isTokyo) window.setTokyoPhase(document.querySelector('.map-canvas')?.dataset.phase || '1', 'all')
        else clickMapControl('.tools [data-action="fit"], .gesture-controls [data-fit]')
      }
    }, 100)
  })
})()
