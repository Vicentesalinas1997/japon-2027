import './offline.js?v=53'
import { blockTime, describeLeg, routeStops } from './trip-schedule.js?v=53'
import { findPlaces } from './place-search.js?v=53'
import { mountStreetMap, renderStreetMap } from './street-maps.js?v=53'
import { mountTranslation, renderTranslation, speakLocally } from './translation.js'
import { evaluateYen } from './yen-calculator.js'
import { mountPocket, renderPocket, showDayTickets } from './pocket.js'

const root = document.querySelector('#contenido')
const dialog = document.querySelector('#detalle')
const photoDialog = document.querySelector('#foto-grande')
const chip = document.querySelector('#offline-chip')
const toast = document.querySelector('#mensaje')
const updateNotice = document.querySelector('#guide-update')
const storeKey = 'japon2027-progreso-v1'
const flightRefKey = 'japon2027-vuelos-reservas-v1'
const flights = [
  {group:'IDA · LUNES 25 Y MARTES 26 DE ENERO',date:'25 ene',route:'Santiago (SCL) → Nueva York (JFK)',code:'LA 532',departure:'23:55',arrival:'09:30 · martes 26',airline:'LATAM',note:'Llegada al día siguiente según la fecha local de Nueva York.'},
  {group:'IDA · CONTINÚA EL MARTES 26 DE ENERO',date:'26 ene',route:'Nueva York (JFK) → Tokio (Haneda, HND)',code:'LA 7464',departure:'12:50',arrival:'17:15 · miércoles 27',airline:'Japan Airlines (operado por JAL)',note:'Conexión en JFK: 3 h 20 min entre vuelos. Confirmen terminal y manejo del equipaje con la aerolínea.'},
  {group:'REGRESO · JUEVES 18 DE FEBRERO',date:'18 feb',route:'Tokio (Haneda, HND) → Nueva York (JFK)',code:'LA 7466',departure:'19:45',arrival:'18:40 · jueves 18 (hora local de Nueva York)',airline:'Japan Airlines (operado por JAL)',note:'Día y hora clave de salida desde Tokio.'},
  {group:'REGRESO · JUEVES 18 DE FEBRERO',date:'18 feb',route:'Nueva York (JFK) → Lima (LIM)',code:'LA 2469',departure:'22:55',arrival:'06:55 · viernes 19',airline:'LATAM Perú',note:'Conexión en JFK: 4 h 15 min.'},
  {group:'REGRESO · VIERNES 19 DE FEBRERO',date:'19 feb',route:'Lima (LIM) → Santiago (SCL)',code:'LA 651',departure:'12:30',arrival:'17:00',airline:'LATAM',note:'Llegada final a Santiago.'}
]
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const keyFor = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
const dateLabel = iso => new Intl.DateTimeFormat('es-CL',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(iso + 'T12:00:00Z'))
const japanDate = () => {
  const parts = new Intl.DateTimeFormat('en',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
  return ['year','month','day'].map(type => parts.find(part => part.type === type).value).join('-')
}
const statusText = {visited:'Visitado',skipped:'Descartado',pending:'Pendiente'}
const photoCredit = [
  ['Tokio · David Kernan','Minato_City,_Tokyo,_Japan.jpg','CC BY 4.0','by/4.0'],
  ['Kioto · Piet Parkiet','Yasaka_Pagode.jpg','CC BY 4.0','by/4.0'],
  ['Osaka · 663highland','Osaka_Castle_03bs3200.jpg','CC BY 2.5','by/2.5'],
  ['Nara · Balon Greyjoy','20190121_Nara_deer-8.jpg','CC0 1.0','zero/1.0'],
  ['Kobe · Dudva','Kobe_skyline_and_Harbor_Highway.jpg','CC0 1.0','zero/1.0'],
  ['Minoh · 663highland','Minoh_Falls_Minoh_Osaka_pref_Japan08s3.jpg','CC BY 2.5','by/2.5']
]
let trip, byPlace, byDay, byMap, byCity, state
let offline = {available:false,count:0,total:0,busy:false,message:''}
let toastTimer
let filters = {city:'',query:'',day:'',category:''}
let activePlace
let installPrompt
let pendingWorker
let cleanPage
let editingOrder = ''
const pesos = amount => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(amount)
const yen = amount => new Intl.NumberFormat('es-CL',{style:'currency',currency:'JPY'}).format(amount)

const today = () => {
  const now = japanDate()
  return trip.days.find(day => day.date && day.date >= now)
}
const dayLabel = day => day.date ? dateLabel(day.date) : day.label
const currentDay = day => day?.date === japanDate()
const mapHref = (map, anchor) => '#plano/' + map.id + (anchor ? '/' + anchor : '')
const placesOf = day => day.places.map(id => byPlace.get(id))
const itineraryGroups = () => trip.maps.flatMap(map => map.phases?.length
  ? map.phases.map(phase => ({...phase,map,days:trip.days.filter(day => day.phase === phase.id)}))
  : [{id:map.id,name:map.name,map,days:trip.days.filter(day => day.map === map.id)}])
  .filter(group => group.days.length)
  .sort((a,b) => a.days[0].date.localeCompare(b.days[0].date))
const itineraryGroupOf = day => day.phase ?? day.map
const mapAnchorForDay = day => 'jornada-' + day.id
const mapAnchorForPlace = place => 'lugar-' + place.id
const placeCategories = place => [place.category,...(place.otherCategories ?? [])]
const statusOf = place => state.marks[place.id] ?? 'pending'
const favorite = place => state.favorites.includes(place.id)
const btn = (label, href, style = '') => `<a class="btn ${style}" href="${safe(href)}">${safe(label)}</a>`
const out = (label, href, style = '') => `<a class="btn ${style}" href="${safe(href)}" target="_blank" rel="noopener noreferrer">${safe(label)} ↗</a>`
const tag = value => `<span class="icon" aria-hidden="true">${safe(value)}</span>`
const options = (items, current) => items.map(([val, label]) => `<option value="${safe(val)}"${val === current ? ' selected' : ''}>${safe(label)}</option>`).join('')
const pageHead = (caption,title,description) => `<header class="page-head"><p class="kicker">${safe(caption)}</p><h1>${safe(title)}</h1><p class="muted">${safe(description)}</p></header>`
const foot = `<footer class="footer"><span>Japón 2027 · Guía de viaje familiar</span></footer>`

function cleanState(value) {
  const marks = Object.fromEntries(Object.entries(value?.marks ?? {}).filter(([id,status]) => byPlace.has(id) && ['visited','skipped'].includes(status)))
  const favorites = Array.isArray(value?.favorites) ? [...new Set(value.favorites.filter(id => byPlace.has(id)))] : []
  const orders = {}
  for (const [id, order] of Object.entries(value?.orders ?? {})) {
    const blocks = byDay.get(id)?.blocks
    if (blocks && Array.isArray(order) && order.length === blocks.length && new Set(order).size === blocks.length &&
        order.every(index => Number.isInteger(index) && index >= 0 && index < blocks.length)) orders[id] = order
  }
  const rate = Number(value?.rate)
  return {marks,favorites,orders,rate:rate > 0 && rate <= 1000 ? rate : 6.34,theme:['light','dark'].includes(value?.theme) ? value.theme : 'auto'}
}
function readState() {
  try {return cleanState(JSON.parse(localStorage.getItem(storeKey)))}
  catch {return cleanState(null)}
}
function saveState() {
  try {localStorage.setItem(storeKey,JSON.stringify(state))}
  catch {message('El navegador bloqueó el almacenamiento. Exporta el progreso antes de salir.')}
}
function message(text) {
  clearTimeout(toastTimer)
  toast.textContent = text
  toast.hidden = false
  toastTimer = setTimeout(() => {toast.hidden = true},4500)
}
async function copyLocation(text) {
  if (!text) return
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text)
    else {
      const field=document.createElement('textarea')
      field.value=text;field.setAttribute('readonly','');field.style.position='fixed';field.style.opacity='0'
      document.body.append(field);field.select()
      const copied=document.execCommand('copy');field.remove()
      if (!copied) throw new Error('copy unavailable')
    }
    message('Ubicación copiada. Puedes pegarla en el mapa o enviarla al grupo.')
  } catch {message('No se pudo copiar. Mantén presionada la ubicación para seleccionarla.')}
}
function matchRoute() {
  const [section = 'inicio', id = '', anchor = ''] = location.hash.slice(1).split('/')
  if (section === 'plano' && byMap.has(id)) return {section,id,anchor}
  if (section === 'a-mano') return {section,id,anchor}
  if (section === 'preparar' && id === 'precios') return {section:'calculadora'}
  return ['inicio','itinerario','mapas','mapa-calles','traducir','preparar','calculadora','vuelos','creditos','variantes'].includes(section) ? {section,id} : {section:'inicio',id:''}
}

