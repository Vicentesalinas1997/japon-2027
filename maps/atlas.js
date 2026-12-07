import '../offline.js?v=50'
import { findPlaces } from '../place-search.js?v=50'
import { atlasLayouts, atlasLegEstimates, stationStops, tokyoWalks } from './atlas-layout.js?v=50'

(() => {
  const $ = selector => document.querySelector(selector)
  const id = document.body.dataset.atlas
  const layout = atlasLayouts[id]
  const tokyo = id === 'tokio'
  const embedded = window.self !== window.top
  const preview = embedded && location.hash === '#vista-previa'
  if (preview) document.body.classList.add('atlas-preview')
  if (embedded && !preview && document.referrer) {
    const guide = new URL(document.referrer)
    if (guide.origin === location.origin) {
      guide.hash = 'mapas'
      $('.atlas-title a').href = guide.href
    }
  }
  const stage = $('#stage')
  const world = $('#world')
  const panel = $('#panel')
  const dialog = $('#detail')
  const toggle = $('#toggle')
  const cards = $('#cards')
  const width = 1320
  const height = id === 'kioto' ? 880 : 720
  const colors = ['#a13b36','#275d83','#246b4d','#6c448e','#8c511b','#983657','#4c468e','#43642f','#125c79','#873f19','#166867','#55367d']
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[char])
  const short = place => place.title.split(' · ')[0]
  const date = day => day.date
    ? new Intl.DateTimeFormat('es-CL', { weekday:'short', day:'numeric', month:'short', timeZone:'UTC' }).format(new Date(day.date+'T12:00:00Z'))
    : 'Fecha por confirmar'
  const [south, west, north, east] = layout.bounds
  const longitudeFactor = Math.cos((south+north) * Math.PI / 360)
  const perDegree = Math.min((width-135)/((east-west)*longitudeFactor), (height-108)/(north-south))
  const project = ([lat, lon]) => [
    width/2 + (lon-(west+east)/2)*longitudeFactor*perDegree,
    height/2 - (lat-(south+north)/2)*perDegree
  ]
  let view = {x:0,y:0,z:1}
  let minZoom = 1
  let section = 'days'
  let placeQuery = ''
  let places, days, extras
  let selectedDay
  let pointerStart
  let suppressUntil = 0
  let viewPreset = 'start'
  const pointers = new Map()
  const mapPositions = new Map()
  const legacy = new Map()
  const shortLabels = {
    'tokio-2-4':'Shibuya Sky', 'tokio-6-2':'Shinjuku Gyoen',
    'tokio-7-2':'Mori · City View','tokio-9-1':'Ueno · museos',
    'tokio-12-2':'Warner · Harry Potter','kansai-usj':'Universal Studios',
    'kioto-nintendo':'Nintendo Museum','kansai-aquarium':'Kaiyukan'
  }
  const artByPlace = {
    'kioto-nintendo':15, 'kioto-kinkaku':2, 'kioto-ginkaku':2, 'kioto-ryoanji':7,
    'kioto-tenryuji':1, 'kioto-pontocho':16, 'kansai-chinatown':16,
    'kansai-harborland':11, 'kansai-tempozan':10, 'kansai-dotonbori':16
  }

  const artwork = place => {
    const name = place.title.toLowerCase()
    if (place.id === 'kansai-usj') return '<span class="art original-usj" aria-hidden="true"></span>'
    const patterns = [
      /pagoda|sensō|toji|tō-ji|kiyomizu|kōdai|tōdai|templo/,
      /meiji|fushimi|jinja|santuario|tenmangū|taisha/,
      /castillo|palacio imperial/,
      /torre|tower|sky|mirador|harukas|mori art/,
      /museo|museum|art center/,
      /mercado|tsukiji|nishiki|kappabashi|kuromon|senkyaku/,
      /estaci[oó]n|busta|traslado|tren/,
      /jard[ií]n|gyoen|hamarikyu|camino del fil[oó]sofo|r[ií]o sumida|puente|inokashira/,
      /harajuku|takeshita|cat street|omotesando|gion|ginza|shinsaibashi|orange street|nakazakich/,
      /teamlab|divercity|gundam/,
      /disney|warner|nintendo|parque temático/,
      /acuario|aquarium|tempozan|sunshine/,
      /fuji|kawaguchi/,
      /parque de nara/,
      /arashiyama|ghibli|kichijoji|minoh/,
      /akihabara|pokémon|arcade|ameyoko/,
      /golden gai|yokocho|shinjuku|dotonbori|pontocho|manyo|onsen/
    ]
    const priority = [10,9,11,12,13,6,7,14,15,2,3,1,0,4,5,8,16]
    const tile = artByPlace[place.id] ?? priority.find(index => patterns[index].test(name))
      ?? (/templo|santuario/i.test(place.category) ? 0 : /museo/i.test(place.category) ? 4 : 17)
    const tint = place.id==='kioto-kinkaku' ? ' golden-pavilion' : ''
    return '<span class="art'+tint+'" aria-hidden="true" style="--col:'+(tile%6)+';--row:'+Math.floor(tile/6)+'"></span>'
  }
  const path = coords => coords.map(project).map(point => point.map(n=>n.toFixed(1)).join(',')).join(' ')
  const formatDistance = (a,b) => {
    const dy = (b.coords[0]-a.coords[0])*111.2
    const dx = (b.coords[1]-a.coords[1])*111.2*longitudeFactor
    const distance = Math.hypot(dx,dy)
    return (distance<1 ? Math.round(distance*1000/10)*10+' m' : distance.toFixed(1).replace('.',',')+' km')+' en línea recta'
  }
  const describeLeg = (day,index) => {
    const tokyoEstimate = tokyo ? tokyoWalks[day.number]?.[index] : null
    const estimate = atlasLegEstimates[day.id]?.[index]
    const straight = formatDistance(day.stops[index],day.stops[index+1])
    return tokyoEstimate || [straight, estimate ? '≈ '+estimate : ''].filter(Boolean).join(' · ')
  }

  const vignetteArt = {
    boat: `<svg viewBox="0 0 100 78" aria-hidden="true">
      <path d="M5 63q9 -5 18 0t18 0m17 3q9 -4 18 0t18 0" fill="none" stroke="#6d9ca5" stroke-width="1.5"/>
      <g stroke="#79564a" stroke-width="1.8" stroke-linejoin="round">
        <path d="M11 50q36 -2 79 0L78 60H22Z" fill="#b97758"/>
        <path d="M23 49l6 -15h36l10 15Z" fill="#f2e0be"/>
        <path d="M30 47l4 -9h8v9zm18 -9h11l6 9H48Z" fill="#8caeb5"/>
        <path d="M49 34V15l16 5-16 5" fill="#bd765d"/>
        <path d="M23 54h57" fill="none" stroke="#edc7a0"/>
      </g>
    </svg>`,
    train: `<svg viewBox="0 0 100 70" aria-hidden="true">
      <g stroke="#806754" stroke-width="2" stroke-linejoin="round">
        <path d="M15 57h71M8 63h71m-49-9-7 10m25-10-7 10m25-10-7 10" fill="none" opacity=".66"/>
        <path d="M12 47V32q0-9 10-12h42q14 0 24 15l5 12Z" fill="#f0dcb2"/>
        <path d="M13 43h78l2 4H12Z" fill="#7cbbb5"/>
        <path d="M22 27h12v10H19v-6zm19 0h13v10H41zm21 0h9q7 5 11 10H62z" fill="#a7c8ce"/>
        <circle cx="28" cy="49" r="5" fill="#806754"/><circle cx="73" cy="49" r="5" fill="#806754"/>
      </g>
    </svg>`,
    trees: `<svg viewBox="0 0 100 70" aria-hidden="true">
      <ellipse cx="51" cy="57" rx="40" ry="7" fill="#dacc9e" opacity=".55"/>
      <g stroke="#7e7457" stroke-width="2" stroke-linejoin="round">
        <path d="m27 56 2-16m22 19V29m22 27-1-15" fill="none" stroke="#8c6b52"/>
        <path d="M12 43q-6-8 5-12-1-8 10-9 9 0 11 7 12 3 8 12z" fill="#bac489"/>
        <path d="M32 28q-3-9 7-12-1-10 12-10 8 0 11 7 11-2 13 8 7 6 1 11z" fill="#9daf7f"/>
        <path d="M59 42q-3-7 7-12-1-7 9-8 10 0 12 9 9 5 5 12z" fill="#cfcb92"/>
      </g>
    </svg>`
  }
  function vignette({ x,y,size,col,row,scene }) {
    const drawing = vignetteArt[scene] || '<span class="art" style="--col:'+col+';--row:'+row+'"></span>'
    return '<span class="map-vignette" aria-hidden="true" style="left:'+x+'px;top:'+y+'px;--size:'+size+'px">'+drawing+'</span>'
  }

  function draw() {
    const urban = days.filter(day => !(tokyo && day.number === 11))
    const placeDay = new Map(urban.flatMap(day => day.stops.map(place => [place.id,day])))
    const mapPlaces = [...placeDay.keys()].map(key => places.get(key))
    const mainPlaces = new Set(layout.primary)
    mapPlaces.sort((a,b) => Number(mainPlaces.has(b.id))-Number(mainPlaces.has(a.id)))
    const occupied = []
    const position = place => {
      const [x,y] = project(place.coords)
      const big = mainPlaces.has(place.id)
      const margin = big ? 53 : 32
      for (let radius=0; radius<=148; radius+=16) {
        const steps = radius ? 12 : 1
        for (let i=0;i<steps;i++) {
          const theta = i*Math.PI*2/steps-Math.PI/2
          const a = x+Math.cos(theta)*radius
          const b = y+Math.sin(theta)*radius
          if (a<margin || a>width-margin || b<margin || b>height-margin) continue
          if (occupied.some(p => Math.abs(p.x-a)<(big || p.big ? 92 : 63) && Math.abs(p.y-b)<(big || p.big ? 71 : 54))) continue
          occupied.push({x:a,y:b,big})
          return [a,b]
        }
      }
      return [x,y]
    }
    const routes = urban.flatMap(day => day.stops.slice(1).map((end,i) => {
      const start = day.stops[i]
      const points = path([start.coords,end.coords])
      const alt = (start.optional || end.optional) && start.id !== 'kioto-nijo'
      return '<g class="route'+(alt?' optional':'')+'" data-route-day="'+day.number+'" style="--tone:'+day.color+'">'
        +'<polyline class="route-edge" points="'+points+'"/><polyline class="route-stroke" points="'+points+'"/>'
        +'<polyline class="route-hit" points="'+points+'" data-leg="'+day.number+':'+i+'"><title>'
        +esc(short(start)+' → '+short(end)+' · '+describeLeg(day,i))+'</title></polyline></g>'
    })).join('')
    const leaders = []
    const markers = mapPlaces.map(place => {
      const [x,y] = project(place.coords)
      const day = placeDay.get(place.id)
      const [a,b] = position(place)
      mapPositions.set(place.id,[a,b])
      const primary = mainPlaces.has(place.id)
      leaders.push('<g data-leader-day="'+day.number+'" style="--tone:'+day.color+'"><path d="M '+x+' '+y+' L '+a+' '+b+'"/><circle cx="'+x+'" cy="'+y+'" r="4"/></g>')
      const stop = day.stops.findIndex(item=>item.id===place.id)+1
      return '<button class="marker '+(primary?'primary':'secondary')+'" type="button" style="--tone:'+day.color+';left:'+a+'px;top:'+b+'px"'
        +' data-marker-day="'+day.number+'" data-place="'+esc(place.id)+'" aria-label="'+esc('Día '+day.number+' · '+place.title)+'">'
        +artwork(place)+'<span class="pin-day">'+day.number+'</span><span class="pin-order" aria-hidden="true">'+stop+'</span>'
        +'<span class="pin-label">'+esc(shortLabels[place.id] || short(place).replace(/^(Estación |Mercado exterior de |Jardines )/,''))+'</span></button>'
    }).join('')
    const labels = layout.labels.map(([name,lat,lon,terrain,angle]) => {
      const [x,y] = project([lat,lon])
      const rotation = angle ? ' transform="rotate('+angle+' '+x+' '+y+')"' : ''
      const style = terrain ? ' area-'+terrain : ''
      return '<text x="'+x+'" y="'+y+'" class="area-label'+style+'"'+rotation+'>'+esc(name)+'</text>'
    }).join('')
    world.style.width = width+'px'
    world.style.height = height+'px'
    world.innerHTML = '<svg width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" aria-hidden="true">'
      +labels+routes+'<g class="leaders">'+leaders.join('')+'</g></svg>'
      +(layout.vignettes || []).map(vignette).join('')
      +'<span class="garden-detail blossoms" aria-hidden="true"></span><span class="garden-detail blossoms other" aria-hidden="true"></span>'
      +'<span class="north" aria-hidden="true">↑ <b>N</b></span>'+markers
      +(tokyo?'<button type="button" class="fuji-marker" data-extra="fuji" data-marker-day="11">'+artwork({title:'Fuji'})+'<span><b>Fuji y Kawaguchiko</b><small>Excursión · día 11</small></span></button>':'')
    const background = new Image()
    background.className = 'atlas-base'
    background.alt = ''
    background.draggable = false
    background.addEventListener('error', () => {
      const error = $('#error')
      error.textContent = 'El fondo geográfico no se pudo cargar. Abre la guía con conexión para actualizar el mapa.'
      error.hidden = false
    })
    background.src = JAPON_OFFLINE.assetURL(layout.base, document.baseURI)
    world.prepend(background)
  }

  function applyView() {
    const w = stage.clientWidth
    const h = stage.clientHeight
    const extension = Math.min(w,h)*.12
    const limitX = Math.max(0,(width*view.z-w)/2)+extension
    const limitY = Math.max(0,(height*view.z-h)/2)+extension
    view.x = Math.max(-limitX,Math.min(limitX,view.x))
    view.y = Math.max(-limitY,Math.min(limitY,view.y))
    world.style.transform = 'translate('+(w/2+view.x)+'px,'+(h/2+view.y)+'px) scale('+view.z+') translate(-50%,-50%)'
    world.classList.toggle('zoomed',view.z>minZoom*1.48)
    const maxKm = (78/view.z)/(perDegree/111.2)
    const km = [50,20,10,5,2,1,.5,.2,.1].find(unit=>unit<=maxKm) || .1
    const scale = $('#scale')
    scale.innerHTML = '<span style="width:'+km*view.z*(perDegree/111.2)+'px"></span>'+(km<1?km*1000+' m':km+' km aprox.')
  }
  function reset(preset = 'start') {
    const w = stage.clientWidth
    const h = stage.clientHeight
    if (!w || !h) return
    viewPreset = preset
    minZoom = Math.min(w/width,h/height)
    const cover = Math.max(w/width,h/height)
    const portrait = preset === 'start' && w/h < .9 && layout.portrait
    const [cx,cy] = portrait ? project(portrait.center) : [width/2,height/2]
    const fullZoom = Math.min(cover,minZoom*3.1)
    const z = portrait?.width ? Math.min(fullZoom,w/portrait.width) : portrait || preset === 'fill' ? fullZoom : minZoom
    view = {x:(width/2-cx)*z,y:(height/2-cy)*z,z}
    applyView()
  }
  function zoom(factor,x=stage.clientWidth/2,y=stage.clientHeight/2) {
    viewPreset = null
    const ox = x-stage.clientWidth/2
    const oy = y-stage.clientHeight/2
    const z = Math.max(minZoom*.8,Math.min(minZoom*15,view.z*factor))
    const ratio = z/view.z
    view = {x:ox-(ox-view.x)*ratio,y:oy-(oy-view.y)*ratio,z}
    applyView()
  }
  function selectDay(day) {
    selectedDay = day
    if (day) world.dataset.selected = String(day.number)
    else delete world.dataset.selected
    for (const item of world.querySelectorAll('[data-marker-day],[data-route-day],[data-leader-day]')) {
      const value = item.dataset.markerDay || item.dataset.routeDay || item.dataset.leaderDay
      item.classList.toggle('is-selected', Number(value)===day?.number)
    }
    const active = $('#selection')
    active.hidden = !day
    if (day) {
      active.style.setProperty('--tone', day.color)
      $('#selection-label').textContent = 'Día '+day.number+' · '+day.title
    }
    updateDayCards()
  }
  function updateDayCards() {
    for (const card of cards.querySelectorAll('[data-card]')) {
      card.classList.toggle('is-selected', Number(card.dataset.card)===selectedDay?.number)
    }
  }
  function focus(day) {
    if (tokyo && day.number===11) { showFuji(day); return }
    selectDay(day)
    const points = day.stops.map(place=>mapPositions.get(place.id)).filter(Boolean)
    if (!points.length) return
    const xs = points.map(p=>p[0]), ys = points.map(p=>p[1])
    const [left,right,top,bottom] = [Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]
    const z = Math.min(minZoom*4.6, Math.min(stage.clientWidth/(right-left+210), stage.clientHeight/(bottom-top+200)))
    viewPreset = null
    view = {z,x:(width/2-(left+right)/2)*z,y:(height/2-(top+bottom)/2)*z}
    applyView()
  }

  function showOnMap(place) {
    const marker = world.querySelector('[data-place="'+CSS.escape(place.id)+'"]')
    const point = mapPositions.get(place.id)
    if (marker && point) {
      selectDay(days.find(day => day.number === Number(marker.dataset.markerDay)))
      const [x,y] = point
      const z = Math.max(view.z, minZoom*2.5)
      viewPreset = null
      view = {z, x:(width/2-x)*z, y:(height/2-y)*z}
      applyView()
    }
    showPlace(place)
  }

  const buttons = (items,day) => items.map((place,index)=>'<button class="place-row" type="button" data-place="'+esc(place.id)+'"'
    +(day?' data-context-day="'+day.number+'"><span class="step-number">'+(index+1)+'</span>':'>')
    +artwork(place)+'<span class="place-row-name">'+esc(place.title)+'</span><b aria-hidden="true">›</b></button>').join('')
  function legButtons(day) {
    return day.stops.slice(1).map((end,index)=>'<button class="leg-row" type="button" data-leg="'+day.number+':'+index+'">'
      +'<b>'+esc((index+1)+' → '+(index+2)+' · '+short(day.stops[index])+' → '+short(end))+'</b>'
      +'<small>'+esc(describeLeg(day,index))+'</small></button>').join('')
  }
  function renderPlaceSearch() {
    cards.innerHTML = '<div class="search" role="search"><label for="place-query">Buscar lugar</label>'
      +'<div class="search-field"><input id="place-query" type="search" autocomplete="off" enterkeyhint="search" placeholder="Ej. templo, Nintendo, estación">'
      +'<button type="button" class="clear-search" aria-label="Limpiar búsqueda" hidden>×</button></div></div>'
      +'<p id="place-count" class="map-method" role="status"></p><div id="results"></div>'
    const input = $('#place-query')
    const clear = cards.querySelector('.clear-search')
    const results = $('#results')
    input.value = placeQuery
    const update = () => {
      placeQuery = input.value
      const matches = findPlaces(places.values(), placeQuery)
      clear.hidden = !placeQuery
      $('#place-count').textContent = matches.length + (matches.length === 1 ? ' lugar' : ' lugares')
      results.innerHTML = matches.map(place =>
        '<button type="button" class="place-row" data-place="'+esc(place.id)+'" data-search-result>'
        +artwork(place)+'<span class="place-row-name">'+esc(place.title)+'<small>'+esc(place.category || '')+'</small></span>'
        +'<b aria-hidden="true">›</b></button>'
      ).join('') || '<p>Prueba con un nombre más corto o una categoría.</p>'
    }
    input.addEventListener('input', update)
    input.addEventListener('keydown', event => {
      const first = results.querySelector('button')
      if (event.key !== 'Enter' || event.isComposing || !input.value.trim() || !first) return
      event.preventDefault()
      first.click()
    })
    clear.addEventListener('click', () => { input.value = ''; update(); input.focus() })
    update()
  }
  function renderPanel() {
    const tabs = tokyo
      ? [['days','Todos'],['phase1','Fase 1'],['phase2','Fase 2'],['extras','Extras']]
      : [['days','Días'],['extras','Extras']]
    $('#sections').innerHTML = [...tabs,['places','Lugares']]
      .map(([value,label])=>'<button type="button" data-section="'+value+'" aria-pressed="'+(section===value)+'">'+label+'</button>').join('')
    if (section==='places') { renderPlaceSearch(); return }
    if (section==='extras') {
      cards.innerHTML = (tokyo?'<details class="day-card" style="--tone:#207477"><summary>'+artwork({title:'Fuji'})+'<span><strong>Fuji y Kawaguchiko</strong><small>Mar 16 feb · día 11</small></span></summary><div class="card-content"><p>Excursión fuera de Tokio. Abran el recuadro para ver el orden de las paradas y el plan del día.</p><button type="button" data-extra="fuji">Ampliar excursión</button></div></details>':'')
        +extras.map(place=>'<details class="day-card" style="--tone:#986349"><summary>'+artwork(place)+'<span><strong>'+esc(place.title)+'</strong><small>'+esc(place.category)+'</small></span></summary><div class="card-content"><p>'+esc(place.description || place.note || '')+'</p><button type="button" data-place="'+esc(place.id)+'">Abrir ficha</button></div></details>').join('')
      return
    }
    const visible = days.filter(day=>section==='days'||(section==='phase1')===(day.number<=5))
    cards.innerHTML = visible.map(day=>'<details class="day-card" data-card="'+day.number+'" style="--tone:'+day.color+'">'
      +'<summary><span class="day-card-title"><strong>'+day.number+' · '+esc(day.title)+'</strong><small>'+esc(date(day))+(tokyo?' · Fase '+(day.number<=5?'1':'2'):'')+'</small></span>'
      +'<span class="day-art-strip" aria-hidden="true">'+day.stops.map(place=>artwork(place)).join('<i>›</i>')+'</span>'
      +'<span class="day-card-summary">'+esc((day.summary || day.note || '').replace(/^\p{L}{3} \d{1,2} · /u,''))+'</span></summary>'
      +'<div class="card-content"><div class="day-actions"><button type="button" data-focus="'+day.number+'">'+(tokyo&&day.number===11?'Ampliar excursión':'Centrar recorrido')+'</button><button type="button" data-day="'+day.number+'">Ver horarios</button></div>'
      +buttons(day.stops,day)+(day.stops.length>1?'<details class="leg-list"><summary>Distancias y traslados</summary>'+legButtons(day)+'</details>':'')+'</div></details>').join('')
    updateDayCards()
  }
  function openPanel(value, nextSection) {
    if (!places) return
    if (value && nextSection && section !== nextSection) { section = nextSection; renderPanel() }
    document.body.classList.toggle('panel-open',value)
    panel.inert = !value
    $('#shade').hidden = !value
    toggle.setAttribute('aria-expanded',String(value))
    if (value && nextSection === 'places') $('#place-query')?.focus({preventScroll:true})
    if (!value && panel.contains(document.activeElement)) toggle.focus({preventScroll:true})
  }
  function show(title,content) {
    $('#detail-title').textContent = title
    $('#detail-content').innerHTML = content
    $('#detail-content').scrollTop = 0
    if (!dialog.open) dialog.showModal()
  }
  function dayContent(day) {
    const blocks = day.blocks || []
    const plan = blocks.length ? '<ol class="timeline">'+blocks.map(block=>'<li><b>'+esc([block.start,block.end].filter(Boolean).join('– '))+'</b><span>'+esc(block.activity)+(block.note?'<small>'+esc(block.note)+'</small>':'')+'</span></li>').join('')+'</ol>' : '<p>'+esc(day.note || '')+'</p>'+buttons(day.stops,day)
    const legs = legButtons(day)
    return '<p class="eyebrow">'+esc('Día '+day.number+' · '+date(day))+'</p><p>'+esc(day.summary || '')+'</p>'+plan
      +(legs?'<h3>Tramos</h3><p class="map-method">Las líneas unen las paradas en orden. Los tiempos son de referencia e incluyen traslados cuando se indica.</p>'+legs:'')
      +(day.planB?'<h3>'+esc(day.planB.title)+'</h3><p>'+esc(day.planB.text)+'</p>':'')
  }
  function showFuji(day) {
    selectDay(day)
    show(day.title,'<div class="fuji-scene">'+artwork({title:'Fuji'})
      +'<svg viewBox="0 0 520 130" aria-label="Recuadro esquemático de Fuji" role="img"><path d="M440 39 Q323 21 250 74 T102 99" stroke="#23767c" stroke-width="4" stroke-dasharray="6 7" fill="none"/><circle cx="440" cy="39" r="5"/><circle cx="250" cy="74" r="5"/><circle cx="102" cy="99" r="5"/><text x="439" y="23">Shinjuku</text><text x="250" y="57">Kawaguchiko</text><text x="105" y="120">Lago Kawaguchi</text></svg></div>'+dayContent(day)+buttons(day.stops))
  }
  function showPlace(place) {
    const firstPhoto = place.photos?.[0]
    const admission = place.admission
    const day = days.find(item=>item.id===place.day) || days.find(item=>item.stops.some(stop=>stop.id===place.id))
    const time = (place.blocks || []).map(index=>day?.blocks?.[index]).filter(Boolean)
      .map(block=>[block.start,block.end].filter(Boolean).join('–')).filter(Boolean)
    show(place.title,'<div class="place-hero">'+artwork(place)+(firstPhoto?'<figure><img src="../'+esc(firstPhoto.file)+'" alt="'+esc(firstPhoto.caption || place.title)+'"><figcaption>'+esc(firstPhoto.caption || '')+'</figcaption></figure>':'')+'</div>'
      +'<p class="eyebrow">'+esc(place.category || '')+'</p><p>'+esc(place.description || place.note || '')+'</p>'
      +(time.length?'<p><b>En el itinerario.</b> '+esc(time.join(' · '))+'</p>':'')
      +(place.tip?'<p><b>Consejo.</b> '+esc(place.tip)+'</p>':'')
      +(admission?'<p><b>'+esc(admission.label || 'Entrada')+'</b>'+((admission.amount>0)?' · ¥'+Number(admission.amount).toLocaleString('ja-JP'):'')+(admission.note?' · '+esc(admission.note):'')+'</p>':'')
      +(place.infoSource?'<a href="'+esc(place.infoSource)+'" target="_blank" rel="noopener noreferrer">Sitio oficial ↗</a>':''))
  }
  function showLeg(day,index) {
    selectDay(day)
    const start=day.stops[index], end=day.stops[index+1]
    const time=(end.blocks || []).map(block=>day.blocks?.[block]).filter(Boolean)
      .map(block=>[block.start,block.end].filter(Boolean).join('–')).filter(Boolean)
    show(short(start)+' → '+short(end),'<p class="eyebrow">Día '+day.number+' · parada '+(index+1)+' a '+(index+2)+'</p>'
      +'<p>'+esc(describeLeg(day,index))+'</p>'
      +(time.length?'<p><b>Bloque en destino.</b> '+esc(time.join(' · '))+'</p>':'')
      +'<p class="map-method">Tramo orientativo entre paradas.</p>'+buttons([end]))
  }

  document.addEventListener('click',event=>{
    const daySummary=event.target.closest('[data-card] > summary')
    if (daySummary && !daySummary.parentElement.open) {
      selectDay(days.find(day=>day.number===Number(daySummary.parentElement.dataset.card)))
    }
    const control = event.target.closest('[data-place],[data-day],[data-focus],[data-extra],[data-view],[data-section],[data-leg]')
    if (!control || event.defaultPrevented) return
    const action = control.dataset
    if (action.section) {
      openPanel(true, action.section)
      if (action.section !== 'places') $('#sections button[aria-pressed=true]')?.focus({preventScroll:true})
      return
    }
    if (action.extra==='fuji') { showFuji(days.find(day=>day.number===11)); return }
    if (action.place && places.has(action.place)) {
      if ('searchResult' in action) {
        openPanel(false)
        showOnMap(places.get(action.place))
        return
      }
      const number=Number(action.markerDay || action.contextDay)
      if (number) selectDay(days.find(day=>day.number===number))
      showPlace(places.get(action.place))
      return
    }
    if (action.day) {
      const day=days.find(item=>item.number===Number(action.day))
      if (tokyo&&day.number===11) showFuji(day)
      else { selectDay(day); show(day.title,dayContent(day)) }
      return
    }
    if (action.focus) {
      const day=days.find(item=>item.number===Number(action.focus))
      openPanel(false)
      requestAnimationFrame(()=>focus(day))
      return
    }
    if (action.leg) {
      const [number,index] = action.leg.split(':').map(Number)
      showLeg(days.find(day=>day.number===number),index)
      return
    }
    if (action.view==='in') zoom(1.35)
    if (action.view==='out') zoom(1/1.35)
    if (action.view==='places') openPanel(true,'places')
    if (action.view==='fit'||action.view==='fill') reset(action.view)
    if (action.view==='clear') selectDay(null)
  })
  toggle.addEventListener('click',()=>openPanel(true,section==='places'?'days':section))
  $('#close-panel').addEventListener('click',()=>openPanel(false))
  $('#shade').addEventListener('click',()=>openPanel(false))
  $('#close-detail').addEventListener('click',()=>dialog.close())
  dialog.addEventListener('click',event=>{
    const rect=dialog.getBoundingClientRect()
    if(event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)) dialog.close()
  })
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape'&&!dialog.open) openPanel(false)
  })
  stage.addEventListener('keydown',event=>{
    if(event.target!==stage) return
    const directions={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowUp:[0,45],ArrowDown:[0,-45]}
    if(directions[event.key]) {
      event.preventDefault()
      viewPreset = null
      view.x+=directions[event.key][0]; view.y+=directions[event.key][1]; applyView()
    } else if (event.key==='+'||event.key==='-') { event.preventDefault(); zoom(event.key==='+'?1.35:1/1.35) }
  })
  const pointer = event => {
    const rect=stage.getBoundingClientRect()
    return {x:event.clientX-rect.left,y:event.clientY-rect.top}
  }
  const midpoint = ([a,b]) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)})
  stage.addEventListener('wheel',event=>{
    event.preventDefault()
    const p=pointer(event)
    zoom(Math.exp(-Math.max(-100,Math.min(100,event.deltaY))*.007),p.x,p.y)
  },{passive:false})
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0) return
    pointers.set(event.pointerId,pointer(event))
    if(pointers.size===1) pointerStart={...pointer(event),moved:false}
    if(pointers.size===2) pointerStart.moved=true
  })
  stage.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId)
    if(!previous) return
    const current=pointer(event)
    const pairBefore=pointers.size===2?midpoint([...pointers.values()]):null
    pointers.set(event.pointerId,current)
    if(!pointerStart.moved&&Math.hypot(current.x-pointerStart.x,current.y-pointerStart.y)<5) return
    pointerStart.moved=true
    viewPreset = null
    if(!stage.hasPointerCapture(event.pointerId)) stage.setPointerCapture(event.pointerId)
    if(pairBefore) {
      const pair=midpoint([...pointers.values()])
      view.x+=pair.x-pairBefore.x; view.y+=pair.y-pairBefore.y
      zoom(pair.d/Math.max(1,pairBefore.d),pair.x,pair.y)
    } else if(pointers.size===1) {
      view.x+=current.x-previous.x; view.y+=current.y-previous.y
      applyView()
    }
  })
  const release = event=>{
    if(!pointers.delete(event.pointerId)) return
    if(pointerStart?.moved) suppressUntil=performance.now()+160
    if(!pointers.size) pointerStart=null
  }
  stage.addEventListener('pointerup',release)
  stage.addEventListener('pointercancel',release)
  stage.addEventListener('pointerleave',event=>{ if(!stage.hasPointerCapture(event.pointerId)) release(event) })
  stage.addEventListener('click',event=>{
    if(performance.now()<suppressUntil) { event.preventDefault(); event.stopPropagation() }
  },true)
  new ResizeObserver(()=>{
    const next=Math.min(stage.clientWidth/width,stage.clientHeight/height)
    if(!next) return
    if (viewPreset) {
      reset(viewPreset)
      return
    }
    const ratio = next/minZoom
    view = {x:view.x*ratio,y:view.y*ratio,z:view.z*ratio}
    minZoom = next
    applyView()
  }).observe(stage)

  function goToHash() {
    const hash=location.hash.slice(1)
    if(!hash||hash==='mapa') return
    const place = hash.startsWith('lugar-') && places.get(hash.slice('lugar-'.length))
    if (place) { showOnMap(place); return }
    const number=hash.match(/^(?:dia-|day|d)(\d+)$/)?.[1]
    const wanted=legacy.get(hash)
    const day=days.find(item=>item.anchor===hash || (number&&item.number===Number(number)))
    if(wanted?.place) showPlace(wanted.place)
    else if(wanted?.day) showLeg(wanted.day,wanted.index)
    else if(day) {
      focus(day)
      if (!tokyo) show(day.title,dayContent(day))
    }
  }
  fetch(JAPON_OFFLINE.assetURL('../data/trip.json', document.baseURI)).then(response=>{
    if(!response.ok) throw new Error('trip')
    return response.json()
  }).then(trip=>{
    const region=trip.maps.find(map=>map.id===id)
    places=new Map(trip.places.filter(place=>region.dest.includes(place.dest)).map(place=>[place.id,place]))
    days=trip.days.filter(day=>day.map===id||day.id.startsWith(id+'-')).map((day,index)=>{
      const number=index+1
      const stops=day.places.filter(key=>key!=='kansai-kobe').map(key=>places.get(key)).filter(Boolean)
      if(tokyo&&stationStops[number]) {
        const station=stationStops[number]
        places.set(station.id,station)
        stops.unshift(station)
      }
      return {...day,number,stops:stops.filter(place=>place.coords),color:colors[index]}
    })
    // Old map URLs can still open the corresponding place or route.
    const tokyoLegacy = [days.slice(0,5),days.slice(5)]
    if(tokyo) tokyoLegacy.forEach((group,index)=>{
      const base='tokio-'+(index?'b':'a')+'-ficha-'
      let n=1
      group.flatMap(day=>day.stops).forEach(place=>legacy.set(base+(n++),{place}))
      group.forEach(day=>day.stops.slice(1).forEach((_,i)=>legacy.set(base+(n++),{day,index:i})))
    })
    for(const place of places.values()) if(place.anchor) legacy.set(place.anchor,{place})
    const planned=new Set(days.flatMap(day=>day.stops.map(place=>place.id)))
    extras=[...places.values()].filter(place=>place.optional||(!planned.has(place.id)&&place.id!=='kansai-kobe'))
    $('#dates').textContent=layout.subtitle
    draw()
    reset()
    if (!preview) {
      renderPanel()
      requestAnimationFrame(goToHash)
      window.addEventListener('hashchange',goToHash)
    }
  }).catch(()=>{$('#error').hidden=false})
  if (!embedded && 'serviceWorker' in navigator) {
    const workers = navigator.serviceWorker
    const previous = workers.controller
    workers.addEventListener('controllerchange', () => {
      if (previous && workers.controller && previous !== workers.controller) location.reload()
    })
    workers.register('../sw.js', {updateViaCache:'none'})
      .then(registration => registration.update())
      .catch(() => {})
  }
})()
