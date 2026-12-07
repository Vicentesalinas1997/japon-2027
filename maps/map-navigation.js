(() => {
  const body = document.body
  if (body.dataset.mapNavigation === 'ready') return
  body.dataset.mapNavigation = 'ready'
  body.classList.add('map-nav-enabled')

  const page = location.pathname.split('/').pop() || ''
  const isTokyo = page === 'tokio.html' && typeof window.setTokyoPhase === 'function'
  const city = page === 'tokio.html' ? 'Tokio' : page === 'kioto.html' ? 'Kioto' : 'Osaka y alrededores'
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
        <div><p><span class="map-city-motif" aria-hidden="true"></span>${city} · Japón 2027</p><h2>Días del viaje</h2></div>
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
  edge.querySelector('.map-city-motif').innerHTML = mapArt(city)
  const jump = document.querySelector('#day-choice')
  let days = []
  let places = []
  let tripDays = []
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
  function artKey(title = '') {
    if (/fuji|kawaguchi/i.test(title)) return 'fuji'
    if (/^tokio$/i.test(title)) return 'tower'
    if (/^osaka/i.test(title)) return 'castle'
    if (/disney|universal|warner|parque temático|nintendo museum|harry potter|toshimaen|gundam|odaiba/i.test(title)) return 'theme'
    if (/torre|tower|mirador|sky/i.test(title)) return 'tower'
    if (/estación|station|tren|traslado/i.test(title)) return 'train'
    if (/arte|museo|ghibli|borderless/i.test(title)) return 'museum'
    if (/asakusa|templo|santuario|kioto|castillo|senso/i.test(title)) return 'shrine'
    if (/ueno|jardín|parque|minoh|nara|yoyogi|inokashira/i.test(title)) return 'garden'
    if (/mercado|tsukiji|nishiki|comida|almuerzo|cena/i.test(title)) return 'food'
    if (/compras|akihabara|ikebukuro|harajuku|shibuya/i.test(title)) return 'shop'
    if (/onsen|baños termales|manyo/i.test(title)) return 'onsen'
    if (/shinjuku|noche|bares|gai|yokocho/i.test(title)) return 'lantern'
    return 'sakura'
  }
  function mapArt(title = '') {
    const key = artKey(title)
    const drawings = {
      fuji: '<path d="M9 34 20 17l5 7 5-10 10 20H9Z"/><path d="m17 22 3 2 3-2m7-3 3 3 3-1"/><path d="M12 37h25"/>',
      castle: '<path d="M12 37V24l5-4v-5l7-6 7 6v5l5 4v13H12Z"/><path d="M17 24h14m-12 5h10m-6-20v5m-5 12v-5h10v5m-6 6v7"/>',
      theme: '<path d="M11 36V23l6-5 6 5v13m0-9 7-7 7 7v9H11Z"/><path d="M19 36v-7h5v7m7 0v-6h3v6M8 13l1.5 3.5L13 18l-3.5 1.5L8 23l-1.5-3.5L3 18l3.5-1.5L8 13Z"/>',
      tower: '<path d="M24 9 20 15h8l-4-6Zm-5 9h10l4 18H15l4-18Z"/><path d="M19 23h10M17 29h14M24 18v18"/>',
      train: '<path d="M15 10h18a4 4 0 0 1 4 4v15a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5V14a4 4 0 0 1 4-4Z"/><path d="M14 17h20v9H14zM18 30h.1m12 0h.1M18 36l-3 4m15-4 3 4"/>',
      museum: '<path d="m8 17 16-8 16 8H8Zm3 2v15m7-15v15m12-15v15m7-15v15M8 36h32v4H8z"/>',
      shrine: '<path d="M9 17h30M12 13l12-6 12 6M14 19v4m20-4v4M12 23h24m-21 2v12m18-12v12M11 37h26"/><path d="m17 29 7-4 7 4v8H17z"/>',
      garden: '<path d="M24 39V23m0 7c-8 0-12-5-12-12 8 0 12 4 12 12Zm0-5c0-9 5-14 13-14 0 9-5 14-13 14Z"/><path d="M12 40h24"/>',
      food: '<path d="M9 29c2 7 7 10 15 10s13-3 15-10H9Z"/><path d="M12 24h24M16 18l4 6m8-6-4 6m-8-13 5 6m12-6-5 6"/><circle cx="24" cy="15" r="2"/>',
      shop: '<path d="M10 19h28l-3-9H13l-3 9Zm2 0v19h24V19M18 38V27h10v11"/><path d="M10 19a4 4 0 0 0 8 0 4 4 0 0 0 8 0 4 4 0 0 0 8 0 4 4 0 0 0 4 0"/>',
      onsen: '<path d="M11 26h26l-2 12H13l-2-12Zm4-5c-3-3 3-4 0-8m9 8c-3-3 3-4 0-8m9 8c-3-3 3-4 0-8"/><path d="M18 32h.1m12 0h.1"/>',
      lantern: '<path d="M17 14h14l3 6-3 17H17l-3-17 3-6Zm-2 8h18M20 10v4m8-4v4M24 7v3m0 27v4"/><path d="M20 27h8v6h-8z"/>',
      sakura: '<path d="M24 39V25m0 8c-6-1-10-5-10-11 6 0 10 4 10 11Zm0-5c0-7 4-11 10-11 0 7-4 11-10 11Z"/><path d="M10 16c0-3 4-3 4 0 0-3 4-3 4 0s-4 5-4 5-4-2-4-5Zm20-7c0-3 4-3 4 0 0-3 4-3 4 0s-4 5-4 5-4-2-4-5Z"/>'
    }
    return `<svg viewBox="0 0 48 48" focusable="false" aria-hidden="true"><circle class="map-art-disc" cx="24" cy="24" r="22"/> <g class="map-art-drawing art-${key}">${drawings[key]}</g></svg>`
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
    button.innerHTML = '<span class="map-day-num"></span><span class="map-day-art"></span><span class="map-day-copy"><strong></strong><small></small></span><span class="map-day-arrow" aria-hidden="true">›</span>'
    button.querySelector('.map-day-num').textContent = String(day.number || index + 1)
    button.querySelector('.map-day-art').innerHTML = mapArt(day.title)
    button.querySelector('strong').textContent = day.title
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
    const addDisclosure = ({ title, subtitle, art, paragraphs, actionLabel, activate }) => {
      const disclosure = document.createElement('details')
      disclosure.className = 'map-extra-disclosure'
      const summary = document.createElement('summary')
      const picture = document.createElement('span')
      picture.className = 'map-extra-art'
      picture.innerHTML = mapArt(art || title)
      const copy = document.createElement('span')
      copy.className = 'map-extra-copy'
      const heading = document.createElement('b')
      heading.textContent = title
      const hint = document.createElement('small')
      hint.textContent = subtitle
      copy.append(heading, hint)
      const chevron = document.createElement('span')
      chevron.className = 'map-extra-chevron'
      chevron.setAttribute('aria-hidden', 'true')
      chevron.textContent = '⌄'
      summary.append(picture, copy, chevron)
      disclosure.append(summary)
      const content = document.createElement('div')
      content.className = 'map-extra-detail'
      for (const paragraph of paragraphs || []) {
        const line = document.createElement('p')
        line.textContent = paragraph
        content.append(line)
      }
      const action = document.createElement('button')
      action.type = 'button'
      action.className = 'map-extra-action'
      action.textContent = actionLabel || 'Ver en el mapa'
      action.addEventListener('click', activate)
      content.append(action)
      disclosure.append(content)
      extraList.append(disclosure)
    }
    if (isTokyo) {
      const fujiDay = tripDays.find(day => day.id === 'tokio-11')
      const fujiDate = fujiDay?.date ? dateText(fujiDay) : 'Día 11'
      addDisclosure({
        title: 'Fuji y Kawaguchiko',
        subtitle: `Extra · ${fujiDate} · sujeto al clima`,
        art: 'fuji',
        paragraphs: [
          'Excursión desde Shinjuku en bus: referencia ¥2.000 por tramo; unos ¥4.000 por persona ida y vuelta (¥24.000 para seis).',
          'Reservar seis asientos para ambos trayectos. Revisar visibilidad del Fuji antes de salir y considerar el tráfico de regreso.',
          'Si el pronóstico es malo, usar el plan B urbano de Tokio o mantener solo un paseo corto por el lago.'
        ],
        actionLabel: 'Abrir día 11 en el mapa',
        activate: () => { const detail = extraList.querySelector('.map-extra-disclosure[open]'); if (detail) detail.open = false; openTokyoFuji() }
      })
    }
    places.filter(place => place.optional).forEach(place => {
      addDisclosure({
        title: place.title,
        subtitle: `${place.category || 'Alternativa'} · ampliar información`,
        art: place.title,
        paragraphs: [place.description, place.tip].filter(Boolean),
        actionLabel: 'Abrir ficha del lugar',
        activate: () => { const detail = extraList.querySelector('.map-extra-disclosure[open]'); if (detail) detail.open = false; setOpen(false); setTimeout(() => openPlace(place), 320) }
      })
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
      tripDays = trip.days || []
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