function homePage() {
  const day = today()
  const start = trip.days.find(d => d.date)?.date
  const remaining = Math.max(0,Math.round((Date.parse(start)-Date.parse(japanDate()))/86400000))
  const visited = Object.values(state.marks).filter(x => x === 'visited').length
  const pct = Math.round(visited/trip.places.length*100)
  const caption = remaining ? `${remaining} ${remaining === 1 ? 'día' : 'días'}` : (day ? 'En Japón' : 'Viaje finalizado')
  return `
    <section class="hero" aria-labelledby="inicio-titulo"><img src="media/tokyo.jpg" alt="" fetchpriority="high">
      <div class="wrap hero-content">
        <p class="kicker">28 de enero – 17 de febrero</p>
        <h1 class="hero-title" id="inicio-titulo">Japón <em>2027</em></h1>
        <p class="hero-copy">Los mapas y panoramas de nuestro viaje en familia, listos para llevar en el bolsillo.</p>
        <div class="actions">
          ${btn(currentDay(day) ? 'Ver plan de hoy' : 'Ver itinerario',day ? '#itinerario/'+day.id : '#itinerario','light-button')}
          ${btn('Abrir mapas','#mapas','ghost')}
        </div>
      </div>
      <p class="hero-credit">Minato, Tokio · <a href="#creditos">David Kernan</a></p>
    </section>
    <div class="wrap">
      <section class="home-tools" aria-labelledby="herramientas">
        <div class="section-head"><h2 id="herramientas">Herramientas</h2></div>
        <div class="home-tools-grid">
          <a class="card home-tool" href="#mapa-calles">${tag('⌖')}<div><h3>Mapa de calles</h3><p class="small muted">Lugares y mapas por zona</p></div></a>
          <a class="card home-tool" href="#traducir">${tag('文')}<div><h3>Traductor</h3><p class="small muted">Español y japonés con voz</p></div></a>
          <a class="card home-tool" href="#calculadora">${tag('¥')}<div><h3>Calculadora</h3><p class="small muted">Yenes a pesos chilenos</p></div></a>
        </div>
        ${btn('Entradas y direcciones','#a-mano/entradas','pocket-entry')}
      </section>
      <a class="card flight-shortcut" href="#vuelos"><span class="icon" aria-hidden="true">✈️</span><span><b>Vuelos de ida y regreso</b><small class="muted">SCL · JFK · HND · LIM · horarios y códigos de vuelo</small></span><span aria-hidden="true">→</span></a>
      <div class="summary-grid">
        <article class="quick">${tag('◷')}<div><span class="kicker">Primer día del itinerario</span><p class="display">${caption}</p><p class="muted small">${dayLabel(trip.days[0])} · Tokio</p></div></article>
        <article class="quick">${tag('⌖')}<div><span class="kicker">${currentDay(day) ? 'Hoy en Japón' : 'Próximo día con fecha'}</span><p class="display">${safe(day?.title ?? 'Viaje finalizado')}</p>${day ? `<a class="small" href="#itinerario/${day.id}">${safe(dayLabel(day))} →</a>`:''}</div></article>
        <article class="quick">${tag('✓')}<div><span class="kicker">Lugares visitados</span><p class="display">${visited} / ${trip.places.length}</p><p class="muted small">${pct}% del viaje</p></div></article>
      </div>
      <section class="section" aria-labelledby="destinos"><div class="section-head"><h2 id="destinos">Nuestros destinos</h2><a href="#mapas">Todos los mapas →</a></div>
        <div class="grid three">${trip.destinations.map(city => `
          <a class="tile" href="#mapas/${city.id}"><img loading="lazy" src="${safe(city.image)}" style="object-position:${safe(city.position)}" alt="${safe(city.caption)}">
          <div><span class="display">${safe(city.name)}</span><small>${safe(city.date)}</small></div>
          <span class="jp" lang="ja">${safe(city.jp)}</span></a>`).join('')}</div>
      </section>
      <section class="section grid two" aria-label="Próximamente">
        <article class="card notice">${tag('🚉')}<div><h3>Traslados</h3><p class="small muted">Próximamente</p></div></article>
        <article class="card notice">${tag('🎟️')}<div><h3>Reservas</h3><p class="small muted">Próximamente</p></div></article>
      </section>
    </div>`
}

function blockHTML(block, controls = '') {
  return `<li class="block">
    <p>${block.window || !block.start || !block.end ? safe(blockTime(block)) :
      `<time datetime="${safe(block.start)}">${safe(block.start)}</time>–<time datetime="${safe(block.end)}">${safe(block.end)}</time>`}</p>
    <div><h3>${safe(block.activity)}</h3>${block.note ? `<p class="muted small">${safe(block.note)}</p>` : ''}${controls}</div>
  </li>`
}
function dayOverview(day, order) {
  if (!day.blocks?.length) return `<div class="day-overview day-overview-pending" aria-label="Resumen del día"><span>🗓️ Fechas y horarios por confirmar</span><span>Las paradas están en el mapa y el orden puede cambiar.</span></div>`
  const blocks = order.map(index => day.blocks[index]).filter(Boolean)
  const start = blocks[0]?.start, end = blocks.at(-1)?.end
  const window = start && end ? start+'–'+end : start ? start+' · salida flexible' : 'Mañana · tarde flexible'
  const keyBlocks = blocks.filter(block => /reserva|reservar|entrada|programa publicado|ceremonia|actuación|actuacion|última entrada|ultima entrada|salir a más tardar|salir a mas tardar|comprar seis|tour/i.test(`${block.activity} ${block.note ?? ''}`))
  const keyNames = [...new Set(keyBlocks.map(block => block.activity.replace(/\s*\([^)]*\)\s*/g,' ').trim()))].slice(0,2)
  return `<section class="day-overview" aria-label="Resumen rápido del día">
    <div class="day-overview-facts"><span>🕒 <b>${safe(window)}</b></span><span>📍 <b>${blocks.length} bloques</b></span>${keyBlocks.length ? `<span>🎟️ <b>${keyBlocks.length} punto${keyBlocks.length===1?'':'s'} clave${keyBlocks.length===1?'':'s'}</b></span>` : ''}</div>
    ${keyNames.length ? `<details><summary>Horarios y reservas clave</summary><ul>${keyNames.map(name=>`<li>${safe(name)}</li>`).join('')}</ul></details>` : ''}
  </section>`
}
function placePlanWindow(place, day) {
  const blocks = (place.blocks ?? []).map(index=>day?.blocks?.[index]).filter(Boolean)
  if (!blocks.length) return ''
  if (blocks.some(block => block.window || !block.start || !block.end)) {
    return `<p class="place-plan-window"><b>En el plan familiar.</b> ${safe(blocks.map(blockTime).filter(Boolean).join(' · '))}</p>`
  }
  const total = blocks.reduce((sum,block)=>{
    const [sh,sm]=block.start.split(':').map(Number),[eh,em]=block.end.split(':').map(Number)
    return sum + Math.max(0,eh*60+em-(sh*60+sm))
  },0)
  const duration = total >= 60 ? `${Math.floor(total/60)} h${total%60 ? ` ${total%60} min` : ''}` : `${total} min`
  return `<p class="place-plan-window"><b>En el plan familiar.</b> ${safe(blocks[0].start)}–${safe(blocks.at(-1).end)} · ${safe(duration)} asignados.</p>`
}
function itineraryLegs(day) {
  const stops = routeStops(day,byPlace)
  if (stops.length < 2) return ''
  return `<details class="drawer day-legs"><summary>Distancias y traslados entre paradas</summary>
    <p class="small muted">Estimaciones orientativas. Las distancias en línea recta describen la separación en el mapa. Los tiempos pueden variar por accesos, esperas y ritmo del grupo.</p>
    <ol class="route-list">${stops.slice(1).map((place,index) => `
      <li><b>${safe(stops[index].title)} → ${safe(place.title)}</b>
        <span class="small muted">${safe(describeLeg(day,index,stops))}</span></li>`).join('')}</ol>
  </details>`
}

function itineraryPage(id) {
  const active = byDay.get(id) ?? today() ?? trip.days[0]
  const currentMap = byMap.get(active.map)
  const activeGroup = itineraryGroupOf(active)
  const next = trip.days[trip.days.indexOf(active) + 1]
  const days = trip.days.filter(day => itineraryGroupOf(day) === activeGroup)
  const order = state.orders[active.id] ?? active.blocks.map((_,index) => index)
  const places = placesOf(active)
  const editing = editingOrder === active.id
  return `<div class="wrap">
    ${pageHead('Enero y febrero · 2027','Itinerario','Horarios en Japón. Revisa el plan de cada día, los tiempos entre paradas y las alternativas.')}
    <div class="actions trip-review-actions">${btn('Revisión y variantes','#variantes')}</div>
    <nav class="tabs" aria-label="Fases y destinos del itinerario">${itineraryGroups().map(group =>
      `<a class="btn tab" href="#itinerario/${group.days[0].id}"${group.id === activeGroup ? ' aria-current="page"' : ''}>${safe(group.name)}</a>`
    ).join('')}</nav>
    <div class="itinerary">
      <nav class="day-list" aria-label="Días del bloque">${days.map(day => `
        <a class="day-link" href="#itinerario/${day.id}"${day.id === active.id ? ' aria-current="date"' : ''}>
          <span class="small muted">${safe(dayLabel(day))}</span><strong>${safe(day.title)}</strong>
        </a>`).join('')}</nav>
      <article class="card" aria-labelledby="dia-titulo">
        <p class="kicker">${safe(dayLabel(active))}${currentDay(active) ? ' · Hoy' : ''}</p>
        <h2 id="dia-titulo">${safe(active.title)}</h2><p>${safe(active.summary)}</p>
        ${active.note ? `<p class="muted small">${safe(active.note)}</p>` : ''}
        ${active.nextDay ? btn('Continuar con el siguiente bloque','#itinerario/'+active.nextDay) : ''}
        ${active.base ? `<p class="muted small">${safe(active.base)}</p>` : ''}
        ${dayOverview(active,order)}
        ${active.planB ? `<details class="drawer day-variants">
          <summary>Plan A y Plan B</summary>
          <p><strong>Plan A</strong> · El horario que aparece en este día.</p>
          <p><strong>Plan B</strong> · ${safe(active.planB.title)}</p>
          <p class="muted small">${safe(active.planB.text)}</p>
        </details>` : ''}
        ${order.length > 1 ? `<button class="btn order-toggle" data-action="edit-order" data-day="${active.id}" type="button" aria-pressed="${editing}">${editing ? 'Terminar de ordenar' : 'Editar orden'}</button>` : ''}
        ${order.length ? `<ol class="timeline">${order.map((index, position) => blockHTML(active.blocks[index],
          editing ? `<div class="order-actions">
            <button class="btn" type="button" data-move="-1" data-index="${index}" data-day="${active.id}"${position === 0 ? ' disabled' : ''} aria-label="Subir ${safe(active.blocks[index].activity)}">↑</button>
            <button class="btn" type="button" data-move="1" data-index="${index}" data-day="${active.id}"${position === order.length-1 ? ' disabled' : ''} aria-label="Bajar ${safe(active.blocks[index].activity)}">↓</button>
          </div>` : '')).join('')}</ol>` : ''}
        ${itineraryLegs(active)}
        ${places.length ? `<h3>Lugares del día</h3><div class="place-pills">${places.map(place => `
          <button class="btn" type="button" data-place="${place.id}">
            <span aria-hidden="true">${safe(place.icon)}</span> ${safe(place.title)}
          </button>`).join('')}</div>` : ''}
        <div class="actions">${btn('Abrir mapa ilustrado',mapHref(currentMap,mapAnchorForDay(active)),'primary-button')}${next && !active.nextDay ? btn('Día siguiente','#itinerario/'+next.id) : ''}
          ${active.review ? btn('Ver variantes de este día','#variantes/'+active.id) : ''}
          <a class="btn" data-day-tickets="${safe(active.id)}" href="#a-mano/entradas/${safe(active.id)}" hidden></a>
        </div>
      </article>
    </div>
  </div>`
}

function reviewPage(id) {
  return `<div class="wrap">
    ${pageHead('Japón 2027','Revisión y variantes','Opciones para conversar en familia. Los horarios y recorridos del itinerario son el punto de partida.')}
    <section class="card trip-decisions" aria-labelledby="review-priorities">
      <h2 id="review-priorities">Qué decidir primero</h2>
      <ol class="route-list">
        <li><b>Trenes y equipaje</b><span>El 2 feb, Nozomi a Kioto por confirmar; el 6, JR hacia Osaka tras almorzar; el 10, regreso a Kioto al final del día como conexión prevista; el 11, Shinkansen Kioto → Tokio por la mañana y llegada cerca del almuerzo, con tren por definir. Para los dos Shinkansen, reserven juntos y midan las maletas. Elijan una estación de llegada cerca de la base.</span>${out('Horarios JR Central','https://global.jr-central.co.jp/en/info/timetable/')} ${out('Equipaje en SmartEX','https://smart-ex.jp/en/entraining/oversized-baggage/')}</li>
        <li><b>Entradas con fecha</b><span>Nintendo en Kioto figura comprado. Antes de intercambiar días, revisen seis cupos para DisneySea, Shibuya Sky, Planets, Ghibli, USJ y Warner. El horario de febrero de USJ y el turno del acuario se comprueban al aparecer en sus calendarios.</span>${btn('Entradas y direcciones','#a-mano/entradas')}</li>
        <li><b>Descanso y compras</b><span>Dejen libres la tarde del 1 feb en Ginza y la del 15 en Ikebukuro. El 11 es día de tren y llegada: almuerzo cerca de la base, jardín si queda tiempo y cena en Shinjuku.</span></li>
        <li><b>Festival de Año Nuevo Lunar en Kobe</b><span>El Año Nuevo Lunar en China cae el sábado 6. Ese día, quédense en Osaka al llegar: paseo y cena en Minami, o las luces del Castillo de Osaka como alternativa. Nankinmachi anunció su festival para el domingo 7 y del 11 al 14. Para ir el 7, pueden cambiar Nara al lunes 8.</span>${out('Anuncio de Nankinmachi','https://www.nankinmachi.or.jp/index.php/news/detail/171')} ${out('Luces del Castillo de Osaka','https://osaka-info.jp/en/event/osaka-castle-illuminage2026/')}</li>
        <li><b>Qué falta si quieren completar el viaje</b><span>El Castillo de Osaka es la visita grande que compite con Minoh y Kobe. En Nara cabe Nigatsudō o Kasuga Taisha si recortan Osaka Sur. En Tokio, la selección del museo de Ueno y el tour de Fuji necesitan una decisión del grupo.</span></li>
      </ol>
    </section>
    ${itineraryGroups().map(group => `<section class="section variants-group">
      <div class="section-head"><h2>${safe(group.name)}</h2><span class="small muted">${safe(group.dates ?? group.map.dates)}</span></div>
      ${group.days.filter(day=>day.review).map(day => `<details class="drawer variant-card" id="revision-${safe(day.id)}"${id===day.id?' open':''}>
        <summary>${safe(dayLabel(day))} · ${safe(day.title)}</summary>
        <div class="variant-content">
          <h3>${safe(day.review.title)}</h3>
          <p>${safe(day.review.main)}</p>
          <p><b>Si quieren variar.</b> ${safe(day.review.change)}</p>
          ${itineraryLegs(day)}
          <div class="actions">${btn('Abrir itinerario','#itinerario/'+day.id,'primary-button')}${btn('Abrir mapa',mapHref(group.map,mapAnchorForDay(day)))}</div>
          ${day.review.sources?.length ? `<p class="small muted">Fuentes de referencia ${day.review.sources.map((url,index)=>`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer" aria-label="Fuente ${index+1} · ${safe(day.title)}">${index+1} ↗</a>`).join(' · ')}</p>` : ''}
        </div>
      </details>`).join('')}
    </section>`).join('')}
  </div>`
}

function mapPage(id) {
  const city = byCity.get(id)
  const maps = city ? trip.maps.filter(map => map.dest.includes(city.id)) : trip.maps
  const dayOptions = trip.days.filter(day => !city || day.dest.includes(city.id))
  const categories = [...new Set(trip.places.filter(place => !city || place.dest === city.id).flatMap(placeCategories))]
    .sort((a,b) => a.localeCompare(b,'es'))
  filters.city = city?.id ?? ''
  if (!dayOptions.some(day => day.id === filters.day)) filters.day = ''
  if (!categories.includes(filters.category)) filters.category = ''
  return `<div class="wrap">
    ${pageHead('Mapas ilustrados',city?.name ?? 'Mapas y lugares','Abre un plano para ampliar, desplazar y tocar sus puntos. Aquí puedes buscar lugares y guardar tu progreso.')}
    <div class="actions tool-link-row">${btn('Abrir mapa de calles','#mapa-calles','primary-button')}</div>
    <nav class="tabs" aria-label="Filtrar por destino">${[['','Todos'],...trip.destinations.map(city => [city.id,city.name])].map(([key,title]) =>
      `<a class="btn tab" href="#mapas${key ? '/'+key : ''}"${key === filters.city ? ' aria-current="page"' : ''}>${safe(title)}</a>`).join('')}</nav>
    <section class="map-section grid ${maps.length === 1 ? 'one' : 'two'}" aria-label="Planos">${maps.map(map => `<article class="card map-card">
      ${mapCover(map)}
      <p class="kicker">${safe(map.dates)}</p><h3>${safe(map.name)}</h3>
      <div class="actions">${btn('Abrir plano interactivo',mapHref(map),'primary-button')}<a class="standalone-link small" href="${safe(absolute(map.file))}" target="_blank" rel="noopener noreferrer">Abrir aparte ↗</a></div>
    </article>`).join('')}</section>
    <section class="section" aria-labelledby="lugares-titulo">
      <div class="section-head"><h2 id="lugares-titulo">Lugares</h2></div>
      <div class="filters" role="search" aria-label="Buscar lugares">
        <label>Nombre<input id="f-query" type="search" placeholder="Asakusa, Nintendo…" autocomplete="off" enterkeyhint="search" value="${safe(filters.query)}"></label>
        <label>Día<select id="f-day">${options([['','Todos los días'],...dayOptions.map(day => [day.id,dayLabel(day)+' · '+day.title])],filters.day)}</select></label>
        <label>Categoría<select id="f-category">${options([['','Todas'],...categories.map(value => [value,value])],filters.category)}</select></label>
      </div>
      <div class="search-feedback"><p id="results-count" class="muted small" role="status"></p>
      <button type="button" class="btn" data-action="clear-place-search" hidden>Limpiar búsqueda</button></div>
      <div id="results" class="results grid two"></div>
    </section>
  </div>`
}

function mapCover(map) {
  const cover = absolute(map.file) + '#vista-previa'
  return `<a class="cover cover-${safe(map.id)}" href="${safe(mapHref(map))}" aria-label="Abrir plano de ${safe(map.name)}">
    <iframe src="${safe(cover)}" title="Vista previa de ${safe(map.name)}" loading="lazy" tabindex="-1" inert aria-hidden="true"></iframe>
  </a>`
}
function renderPlaces() {
  const list = document.querySelector('#results')
  if (!list) return
  const eligible = trip.places.filter(place => (!filters.city || place.dest === filters.city)
    && (!filters.day || place.day === filters.day)
    && (!filters.category || placeCategories(place).includes(filters.category)))
  const items = findPlaces(eligible, filters.query, place => byDay.get(place.day)?.title)
  document.querySelector('[data-action="clear-place-search"]').hidden = !filters.query && !filters.day && !filters.category
  document.querySelector('#results-count').textContent = `${items.length} ${items.length === 1 ? 'lugar' : 'lugares'}`
  list.innerHTML = items.map(place => {
    const day = byDay.get(place.day)
    const schedule = day ? dayLabel(day) : place.when || 'Día por definir'
    return `<article class="card place-card">
      <button class="place-open" type="button" data-place="${place.id}">${tag(place.icon)}<span>
      <strong>${safe(place.title)}</strong><small class="muted">${safe(byCity.get(place.dest).name)} · ${safe(schedule)}</small></span></button>
      <button class="star" type="button" data-fav="${place.id}" aria-label="Favorito · ${safe(place.title)}" aria-pressed="${favorite(place)}">${favorite(place) ? '★' : '☆'}</button>
    </article>`
  }).join('') || '<p class="muted">Prueba con un nombre más corto o limpia la búsqueda.</p>'
}

function googleMap(place) {
  const query = place.coords?.every(n => Number.isFinite(n)) ? place.coords.join(',') : `${place.title}, ${byCity.get(place.dest).name}, Japón`
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
}
function admissionHTML(place) {
  const entry = place.admission
  if (!entry) return ''
  if (typeof entry.amount !== 'number') return `<p class="small muted"><b>${safe(entry.label)}.</b> ${safe(entry.note)}</p>`
  const range = (format,rate) => {
    const low = format(entry.amount * rate)
    if (entry.max) return low + '–' + format(entry.max * rate)
    return (entry.from ? 'Desde ' : '') + low
  }
  const price = entry.amount === 0 ? 'Gratis' : range(yen,1) + ' por adulto'
  const clp = entry.amount ? `<br>Aprox. ${range(pesos,state.rate)} CLP por persona · ${range(pesos,state.rate*6)} CLP por 6 adultos.` : ''
  return `<p class="small muted"><b>${safe(entry.label)}.</b> ${price}.${clp}${entry.note ? '<br>' + safe(entry.note) : ''}</p>`
}
function openPlace(place, restore) {
  if (!place) return
  activePlace = place
  const day = byDay.get(place.day)
  const blocks = (place.blocks ?? []).map(index => day?.blocks?.[index]).filter(Boolean)
  const map = byMap.get(place.map)
  const photos = place.photos ?? []
  const section = [byCity.get(place.dest).name,day ? dayLabel(day) : place.when,place.category].filter(Boolean).join(' · ')
  dialog.innerHTML = `<div class="dialog-head">
    <div><p class="kicker">${safe(section)}</p><h2 id="ficha-titulo">${tag(place.icon)} ${safe(place.title)}</h2></div>
    <form method="dialog"><button class="btn close" aria-label="Cerrar ficha" autofocus>×</button></form>
    </div><div class="dialog-body">
      ${place.optional ? '<p class="small muted">Alternativa del itinerario</p>' : ''}
      ${place.otherCategories?.length ? `<p class="small muted">${safe(place.otherCategories.join(' · '))}</p>` : ''}
      ${photos.length ? `<div class="place-photos" aria-label="Fotos del lugar">${photos.map(photo => `<figure>
        <button class="place-photo-open" type="button" data-photo-file="${safe(photo.file)}" data-photo-caption="${safe(photo.caption)}" aria-label="Ampliar foto: ${safe(photo.caption)}"><img src="${safe(photo.file)}" alt="${safe(photo.caption)}"></button>
        <figcaption>${safe(photo.caption)}</figcaption>
      </figure>`).join('')}</div>
      ` : ''}
      ${place.description ? `<p>${safe(place.description)}</p>` : ''}
      ${place.tip ? `<p class="muted small"><b>Para la visita.</b> ${safe(place.tip)}</p>` : ''}
      ${placePlanWindow(place,day)}
      ${admissionHTML(place)}
      ${place.addressJa || place.address || place.coords?.every(Number.isFinite) ? `<section class="place-location" aria-label="Ubicación del lugar"><div><b>${place.addressJa || place.address ? 'Dirección' : 'Ubicación'}</b><p>${safe(place.addressJa || place.address || place.coords.map(n=>Number(n).toFixed(5)).join(', '))}</p></div>${place.coords?.every(Number.isFinite) ? `<button class="btn" type="button" data-action="copy-location" data-copy-location="${safe(place.addressJa || place.address || place.coords.join(', '))}">${place.addressJa || place.address ? 'Copiar dirección' : 'Copiar coordenadas'}</button>` : ''}</section>` : ''}
      ${place.visitInfo || place.infoSource ? `<details class="drawer practical-details"><summary>Horario, reserva y consejos</summary>
        ${place.visitInfo?.hours ? `<p><b>Horario.</b> ${safe(place.visitInfo.hours)}</p>` : ''}
        ${place.visitInfo?.booking ? `<p><b>Reserva.</b> ${safe(place.visitInfo.booking)}</p>` : ''}
        ${place.visitInfo?.advice ? `<p><b>Ten en cuenta.</b> ${safe(place.visitInfo.advice)}</p>` : ''}
        ${place.infoSource ? `<p><a href="${safe(place.infoSource)}" target="_blank" rel="noopener noreferrer">Información oficial del lugar ↗</a></p>` : ''}
      </details>` : ''}
      ${blocks.length || place.note ? `<details class="drawer"><summary>Horario y plan familiar</summary>
         ${blocks.length ? `<ul class="timeline">${blocks.map(block => blockHTML(block)).join('')}</ul>` : ''}
         ${place.note ? `<p class="small muted">${safe(place.note)}</p>` : ''}
      </details>` : ''}
      <div class="actions">${btn('Ver en mapa ilustrado',mapHref(map,mapAnchorForPlace(place)),'primary-button')}
      ${place.coords ? btn('Mapa de calles','#mapa-calles/'+place.id) : ''}${out('Google Maps',googleMap(place))}</div>
      <div><button type="button" class="btn" data-fav="${place.id}" aria-pressed="${favorite(place)}">${favorite(place) ? '★' : '☆'} Favorito</button></div>
    </div>`
  if (!dialog.open) dialog.showModal()
  if (restore) dialog.querySelector(restore)?.focus()
}

function openPhoto(file, caption) {
  const header = document.createElement('div')
  header.className = 'photo-view-head'
  const title = document.createElement('span')
  title.textContent = 'Foto del lugar'
  const form = document.createElement('form')
  form.method = 'dialog'
  const close = document.createElement('button')
  close.type = 'submit'
  close.className = 'btn close'
  close.setAttribute('aria-label','Cerrar foto')
  close.textContent = '×'
  form.append(close)
  header.append(title,form)
  const figure = document.createElement('figure')
  figure.className = 'photo-view'
  const image = document.createElement('img')
  image.src = file
  image.alt = caption
  const text = document.createElement('figcaption')
  text.textContent = caption
  figure.append(image,text)
  photoDialog.replaceChildren(header,figure)
  photoDialog.showModal()
  close.focus()
}

function showPhrases() {
  const search = document.querySelector('#phrase-search')
  const list = document.querySelector('#phrase-list')
  if (!search || !list) return
  const query = keyFor(search.value.trim())
  const groups = new Map()
  for (const phrase of trip.phrases) {
    const [category, spanish, japanese, reading] = phrase
    if (query && !keyFor(phrase.join(' ')).includes(query)) continue
    if (!groups.has(category)) groups.set(category,[])
    groups.get(category).push(`<button class="phrase" type="button" data-phrase="${safe(japanese)}" data-title="${safe(spanish)}">
      ${safe(spanish)}<span lang="ja">${safe(japanese)}</span><small>${safe(reading)}</small></button>`)
  }
  list.innerHTML = [...groups].map(([name,buttons]) =>
    `<div class="grid"><h3>${safe(name)}</h3>${buttons.join('')}</div>`).join('') || '<p class="small muted">No hay frases con esa búsqueda.</p>'
}

const rateField = () => `<label class="field">Pesos chilenos por ¥1 <input id="rate" type="number" inputmode="decimal" min="0.01" max="1000" step="any" value="${state.rate}"></label>`

function calculatorPage() {
  return `<div class="wrap tools-page">
    ${pageHead('Herramientas del viaje','Calculadora de yenes a pesos','Convierte los precios con el tipo de cambio guardado en este dispositivo.')}
      <section class="card calculator-card">
        <label class="field">Monto en yenes <input id="yen-amount" type="text" inputmode="decimal" maxlength="96" placeholder="Ej. (1.500 + 300) × 6"></label>
        <div class="calculator-keys" aria-label="Operaciones de la calculadora">
          ${[['+','Sumar'],['−','Restar'],['×','Multiplicar'],['÷','Dividir'],['(','Abrir paréntesis'],[')','Cerrar paréntesis'],['borrar','Borrar']].map(([key,label]) =>
            `<button class="btn" type="button" data-action="calc-key" data-key="${key}" aria-label="${label}">${key==='borrar' ? 'Borrar' : key}</button>`).join('')}
        </div>
        <p id="calc-result-yen" class="small muted calc-result-yen" hidden></p>
        <output class="conversion-result" id="conversion-result" for="yen-amount rate" aria-live="polite"></output>
        ${rateField()}
        <p class="small muted">Disponible sin conexión.</p>
      </section>
  </div>`
}

function flightPage() {
  const legs = flights.map(flight => `<article class="card flight-leg">
      <div class="flight-leg-head"><span class="kicker">${safe(flight.group)}</span><span class="flight-number">${safe(flight.code)}</span></div>
      <h2>${safe(flight.route)}</h2>
      <div class="flight-times"><p><small>Sale · ${safe(flight.date)}</small><b>${safe(flight.departure)}</b></p><span aria-hidden="true">→</span><p><small>Llega</small><b>${safe(flight.arrival)}</b></p></div>
      <p class="small muted">${safe(flight.airline)}</p>${flight.note ? `<p class="flight-note small">${safe(flight.note)}</p>` : ''}
      <details class="flight-extra"><summary>Preparación de este tramo</summary><ul><li>Revisar terminal, equipaje incluido y hora recomendada de presentación en la reserva.</li><li>En conexiones internacionales, seguir las indicaciones de inmigración, seguridad y conexión del aeropuerto.</li><li>Guardar la tarjeta de embarque después del check-in.</li></ul></details>
    </article>`).join('')
  return `<div class="wrap tools-page">
    ${pageHead('Antes y después del recorrido','Vuelos','Tramos del checklist familiar. Salidas y llegadas se muestran en hora local de cada aeropuerto.')}
    <div class="flight-banner card"><span class="icon" aria-hidden="true">🧳</span><div><b>6 viajeros · 4 reservas de compra</b><p class="small muted">Comprueben que todos los pasajeros estén asociados a sus tramos y que los nombres coincidan con el pasaporte.</p></div></div>
    <section class="section flight-section"><div class="section-head"><h2>Ida y regreso</h2></div><div class="flight-list">${legs}</div></section>
    <section class="card flight-reminders"><h2>Antes de salir</h2><ul><li>Completar el check-in cuando lo habilite cada aerolínea y revisar asientos y equipaje.</li><li>Para la escala en Estados Unidos, llevar la documentación de entrada o tránsito exigida a cada viajero.</li><li>Verificar cambios de horario con LATAM/JAL antes de cada tramo.</li></ul></section>
    <section class="card flight-private"><h2>Localizadores de reserva</h2><p class="small muted">Si quieren tenerlos a mano en este teléfono, pueden guardarlos aquí. Se quedan solo en este navegador y no se sincronizan con los otros viajeros. No ingresen números de pasaporte.</p>
      <div class="flight-ref-grid">${['Reserva A','Reserva B','Reserva C','Reserva D'].map((label,index) => `<label class="field">${label}<input type="password" autocomplete="off" autocapitalize="characters" maxlength="12" data-flight-ref="${index}" value="${safe(loadFlightRefs()[index] ?? '')}" placeholder="Opcional"></label>`).join('')}</div>
      <p class="small" id="flight-ref-status" role="status">Los localizadores se guardan en este dispositivo.</p>
      <div class="actions"><button class="btn" type="button" data-action="toggle-flight-refs">Mostrar localizadores</button><button class="btn" type="button" data-action="clear-flight-refs">Borrar localizadores de este dispositivo</button></div>
    </section>
  </div>`
}
function loadFlightRefs() {
  try {const value = JSON.parse(localStorage.getItem(flightRefKey));return Array.isArray(value) ? value.slice(0,4) : []}
  catch {return []}
}
function saveFlightRef(input) {
  const values = loadFlightRefs()
  values[Number(input.dataset.flightRef)] = input.value.trim().toUpperCase()
  try {localStorage.setItem(flightRefKey,JSON.stringify(values));document.querySelector('#flight-ref-status').textContent = 'Guardado en este dispositivo.'}
  catch {document.querySelector('#flight-ref-status').textContent = 'Este navegador no permitió guardar el localizador.'}
}

const setting = (id, title, content) => `<details class="drawer setting" name="ajustes" id="${id}">
  <summary>${title}</summary><div class="setting-body">${content}</div>
</details>`

function preparePage() {
  return `<div class="wrap tools-page">
    ${pageHead('Japón 2027','Ajustes','Configura la guía en cada teléfono antes del viaje.')}
    <div class="settings-list">
      ${setting('sin-conexion','Guía sin conexión',`
        <p id="offline-status" class="small" role="status"></p>
        <progress id="offline-progress" aria-label="Archivos guardados" max="1" value="0"></progress>
        <div class="actions"><button class="btn primary-button" type="button" data-action="download">Descargar para usar sin señal</button>
        <button class="btn" type="button" data-action="verify">Verificar descarga</button>
        <button class="btn" type="button" data-action="check-update">Buscar actualización</button></div>
        <p class="small muted">${JAPON_OFFLINE.size} · Tres mapas, itinerario y fotos · Versión ${JAPON_OFFLINE.release}</p>`)}
      ${setting('instalar','Instalar en el celular',`<ol>
        <li><b>iPhone.</b> Abre el enlace en Safari y toca <b>Compartir → Agregar a inicio</b>. Activa <b>Abrir como app web</b> si aparece.</li>
        <li><b>Android.</b> En Chrome, toca <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.</li>
        <li>Abre la guía desde el ícono y descárgala desde <b>Ajustes → Guía sin conexión</b>.</li>
      </ol><div><button ${installPrompt ? '' : 'hidden'} class="btn" type="button" data-action="install">Instalar guía</button></div>`)}
      ${setting('mapas-offline','Descargar mapas de calles',`
        <p>En la guía puedes guardar solo las zonas del viaje que necesites.</p>
        <div class="actions">${btn('Abrir mapa de calles','#mapa-calles/local','primary-button')}
        ${out('Instrucciones para Google Maps','https://support.google.com/maps/answer/6291838?co=GENIE.Platform%3DiOS&hl=es')}</div>`)}
      ${setting('idiomas','Idiomas y voz',`
        <p>Descarga español → japonés, japonés → español o ambos. La lectura usa una voz local del teléfono.</p>
        <div class="actions">${btn('Abrir traductor','#traducir/local','primary-button')}
        ${out('Descargar idiomas en Google Traductor','https://support.google.com/translate/answer/6142473?co=GENIE.Platform%3DiOS&hl=es')}
        ${out('Traducir en iPhone','https://support.apple.com/es-cl/guide/iphone/-iphd74cb450f/ios')}</div>`)}
      ${setting('tipo-cambio','Tipo de cambio',`${rateField()}
        <p class="small muted">Este valor se usa en la calculadora y en las fichas de los lugares.</p>`)}
      ${setting('pantalla','Pantalla',`<label class="field">Tema<select id="theme">${options([['auto','Según el dispositivo'],['light','Claro'],['dark','Oscuro']],state.theme)}</select></label>`)}
      ${setting('progreso','Respaldo del progreso',`
        <p>Puedes respaldar tus visitas y favoritos o llevarlos a otro celular con un archivo JSON. Al importar se combinan los registros.</p>
        <div class="actions"><button class="btn" type="button" data-action="export">Exportar progreso</button>
        <button class="btn" type="button" data-action="import">Importar progreso</button>
        <input type="file" id="import-file" accept=".json,application/json" hidden></div>`)}
      ${setting('fuentes','Fuentes y créditos',`<p>Créditos de las fotografías, licencias y fuentes de información de la guía.</p>${btn('Abrir fuentes y créditos','#creditos','')}`)}
    </div>
  </div>`
}
function creditsPage() {
  return `<div class="wrap"><div class="section">
    ${pageHead('Japón 2027','Fuentes y créditos','El programa del viaje puede cambiar. Revisa los avisos y sitios oficiales antes de reservar.')}
    <div class="grid two">
      <section class="card"><h3>Itinerario familiar</h3><p>Tokio conserva sus dos fases en el itinerario y reúne los días 1–12 en un solo mapa interactivo. Kioto y Kansai incorporan el programa de los HTML familiares. El bloque de Kansai va del 6 al 10 de febrero. Los tiempos propuestos y las variantes están en Revisión y variantes.</p></section>
      <section class="card"><h3>Fotografías</h3><ul>${photoCredit.map(([author,file,license,path]) => `<li>
        <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}" target="_blank" rel="noopener noreferrer">${safe(author)}</a> ·
        <a href="https://creativecommons.org/${path.startsWith('zero') ? 'publicdomain' : 'licenses'}/${path}/" target="_blank" rel="noopener noreferrer">${safe(license)}</a>. Tamaño optimizado; recorte en pantalla.</li>`).join('')}</ul></section>
    </div>
  </div></div>`
}

function mapViewer(id, anchor) {
  const map = byMap.get(id)
  const fragment = /^[a-z0-9-]+$/i.test(anchor) ? '#' + anchor : ''
  return `<div class="map-viewer"><iframe src="${safe(absolute(map.file) + fragment)}" title="Plano de ${safe(map.name)}"></iframe></div>`
}

function render(fromNavigation = false) {
  const {section,id,anchor} = matchRoute()
  cleanPage?.()
  cleanPage = undefined
  document.body.dataset.screen = section
  const scrollTop = document.querySelector('.day-list')?.scrollLeft ?? 0
  const nav = {'mapa-calles':'mapas','a-mano':'inicio',variantes:'itinerario'}[section] ?? section
  document.querySelectorAll('[data-nav]').forEach(link => {
    if (link.dataset.nav === nav) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  })
  const views = {inicio:homePage,itinerario:itineraryPage,mapas:mapPage,'mapa-calles':renderStreetMap,
    traducir:() => renderTranslation(trip.phrases.length),preparar:preparePage,calculadora:calculatorPage,vuelos:flightPage,creditos:creditsPage,variantes:reviewPage,'a-mano':renderPocket}
  root.innerHTML = section === 'plano' ? mapViewer(id,anchor) : views[section](id) + foot
  if (section === 'mapa-calles') cleanPage = mountStreetMap(root,trip,id,openPlace)
  if (section === 'traducir') cleanPage = mountTranslation(root,trip.phrases,id === 'local' ? 'local' : undefined)
  if (section === 'a-mano') cleanPage = mountPocket(root,id,anchor,trip.days,dayLabel)
  const dayTickets = root.querySelector('[data-day-tickets]')
  if (dayTickets) showDayTickets(dayTickets,dayTickets.dataset.dayTickets)
  renderPlaces()
  showPhrases()
  updateOffline()
  const list = document.querySelector('.day-list')
  if (list) {
    list.scrollLeft = scrollTop
    const active = list.querySelector('[aria-current]')
    const visible = list.getBoundingClientRect()
    const selected = active.getBoundingClientRect()
    if (selected.left < visible.left || selected.right > visible.right) list.scrollLeft += selected.left - visible.left
  }
  if (fromNavigation) {
    if (dialog.open) dialog.close()
    root.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  if (section === 'variantes' && id) document.getElementById('revision-'+id)?.scrollIntoView({block:'start'})
  if (section === 'preparar' && id) {
    const panel = document.getElementById(id)
    if (panel?.classList.contains('setting')) {
      panel.open = true
      panel.scrollIntoView({block:'start'})
    }
  }
}

function updateOffline() {
  const ready = offline.total > 0 && offline.count === offline.total && offline.available
  chip.dataset.ready = String(ready)
  chip.setAttribute('aria-label',ready ? 'Offline, guía guardada' : 'Offline, descarga de la guía')
  const status = document.querySelector('#offline-status')
  if (!status) return
  status.textContent = offline.message || (ready ? 'Lista sin conexión. Puedes probarla en modo avión.' :
    offline.available ? 'Disponible para descargar.' : 'Inicia la guía desde un enlace HTTPS o desde localhost para descargarla.')
  const bar = document.querySelector('#offline-progress')
  bar.max = offline.total || 1
  bar.value = offline.count
  for (const button of document.querySelectorAll('[data-action="download"],[data-action="verify"]')) {
    button.disabled = !offline.available || offline.busy
  }
}
const offlinePaths = [...JAPON_OFFLINE.shell,...JAPON_OFFLINE.extras]
const absolute = path => JAPON_OFFLINE.assetURL(path, document.baseURI)

async function verifyOffline(showResult = false) {
  if (!offline.available || offline.busy) return
  try {
    const storage = await caches.open(JAPON_OFFLINE.cache)
    const matches = await Promise.all(offlinePaths.map(path => storage.match(absolute(path))))
    offline.total = offlinePaths.length
    offline.count = matches.filter(response => response?.ok).length
    if (showResult) offline.message = offline.count === offline.total ?
      'Descarga verificada. Los mapas, el itinerario y las fotos están guardados.' :
      `Guardados ${offline.count} de ${offline.total} archivos. Completa la descarga con conexión.`
  } catch {
    offline.message = 'No pudimos comprobar el almacenamiento de este navegador.'
  }
  updateOffline()
}
async function setupOffline() {
  if (!window.isSecureContext || !('caches' in window) || !('serviceWorker' in navigator)) return
  offline.message = 'Comprobando el almacenamiento…'
  updateOffline()
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'})
    watchForUpdate(registration)
    if (!registration.active) {
      offline.message = `Guardando la guía (${JAPON_OFFLINE.size}). Mantén abierta la app.`
      updateOffline()
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_,reject) => setTimeout(() => reject(new Error('Service worker no disponible')),120000))
      ])
    }
    offline.message = ''
    offline.available = true
    await verifyOffline()
  } catch {
    offline.message = 'La descarga offline no se pudo activar. Abre la guía en Safari o Chrome, fuera del visor de WhatsApp.'
    updateOffline()
  }
}
function watchForUpdate(registration) {
  const workers = navigator.serviceWorker
  let controller = workers.controller
  workers.addEventListener('controllerchange', () => {
    const previous = controller
    controller = workers.controller
    if (previous && controller && previous !== controller) location.reload()
  })
  const showWaiting = () => {
    if (!registration.waiting || !workers.controller) return
    pendingWorker = registration.waiting
    updateNotice.hidden = false
  }
  const watchInstalling = () => {
    registration.installing?.addEventListener('statechange', showWaiting)
  }
  registration.addEventListener('updatefound', watchInstalling)
  watchInstalling()
  showWaiting()
  const check = () => registration.update().catch(() => {})
  check()
  window.addEventListener('online', check)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && navigator.onLine) check()
  })
}
function applyUpdate(button) {
  if (!pendingWorker) return
  button.disabled = true
  button.textContent = 'Abriendo…'
  pendingWorker.postMessage({type:'APPLY_UPDATE'})
}
async function checkGuideUpdate(button) {
  if (!navigator.onLine || !('serviceWorker' in navigator)) {
    message('Abre la guía con conexión para buscar actualizaciones.')
    return
  }
  button.disabled = true
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) throw new Error('Sin registro')
    await registration.update()
    if (registration.waiting) registration.waiting.postMessage({type:'APPLY_UPDATE'})
    message(registration.installing || registration.waiting ? 'Descargando la actualización…' : 'La guía está al día.')
  } catch {
    message('No se pudo comprobar la actualización. Vuelve a probar con conexión.')
  } finally {
    button.disabled = false
  }
}
async function downloadOffline() {
  if (!offline.available || offline.busy) return
  offline.busy = true
  offline.message = 'Guardando guía… Mantén esta ventana abierta.'
  updateOffline()
  let errorCount = 0
  try {
    const storage = await caches.open(JAPON_OFFLINE.cache)
    for (const path of offlinePaths) {
      const url = absolute(path)
      try {
        const saved = await storage.match(url)
        if (!saved?.ok) {
          const response = await fetch(url,{cache:'reload',signal:AbortSignal.timeout(25000)})
          if (!response.ok) throw new Error(url)
          await storage.put(url,response)
          offline.count += 1
        }
      } catch {
        errorCount++
      }
      offline.message = `Archivos guardados: ${offline.count} de ${offline.total}.`
      updateOffline()
    }
  } catch {
    errorCount++
  }
  offline.busy = false
  await verifyOffline(true)
  if (errorCount && offline.count !== offline.total) {
    offline.message = 'Descarga incompleta. Comprueba la conexión y el espacio, y vuelve a tocar Descargar.'
    updateOffline()
  }
}

function toggleFavorite(id, button) {
  const place = byPlace.get(id)
  if (favorite(place)) state.favorites = state.favorites.filter(value => value !== id)
  else state.favorites.push(id)
  saveState()
  renderPlaces()
  if (dialog.open && activePlace) openPlace(activePlace,'[data-fav]')
  else {
    const nextButton = root.querySelector(`[data-fav="${id}"]`)
    if (button === document.activeElement || !button.isConnected) nextButton?.focus({preventScroll:true})
  }
}
function moveBlock(button) {
  const {day,index,move} = button.dataset
  const source = byDay.get(day)
  const order = [...(state.orders[day] ?? source.blocks.map((_,i) => i))]
  const position = order.indexOf(Number(index))
  const next = position + Number(move)
  if (next < 0 || next >= order.length) return
  ;[order[position],order[next]] = [order[next],order[position]]
  state.orders[day] = order
  saveState()
  render()
  const moved = root.querySelector(`[data-index="${index}"][data-move="${move}"]:enabled`)
  const other = root.querySelector(`[data-index="${index}"]:enabled`)
  ;(moved ?? other)?.focus({preventScroll:true})
  message('Orden guardado en este dispositivo.')
}
function updateConversion() {
  const amount = document.querySelector('#yen-amount')
  const rate = document.querySelector('#rate')
  const result = document.querySelector('#conversion-result')
  const resultYen = document.querySelector('#calc-result-yen')
  if (!amount || !result) return
  resultYen.hidden = true
  result.textContent = ''
  if (!amount.value.trim() || !rate.value || !rate.checkValidity()) return
  try {
    const value = evaluateYen(amount.value)
    resultYen.textContent = `Total: ${yen(value)}`
    resultYen.hidden = false
    result.textContent = `≈ ${pesos(value * rate.valueAsNumber)} CLP`
  } catch (error) {
    resultYen.textContent = error.message
    resultYen.hidden = false
  }
}

function playPhrase() {
  speakLocally(dialog.querySelector('.phrase-display').textContent,'ja',dialog.querySelector('#voice-status'))
}
function insertCalculatorKey(key) {
  const field = document.querySelector('#yen-amount')
  if (key === 'borrar') field.value = ''
  else if (field.value.length < field.maxLength) field.setRangeText(key,field.selectionStart,field.selectionEnd,'end')
  updateConversion()
}
function saveExport() {
  const text = JSON.stringify({format:'japon2027-progreso',version:1,...state},null,2)
  const url = URL.createObjectURL(new Blob([text],{type:'application/json'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'Japon-2027-progreso.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url),60000)
}
async function importProgress(file) {
  if (!file) return
  try {
    if (file.size > 1000000) throw new Error('Archivo demasiado grande')
    const data = JSON.parse(await file.text())
    if (data?.format !== 'japon2027-progreso' || data?.version !== 1) throw new Error('Formato incompatible')
    const incoming = cleanState(data)
    state = cleanState({
      marks:{...state.marks,...incoming.marks},
      favorites:[...state.favorites,...incoming.favorites],
      orders:{...state.orders,...incoming.orders},
      rate:state.rate,
      theme:state.theme
    })
    saveState()
    message('Progreso importado.')
  } catch {
    message('No se pudo importar. Elige un archivo de progreso de Japón 2027.')
  }
}

document.addEventListener('click',event => {
  const button = event.target.closest('button[data-place],button[data-fav],button[data-move],button[data-action],button[data-phrase],button[data-photo-file]')
  if (!button || !trip) return
  if (button.dataset.photoFile) openPhoto(button.dataset.photoFile,button.dataset.photoCaption)
  else if (button.dataset.place) openPlace(byPlace.get(button.dataset.place))
  else if (button.dataset.fav) toggleFavorite(button.dataset.fav,button)
  else if (button.dataset.move) moveBlock(button)
  else if (button.dataset.phrase) {
    activePlace = null
    dialog.innerHTML = `<div class="dialog-head"><h2 id="ficha-titulo">${safe(button.dataset.title)}</h2>
    <form method="dialog"><button class="btn close" aria-label="Cerrar frase" autofocus>×</button></form></div>
    <div class="dialog-body"><p class="phrase-display" lang="ja">${safe(button.dataset.phrase)}</p>
    <div><button class="btn primary-button" type="button" data-action="play-phrase">Escuchar en japonés</button></div>
    <p class="small muted" id="voice-status" role="status"></p></div>`
    dialog.showModal()
  }
  else {
    const handlers = {
      'clear-place-search':() => {
        Object.assign(filters,{query:'',day:'',category:''})
        for (const id of ['f-query','f-day','f-category']) document.getElementById(id).value = ''
        renderPlaces()
        document.getElementById('f-query').focus()
      },
      download:downloadOffline,
      verify:() => verifyOffline(true),
      'check-update':() => checkGuideUpdate(button),
      export:saveExport,
      import:() => document.querySelector('#import-file').click(),
      install:() => installPrompt?.prompt(),
      'apply-update':() => applyUpdate(button),
      'play-phrase':playPhrase,
      'copy-location':() => copyLocation(button.dataset.copyLocation),
      'calc-key':() => insertCalculatorKey(button.dataset.key),
      'toggle-flight-refs':() => {
        const fields = root.querySelectorAll('[data-flight-ref]')
        const reveal = [...fields].some(field => field.type === 'password')
        fields.forEach(field => {field.type = reveal ? 'text' : 'password'})
        button.textContent = reveal ? 'Ocultar localizadores' : 'Mostrar localizadores'
      },
      'clear-flight-refs':() => {
        localStorage.removeItem(flightRefKey)
        root.querySelectorAll('[data-flight-ref]').forEach(field => {field.value='';field.type='password'})
        root.querySelector('#flight-ref-status').textContent = 'Localizadores borrados de este dispositivo.'
      },
      'edit-order':() => {
        editingOrder = editingOrder ? '' : button.dataset.day
        render()
        root.querySelector('.order-toggle')?.focus({preventScroll:true})
      }
    }
    handlers[button.dataset.action]?.()
  }
})
root.addEventListener('input',event => {
  if (event.target.id === 'f-query') {
    filters.query = event.target.value
    renderPlaces()
  }
  else if (event.target.id === 'phrase-search') showPhrases()
  else if (event.target.matches('[data-flight-ref]')) saveFlightRef(event.target)
  else if (event.target.id === 'yen-amount' || event.target.id === 'rate') updateConversion()
})
root.addEventListener('keydown',event => {
  if (event.target.id !== 'f-query' || event.key !== 'Enter' || event.isComposing || !filters.query.trim()) return
  const first = document.querySelector('#results .place-open')
  if (!first) return
  event.preventDefault()
  first.click()
})
document.addEventListener('change',event => {
  const {id,value} = event.target
  const filter = {'f-day':'day','f-category':'category'}[id]
  if (filter) {
    filters[filter] = value
    renderPlaces()
  }
  else if (id === 'place-state' && activePlace) {
    if (value === 'pending') delete state.marks[activePlace.id]
    else state.marks[activePlace.id] = value
    saveState()
    message('Estado guardado.')
    if (matchRoute().section === 'itinerario') {
      const placeButton = root.querySelector(`[data-place="${activePlace.id}"] span`)
      if (placeButton) placeButton.textContent = value === 'visited' ? '✓' : activePlace.icon
    } else renderPlaces()
  }
  else if (id === 'rate') {
    if (event.target.checkValidity() && Number(value) > 0) {
      state.rate = Number(value)
      saveState()
      message('Tipo de cambio guardado.')
    } else event.target.value = state.rate
    updateConversion()
  }
  else if (id === 'theme') {
    state.theme = value
    document.documentElement.dataset.theme = value
    saveState()
  }
  else if (id === 'import-file') {
    const file = event.target.files[0]
    event.target.value = ''
    importProgress(file)
  }
})
dialog.addEventListener('click',event => {
  if (event.target === dialog) dialog.close()
})
photoDialog.addEventListener('click',event => {
  if (event.target === photoDialog) photoDialog.close()
})
dialog.addEventListener('close', () => window.speechSynthesis?.cancel())
window.addEventListener('hashchange',() => {
  if (trip && location.hash !== '#contenido') {
    editingOrder = ''
    render(true)
  }
})
window.addEventListener('pageshow',() => verifyOffline())
window.addEventListener('focus',() => verifyOffline())
window.addEventListener('beforeinstallprompt',event => {
  event.preventDefault()
  installPrompt = event
  const button = document.querySelector('[data-action="install"]')
  if (button) button.hidden = false
})
window.addEventListener('appinstalled',() => {
  installPrompt = null
  const button = document.querySelector('[data-action="install"]')
  if (button) button.hidden = true
})

setupOffline()
try {
  const response = await fetch(absolute('./data/trip.json'))
  if (!response.ok) throw new Error('No se encontró el itinerario.')
  trip = await response.json()
  const byId = items => new Map(items.map(value => [value.id,value]))
  byPlace = byId(trip.places)
  byDay = byId(trip.days)
  byMap = byId(trip.maps)
  byCity = byId(trip.destinations)
  state = readState()
  document.documentElement.dataset.theme = state.theme
  render()
} catch (error) {
  root.innerHTML = '<div class="wrap section"><h1>Guía temporalmente inaccesible</h1><p>Abre el sitio desde Safari o Chrome y, con conexión, vuelve a cargar para guardar la guía.</p></div>'
  console.error(error)
}
