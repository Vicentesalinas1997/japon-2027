import { deletePackage, megabytes, optionalCache, packageStatus, readPackageFile, savePackage } from './tool-storage.js'
import { connectionButtons, connectionMode, googleAccountRow, mountGoogleAccount } from './google-online.js'

let mapProtocol
const colors = ['#a6372e','#236b61','#365a8d','#935586','#a45824','#60538c','#547130']

export function renderStreetMap() {
  return `<div class="wrap tools-page street-page"><header class="page-head">
    <p class="kicker">Calles y lugares del itinerario</p><h1>Mapa de calles</h1>
    <p class="muted">Consulta Google Maps o guarda las calles de una zona para usarlas sin señal.</p>
  </header><section class="card street-card">
    ${connectionButtons()}
    <label class="field">Zona del viaje<select id="street-region" disabled></select></label>
    <div class="street-online-panel" id="street-online-panel" hidden>
      ${googleAccountRow()}
      <form id="street-google-form" action="https://www.google.com/maps/search/" method="get" target="_blank" rel="noopener noreferrer">
        <input type="hidden" name="api" value="1">
        <label class="field">Buscar en Google Maps<input type="search" name="query" id="street-google-query" maxlength="180" placeholder="Ej. estación de Tokio o una dirección" required></label>
        <button class="btn primary-button" type="submit">Buscar</button>
      </form>
      <div class="google-map-shell" id="street-google-shell" hidden>
        <div class="google-map-toolbar"><button class="btn" id="street-google-full" type="button" aria-pressed="false">Pantalla completa</button></div>
        <iframe id="street-google-map" title="Mapa interactivo de Google" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      </div>
      <div class="actions">
        <button class="btn" id="street-show-google" type="button" hidden>Volver a la zona</button>
        <a class="btn" id="street-google" href="https://www.google.com/maps/search/?api=1&amp;query=Jap%C3%B3n" target="_blank" rel="noopener noreferrer">Abrir en Google Maps ↗</a>
      </div>
    </div>
    <div class="street-local-panel" id="street-local-panel" hidden>
    <div class="street-controls">
    <button type="button" id="street-download" class="btn primary-button" disabled>Descargar zona</button>
    <button type="button" id="street-locate" class="btn" disabled>Mi ubicación</button>
    <button type="button" id="street-delete" class="btn" hidden>Quitar descarga</button></div>
    <p id="street-status" class="small muted" role="status">Comprobando zonas guardadas…</p>
    <progress id="street-progress" aria-label="Descarga de zona" hidden></progress>
    <div class="street-stage" id="street-stage" aria-label="Mapa interactivo"></div>
    <p class="small muted street-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://docs.protomaps.com/basemaps/downloads" target="_blank" rel="noopener noreferrer">Base de Protomaps</a></p>
    </div>
    <section class="map-explorer" aria-label="Lugares y rutas de la zona">
      <div class="street-list-head"><label class="field">Lugares de la zona<input type="search" id="street-search" placeholder="Itinerario o punto guardado"></label>
      <a class="btn" href="#mapas">Mapas ilustrados</a></div>
      <div class="street-list" id="street-list"></div>
      <details class="drawer personal-point">
        <summary>Agregar un punto de interés</summary>
        <p class="small muted">Busca el lugar en Google Maps, copia su nombre o dirección aquí y guárdalo. En el mapa offline puedes marcarlo para que aparezca como pin.</p>
        <label class="field">Nombre del lugar<input id="poi-title" maxlength="100" placeholder="Ej. cafetería o mirador"></label>
        <label class="field">Búsqueda/dirección de Google Maps<input id="poi-query" maxlength="180" placeholder="Nombre exacto o dirección"></label>
        <div class="actions"><button class="btn" id="poi-save" type="button">Guardar punto</button>
          <button class="btn" id="poi-place" type="button" hidden>Marcar en mapa offline</button>
          <button class="btn" id="poi-confirm" type="button" hidden>Guardar pin en esta zona</button>
        </div>
        <p class="small muted" id="poi-status" role="status"></p>
      </details>
      <div class="route-planner">
        <p class="kicker">Conectar dos lugares</p>
        <div class="street-controls">
          <label class="field">Desde<select id="route-from"></select></label>
          <label class="field">Hasta<select id="route-to"></select></label>
          <label class="field">Cómo viajar<select id="route-mode"><option value="foot">A pie</option><option value="bike">En bicicleta</option><option value="car">En auto</option></select></label>
        </div>
        <button class="btn primary-button" id="route-open" type="button">Calcular y ver en este mapa</button>
        <div class="route-online-stage" id="route-online-stage" aria-label="Mapa online con la ruta calculada" hidden></div>
        <div id="route-result" class="route-result small" role="status" aria-live="polite"><p id="route-message" class="muted">Elige dos lugares y calcula una ruta. Se dibujará sobre el mapa de calles de la app.</p><details id="route-instructions" hidden></details></div>
        <p class="small muted">Las rutas a pie, en bicicleta o auto requieren internet para calcularse. En Online se dibujan aquí mismo; en Local se muestran sobre el mapa descargado. No hay rutas de tren ni datos de tráfico. FOSSGIS recibe las ubicaciones y las guarda en registros del servidor.</p>
        <p class="small muted route-credit">Rutas: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Informar un error del mapa</a></p>
      </div>
    </section>
  </section></div>`
}

function mapStyle(archiveKey) {
  const vector = (name,type,paint,more = {}) => ({
    id:name+'-'+type,type,source:'basemap','source-layer':name,paint,...more
  })
  return {
    version:8,
    glyphs:new URL('./vendor/glyphs/',import.meta.url).href + '{fontstack}/{range}.pbf',
    sources:{basemap:{type:'vector',url:'pmtiles://'+archiveKey}},
    layers:[
      {id:'background',type:'background',paint:{'background-color':'#d8e9ed'}},
      vector('earth','fill',{'fill-color':'#f6efe0'}),
      vector('landuse','fill',{'fill-color':['match',['get','kind'],'park','#d4e5c8','grass','#dcebd4','forest','#d2e1c5','wood','#d2e1c5','industrial','#e8e1dd','cemetery','#deead5','#efe8d8'],'fill-opacity':.68}),
      vector('water','fill',{'fill-color':'#abcdd9'},{filter:['==',['geometry-type'],'Polygon']}),
      vector('water','line',{'line-color':'#93bdcf','line-width':1.25},{filter:['==',['geometry-type'],'LineString']}),
      vector('buildings','fill',{'fill-color':'#dccfbc','fill-outline-color':'#d4c7b3'},{minzoom:13.35}),
      vector('roads','line',{'line-color':['match',['get','kind'],'highway','#efba81','major_road','#ecc98f','minor_road','#fffcf5','path','#dec5ad','#fbf8f0'],
        'line-width':['interpolate',['linear'],['zoom'],10,.55,13,2.2,16,5]},
        {layout:{'line-join':'round','line-cap':'round'}}),
      vector('roads','line',{'line-color':'#8b8d90','line-width':1.25,'line-dasharray':[2,2]},
        {id:'rail',minzoom:11,filter:['==',['get','kind'],'rail']}),
      vector('places','symbol',{'text-color':'#524944','text-halo-color':'#fffaf0','text-halo-width':1.1},
        {layout:{'text-field':['coalesce',['get','name:es'],['get','name:en'],['get','name']],
          'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],10,10,15,14],
          'symbol-sort-key':['coalesce',['get','min_zoom'],12]},
          filter:['<=',['coalesce',['get','min_zoom'],12],['zoom']]}),
    ],
  }
}

const compare = text => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'')
const closeTo = (c,b) => c[1] >= b[0] && c[1] <= b[2] && c[0] >= b[1] && c[0] <= b[3]
const customPointsKey = 'japon-2027-puntos-personales-v1'
function loadCustomPoints() {
  try {
    const value=JSON.parse(localStorage.getItem(customPointsKey))
    return Array.isArray(value) ? value.filter(point=>point && typeof point.id==='string' && typeof point.region==='string') : []
  } catch { return [] }
}
function storeCustomPoints(points) {
  try { localStorage.setItem(customPointsKey,JSON.stringify(points)) } catch {}
}

export function mountStreetMap(panel, trip, requestedId, onPlace) {
  const $ = id => panel.querySelector('#'+id)
  const select=$('street-region'), download=$('street-download'), locate=$('street-locate'), remove=$('street-delete')
  const stage=$('street-stage'), status=$('street-status'), progress=$('street-progress'), search=$('street-search')
  const googleForm=$('street-google-form'), googleQuery=$('street-google-query')
  const googleLink=$('street-google'), googleMap=$('street-google-map'), googleShell=$('street-google-shell'), googleFull=$('street-google-full')
  const poiTitle=$('poi-title'), poiQuery=$('poi-query'), poiStatus=$('poi-status'), poiSave=$('poi-save'), poiPlace=$('poi-place'), poiConfirm=$('poi-confirm')
  const routeFrom=$('route-from'), routeTo=$('route-to'), routeMode=$('route-mode'), routeOpen=$('route-open')
  const controller=new AbortController()
  mountGoogleAccount(panel,controller.signal).hidden = false
  const dayNumber=new Map(trip.days.map((d,i)=>[d.id,i]))
  let regions, cache, map, routeMap, mode, markers = [], myLocation, mapReady, routeMapReady=false, activePlace, busy=false, viewToken=0
  let customPoints=loadCustomPoints(), editingPointId='', placingPoint=false, selectedPointCoords
  let activeRoute, routeBusy=false, lastRouteRequest=0
  const current=()=>regions?.find(r=>r.id===select.value)
  const spots=()=>trip.places.filter(p=>p.coords && p.streetRegion===current()?.id)
  const customSpots=()=>customPoints.filter(p=>p.region===current()?.id)
  const allSpots=()=>[...spots(),...customSpots()]
  let openPopup

  function stopMap() {
    openPopup?.remove()
    openPopup = undefined
    for (const marker of markers) marker.remove()
    markers = []
    myLocation?.remove()
    myLocation = undefined
    map?.remove()
    map = undefined
    mapReady = false
    locate.disabled = true
  }
  function showSpot(place) {
    activePlace=place
    if (place.custom) return showCustomPoint(place)
    if (!map || !mapReady) { onPlace(place); return }
    openPopup?.remove()
    const popup=document.createElement('div')
    const title=document.createElement('strong')
    title.textContent=place.title
    const detail=document.createElement('button')
    detail.type='button'
    detail.className='btn'
    detail.textContent='Ver ficha'
    detail.addEventListener('click',()=>onPlace(place))
    popup.append(title,detail)
    map.easeTo({center:[place.coords[1],place.coords[0]],zoom:Math.max(map.getZoom(),14)})
    openPopup=new maplibregl.Popup({offset:22}).setLngLat([place.coords[1],place.coords[0]]).setDOMContent(popup).addTo(map)
  }
  function pointQuery(point) {
    return point.query?.trim() || point.title+', Japón'
  }
  function showCustomPoint(point) {
    activePlace=point
    updateRouteOptions(point.id)
    if (mode==='online') {
      const query=pointQuery(point)
      openGoogleMap({query})
      embedGoogleMap({q:query,z:'15'})
      googleShell.hidden=false
      $('street-show-google').hidden=false
      return
    }
    if (!point.coords || !map || !mapReady) {
      poiTitle.value=point.title || ''
      poiQuery.value=point.query || ''
      editingPointId=point.id
      poiPlace.hidden=false
      poiStatus.textContent=point.coords ? 'El mapa offline todavía se está cargando.' : 'Este punto se puede consultar online; márcalo en el mapa offline para agregarle un pin.'
      return
    }
    openPopup?.remove()
    map.easeTo({center:[point.coords[1],point.coords[0]],zoom:Math.max(map.getZoom(),14)})
    const popup=document.createElement('div')
    const title=document.createElement('strong')
    title.textContent=point.title
    const link=document.createElement('a')
    link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pointQuery(point))
    link.target='_blank';link.rel='noopener noreferrer';link.className='small';link.textContent='Buscar en Google Maps'
    popup.append(title,document.createElement('br'),link)
    openPopup=new maplibregl.Popup({offset:22}).setLngLat([point.coords[1],point.coords[0]]).setDOMContent(popup).addTo(map)
  }
  function renderList() {
    const term=compare(search.value.trim())
    const group=allSpots().filter(p=>!term||compare([p.title,p.category,...(p.otherCategories ?? []),p.query].join(' ')).includes(term))
    const list=$('street-list')
    list.replaceChildren()
    const fragment=document.createDocumentFragment()
    for(const place of group) {
      const button=document.createElement('button')
      button.type='button'
      button.className='btn btn-map-place'
      button.textContent=place.title
      button.addEventListener('click',()=>place.custom ? showCustomPoint(place) : mode==='online' ? showOnlineSpot(place) : showSpot(place))
      fragment.append(button)
    }
    list.append(fragment)
    if(!group.length) list.textContent='No hay lugares con esa búsqueda.'
  }
  function addMarkers() {
    markers=allSpots().filter(place=>place.coords).map(place=>{
      const icon=document.createElement('button')
      icon.type='button'
      icon.className='street-pin'
      icon.textContent=place.custom ? '＋' : place.icon || '•'
      icon.style.setProperty('--pin-color',colors[(dayNumber.get(place.day)||0)%colors.length])
      icon.setAttribute('aria-label',place.title)
      icon.title=place.title
      icon.addEventListener('click',event=>{event.stopPropagation();place.custom ? showCustomPoint(place) : showSpot(place)})
      return new maplibregl.Marker({element:icon,anchor:'center'}).setLngLat([place.coords[1],place.coords[0]]).addTo(map)
    })
  }
  function showOnlineSpot(place) {
    activePlace=place
    updateRouteOptions(place.id)
    const query=place.coords ? `${place.coords[0]},${place.coords[1]}` : pointQuery(place)
    openGoogleMap({query})
    embedGoogleMap({q:query,z:'15'})
    googleShell.hidden=false
    $('street-show-google').hidden=false
  }

  function routePoint(value) {
    if (value==='@current') return null
    return allSpots().find(point=>point.id===value)
  }
  function routeAddress(point) {
    if (!point) return ''
    return point.query?.trim() || (point.coords ? `${point.coords[0]},${point.coords[1]}` : `${point.title}, Japón`)
  }
  function routeStatus(message) {
    $('route-message').textContent=message
  }
  function clearRouteOverlay(target) {
    if (!target) return
    for (const id of ['route-line','route-casing','route-endpoints']) if(target.getLayer(id)) target.removeLayer(id)
    if(target.getSource('active-route')) target.removeSource('active-route')
  }
  function showOnlineRouteMap() {
    const stage=$('route-online-stage')
    stage.hidden=false
    if(!globalThis.maplibregl?.Map) {routeStatus('Este navegador no pudo abrir el mapa online. La distancia y las instrucciones siguen disponibles.');return}
    if(routeMap) {
      if(routeMapReady) drawRouteOn(routeMap,false)
      return
    }
    const b=current()?.bounds || [139.535,35.6,139.924,35.771]
    routeMap=new maplibregl.Map({
      container:stage,
      style:{version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm-raster',type:'raster',source:'osm'}]},
      center:[(b[0]+b[2])/2,(b[1]+b[3])/2],zoom:11,
      attributionControl:true,dragRotate:false,pitchWithRotate:false,
    })
    routeMap.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
    routeMap.on('load',()=>{
      routeMapReady=true
      if(activeRoute) drawRouteOn(routeMap,false)
    })
    routeMap.on('error',()=>{if(!routeMapReady)routeStatus('No se pudo cargar el mapa online. Revisa la conexión; la ruta calculada sigue disponible.')})
  }
  function drawRouteOn(target,confined) {
    if(!activeRoute || !target) return false
    const points=activeRoute.geometry.coordinates
    if (!points.length) return false
    if(confined && points.some(([lng,lat])=>!closeTo([lat,lng],current().bounds))) {
      routeStatus(`${activeRoute.summary} · El recorrido sale del área del mapa local. Selecciona una zona que incluya ambos lugares.`)
      return false
    }
    clearRouteOverlay(target)
    const features=[
      {type:'Feature',properties:{kind:'route'},geometry:activeRoute.geometry},
      {type:'Feature',properties:{kind:'start'},geometry:{type:'Point',coordinates:points[0]}},
      {type:'Feature',properties:{kind:'end'},geometry:{type:'Point',coordinates:points.at(-1)}},
    ]
    target.addSource('active-route',{type:'geojson',data:{type:'FeatureCollection',features}})
    target.addLayer({id:'route-casing',type:'line',source:'active-route',filter:['==',['geometry-type'],'LineString'],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#fff9ef','line-width':9,'line-opacity':.95}})
    target.addLayer({id:'route-line',type:'line',source:'active-route',filter:['==',['geometry-type'],'LineString'],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#bd4d70','line-width':5,'line-opacity':.95}})
    target.addLayer({id:'route-endpoints',type:'circle',source:'active-route',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':7,'circle-color':['match',['get','kind'],'start','#237b65','#bd4d70'],'circle-stroke-color':'#fff9ef','circle-stroke-width':2}})
    const lngs=points.map(point=>point[0]), lats=points.map(point=>point[1])
    target.fitBounds([[Math.min(...lngs),Math.min(...lats)],[Math.max(...lngs),Math.max(...lats)]],{padding:54,maxZoom:16,duration:700})
    routeStatus(activeRoute.summary+' · Trazado rosa en el mapa.')
    return true
  }
  function drawRoute() {
    if(!activeRoute) return false
    if(mode==='local' && map && mapReady) return drawRouteOn(map,true)
    if(routeMapReady) return drawRouteOn(routeMap,false)
    showOnlineRouteMap()
    return false
  }
  async function currentCoordinates() {
    if(!navigator.geolocation) throw Error('location')
    return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
      ({coords})=>resolve([coords.latitude,coords.longitude]),
      ()=>reject(Error('location')),
      {timeout:15000,maximumAge:30000}
    ))
  }
  async function calculateRoute() {
    if(routeBusy) return
    const originPoint=routePoint(routeFrom.value), destination=routePoint(routeTo.value)
    if(!destination) {routeStatus('Elige un destino.');return}
    if(originPoint?.id===destination.id) {routeStatus('Elige dos lugares distintos.');return}
    let origin
    try {
      origin=routeFrom.value==='@current' ? await currentCoordinates() : originPoint?.coords
    } catch {routeStatus('No pude obtener tu ubicación. Permite el acceso a ubicación o elige un lugar guardado.');return}
    if(!origin || !destination.coords) {
      routeStatus('A ese punto le falta una ubicación. En Local, descarga el mapa y usa “Marcar en mapa offline” para ponerle un pin.')
      return
    }
    const now=Date.now()
    if(now-lastRouteRequest<1100) await new Promise(resolve=>setTimeout(resolve,1100-(now-lastRouteRequest)))
    lastRouteRequest=Date.now()
    routeBusy=true
    routeOpen.disabled=true
    routeOpen.textContent='Calculando ruta…'
    routeStatus('Consultando la ruta…')
    const profile=routeMode.value
    const profileName={foot:'routed-foot',bike:'routed-bike',car:'routed-car'}[profile]
    const coords=[origin,destination.coords].map(([lat,lng])=>`${lng},${lat}`).join(';')
    const url=`https://routing.openstreetmap.de/${profileName}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`
    try {
      const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}})
      if(!response.ok) throw Error('unavailable')
      const data=await response.json()
      const route=data.routes?.[0]
      if(data.code!=='Ok' || !route?.geometry?.coordinates?.length) throw Error('unavailable')
      const distance=route.distance>=1000 ? `${(route.distance/1000).toFixed(1)} km` : `${Math.round(route.distance)} m`
      const minutes=Math.max(1,Math.round(route.duration/60))
      const fromLabel=originPoint?.title || 'Mi ubicación actual'
      activeRoute={geometry:route.geometry,from:fromLabel,to:destination.title,summary:`${fromLabel} → ${destination.title}: ${distance} · aprox. ${minutes} min`}
      const steps=(route.legs||[]).flatMap(leg=>leg.steps||[]).filter(step=>step.distance>20).slice(0,12)
      const details=document.createElement('details')
      const summary=document.createElement('summary')
      summary.textContent='Ver instrucciones del recorrido'
      const list=document.createElement('ol')
      for(const step of steps) {
        const item=document.createElement('li')
        const instruction=step.maneuver?.modifier ? `Sigue ${step.maneuver.modifier}` : step.maneuver?.type==='depart' ? 'Comienza' : step.maneuver?.type==='arrive' ? 'Llegada' : 'Continúa'
        const meters=step.distance>=1000 ? `${(step.distance/1000).toFixed(1)} km` : `${Math.round(step.distance)} m`
        item.textContent=`${instruction}${step.name ? ' por '+step.name : ''} · ${meters}`
        list.append(item)
      }
      details.append(summary,list)
      const instructions=$('route-instructions')
      instructions.replaceChildren(...details.childNodes)
      instructions.hidden=false
      $('route-online-stage').hidden=true
      if(mode==='local' && mapReady) drawRoute()
      else {showOnlineRouteMap();routeStatus(activeRoute.summary+'. Abriendo el mapa online…')}
    } catch(error) {
      if(!controller.signal.aborted) routeStatus(error.message==='location' ? 'No pude obtener tu ubicación.' : 'No se pudo calcular ahora. Revisa la conexión e inténtalo más tarde.')
    } finally {
      routeBusy=false
      routeOpen.disabled=false
      routeOpen.textContent='Calcular y ver en este mapa'
    }
  }
  function updateRouteLink() {
    activeRoute=undefined
    clearRouteOverlay(mapReady ? map : null)
    clearRouteOverlay(routeMapReady ? routeMap : null)
    $('route-online-stage').hidden=true
    routeOpen.disabled=false
    $('route-instructions').hidden=true
    routeStatus('Elige dos lugares y calcula una ruta. Se dibujará sobre el mapa de calles de la app.')
  }
  function updateRouteOptions(preferredDestination) {
    const points=allSpots()
    const previousFrom=routeFrom.value, previousTo=routeTo.value
    routeFrom.replaceChildren(new Option('Mi ubicación actual','@current'),...points.map(p=>new Option(p.title,p.id)))
    routeTo.replaceChildren(new Option('Elige un destino',''),...points.map(p=>new Option(p.title,p.id)))
    routeFrom.value=points.some(p=>p.id===previousFrom)?previousFrom:'@current'
    const choice=preferredDestination || previousTo || activePlace?.id
    routeTo.value=points.some(p=>p.id===choice)?choice:(points[0]?.id||'')
    updateRouteLink()
  }
  function openGoogleMap(params) {
    const isSearch = Boolean(params.query)
    const url = new URL(isSearch ? 'https://www.google.com/maps/search/' : 'https://www.google.com/maps/@')
    url.search = new URLSearchParams(isSearch ? {api:'1',...params} : {api:'1',map_action:'map',...params})
    googleLink.href = url.href
  }

  function embedGoogleMap(params) {
    const url = new URL('https://maps.google.com/maps')
    url.search = new URLSearchParams({hl:'es',output:'embed',...params})
    if (googleMap.src !== url.href) googleMap.src = url.href
    googleShell.hidden = false
  }

  function showGoogleRegion(region) {
    const [west,south,east,north] = region.bounds
    const point = activePlace?.coords
    if (activePlace && !point) {
      const query=pointQuery(activePlace)
      openGoogleMap({query})
      embedGoogleMap({q:query,z:'15'})
      $('street-show-google').hidden=false
      return
    }
    const [lat,lng] = point ?? [(south+north)/2,(west+east)/2]
    const center = [lat,lng].map(coordinate=>coordinate.toFixed(5)).join(',')
    openGoogleMap(point ? {query:center} : {center,zoom:'12'})
    embedGoogleMap(point ? {q:center,z:'15'} : {ll:center,z:'12'})
    $('street-show-google').hidden = true
  }

  function fullscreenGoogle(expanded) {
    googleShell.classList.toggle('is-fullscreen',expanded)
    googleFull.setAttribute('aria-pressed',String(expanded))
    googleFull.textContent = expanded ? 'Salir de pantalla completa' : 'Pantalla completa'
  }
  async function showRegion() {
    const region = current()
    if(!region) return
    if (mode === 'online') return showGoogleRegion(region)
    const turn=++viewToken
    stopMap()
    remove.hidden = true
    download.disabled = true
    const placeholder=document.createElement('p')
    placeholder.className='muted'
    placeholder.textContent='Comprobando la zona…'
    stage.replaceChildren(placeholder)
    renderList()
    const saved=await packageStatus(cache,region.files)
    if (turn!==viewToken || controller.signal.aborted) return
    remove.hidden = !saved
    if (saved!==region.bytes) {
      download.disabled=!navigator.onLine
      download.textContent=`Descargar zona · ${megabytes(region.bytes)}`
      status.textContent=saved ? `${megabytes(saved)} guardados. Completa la descarga con conexión.` : `${spots().length} lugares del itinerario en esta zona.`
      placeholder.textContent='Descarga esta zona para ver las calles del mapa.'
      return
    }
    download.disabled=true
    download.textContent='Zona guardada'
    status.textContent=`${region.label} disponible sin señal · ${megabytes(region.bytes)}`
    if(!globalThis.maplibregl?.Map) {
      placeholder.textContent='Este navegador no puede dibujar las calles. Puedes abrir las fichas en la lista.'
      return
    }
    const bodies=await Promise.all(region.files.map(async chunk=>(await readPackageFile(cache,chunk)).blob()))
    if (turn!==viewToken || controller.signal.aborted) return
    if(!mapProtocol) {
      mapProtocol=new pmtiles.Protocol()
      maplibregl.addProtocol('pmtiles',mapProtocol.tile)
    }
    const archiveName='japon2027-'+region.id+'-20261127'
    const archive=new pmtiles.PMTiles(new pmtiles.FileSource(new File(bodies,archiveName)))
    mapProtocol.add(archive)
    stage.replaceChildren()
    const b=region.bounds
    try {
      map=new maplibregl.Map({
        container:stage,style:mapStyle(archiveName),bounds:[[b[0],b[1]],[b[2],b[3]]],
        fitBoundsOptions:{padding:28,maxZoom:14},minZoom:9,maxZoom:17,
        maxBounds:[[b[0]-.035,b[1]-.025],[b[2]+.035,b[3]+.025]],
        attributionControl:false,dragRotate:false,pitchWithRotate:false,
        localIdeographFontFamily:'sans-serif',
      })
    } catch {
      placeholder.textContent='El navegador no pudo dibujar las calles. Puedes abrir las fichas en la lista.'
      stage.replaceChildren(placeholder)
      return
    }
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
    map.on('load',()=>{
      if (turn!==viewToken || controller.signal.aborted) return
      mapReady=true
      status.textContent=`${region.label} disponible sin señal · ${megabytes(region.bytes)}`
      locate.disabled=!navigator.geolocation
      addMarkers()
      if(activeRoute) {drawRoute();$('route-online-stage').hidden=true}
      poiPlace.hidden=mode!=='local'
      if(activePlace?.streetRegion===region.id || activePlace?.region===region.id) activePlace.custom ? showCustomPoint(activePlace) : showSpot(activePlace)
    })
    map.on('click',event=>{
      if (!placingPoint) return
      placingPoint=false
      selectedPointCoords=[event.lngLat.lat,event.lngLat.lng]
      poiConfirm.hidden=false
      poiStatus.textContent=`Punto marcado en ${selectedPointCoords[0].toFixed(5)}, ${selectedPointCoords[1].toFixed(5)}. Confirma para guardarlo.`
      map.getCanvas().style.cursor=''
    })
    map.on('error',event=>{
      if (!mapReady && turn===viewToken) status.textContent='El mapa tuvo un problema al cargar. Las fichas siguen disponibles.'
    })
  }

  function refreshRegion() {
    showRegion().catch(()=>{status.textContent='No se pudo abrir la zona.'})
  }
  connectionMode(panel,'mapas',controller.signal,next => {
    const changed = next !== mode
    mode = next
    $('street-online-panel').hidden = mode !== 'online'
    $('street-local-panel').hidden = mode !== 'local'
    poiPlace.hidden = mode !== 'local' || !mapReady
    if (!changed) {
      if (mode === 'local' && current() && !busy && download.textContent !== 'Zona guardada') download.disabled = !navigator.onLine
      return
    }
    if (mode === 'local') {
      fullscreenGoogle(false)
      googleMap.removeAttribute('src')
      googleShell.hidden = true
    } else {viewToken++;stopMap();$('route-online-stage').hidden=!activeRoute;if(activeRoute&&routeMapReady)drawRouteOn(routeMap,false)}
    refreshRegion()
  },requestedId === 'local' ? 'local' : undefined)
  googleForm.addEventListener('submit',event => {
    event.preventDefault()
    const query = googleQuery.value.trim()
    if (!query) return
    const place = query+', Japón'
    openGoogleMap({query:place})
    embedGoogleMap({q:place,z:'15'})
    $('street-show-google').hidden = false
  })
  $('street-show-google').addEventListener('click',() => {
    googleQuery.value = ''
    if (current()) showGoogleRegion(current())
  })
  googleFull.addEventListener('click',() => fullscreenGoogle(googleFull.getAttribute('aria-pressed') !== 'true'))
  window.addEventListener('keydown',event => {
    if (event.key === 'Escape' && googleShell.classList.contains('is-fullscreen')) fullscreenGoogle(false)
  },{signal:controller.signal})
  select.addEventListener('change',()=>{
    activePlace = undefined
    search.value=''
    googleQuery.value=''
    poiTitle.value=''
    poiQuery.value=''
    poiStatus.textContent=''
    editingPointId=''
    updateRouteOptions()
    refreshRegion()
  })
  search.addEventListener('input',renderList)
  for(const selectElement of [routeFrom,routeTo,routeMode]) selectElement.addEventListener('change',updateRouteLink)
  routeOpen.addEventListener('click',calculateRoute)
  poiSave.addEventListener('click',()=>{
    const title=poiTitle.value.trim() || googleQuery.value.trim()
    const query=poiQuery.value.trim() || googleQuery.value.trim()
    if (!title || !current()) {poiStatus.textContent='Escribe el nombre del lugar o búscalo primero en Google Maps.';return}
    const existing=customPoints.find(point=>point.id===editingPointId)
    const point={...(existing||{}),id:editingPointId || crypto.randomUUID(),title,query,region:current().id,custom:true}
    customPoints=existing ? customPoints.map(p=>p.id===point.id?point:p) : [...customPoints,point]
    storeCustomPoints(customPoints)
    editingPointId=point.id
    renderList()
    updateRouteOptions(point.id)
    poiPlace.hidden=mode!=='local' || !mapReady
    poiStatus.textContent='Punto guardado en este dispositivo. Selecciónalo para verlo o preparar una ruta.'
  })
  poiPlace.addEventListener('click',()=>{
    if (!mapReady || !map) {poiStatus.textContent='Descarga y abre primero el mapa offline de esta zona.';return}
    if (!poiTitle.value.trim() && !poiQuery.value.trim()) {poiStatus.textContent='Escribe el nombre o la dirección del lugar antes de marcarlo.';return}
    placingPoint=true
    selectedPointCoords=undefined
    poiConfirm.hidden=true
    poiStatus.textContent='Toca el lugar exacto en el mapa offline.'
    map.getCanvas().style.cursor='crosshair'
  })
  poiConfirm.addEventListener('click',()=>{
    if (!selectedPointCoords || !current()) return
    const title=poiTitle.value.trim() || poiQuery.value.trim()
    const query=poiQuery.value.trim() || title
    if (!title) {poiStatus.textContent='Escribe un nombre para este punto.';return}
    const existing=customPoints.find(point=>point.id===editingPointId)
    const point={...(existing||{}),id:editingPointId || crypto.randomUUID(),title,query,region:current().id,coords:selectedPointCoords,custom:true}
    customPoints=existing ? customPoints.map(p=>p.id===point.id?point:p) : [...customPoints,point]
    storeCustomPoints(customPoints)
    editingPointId=point.id
    selectedPointCoords=undefined
    poiConfirm.hidden=true
    renderList()
    updateRouteOptions(point.id)
    if(mapReady) addMarkers()
    poiStatus.textContent='Pin guardado y disponible sin señal en este dispositivo.'
  })
  download.addEventListener('click',async()=>{
    if (busy || !current()) return
    busy=true
    download.disabled=true
    remove.disabled=true
    select.disabled=true
    progress.hidden=false
    progress.max=current().bytes
    progress.value=0
    status.textContent='Guardando calles de la zona…'
    try {
      await savePackage(cache,current().files,controller.signal,(loaded,total)=>{
        progress.value=loaded
        status.textContent=`${megabytes(loaded)} de ${megabytes(total)} guardados.`
      })
      if (mode === 'local') await showRegion()
    } catch {
      if(!controller.signal.aborted) {
        status.textContent='La descarga se interrumpió. Vuelve a intentarlo con Wi-Fi.'
        download.disabled=!navigator.onLine
      }
    } finally {
      busy=false
      remove.disabled=false
      progress.hidden=true
      select.disabled=false
    }
  })
  remove.addEventListener('click',async()=>{
    const region = current()
    if (busy || !region || !window.confirm(`¿Quitar la descarga de ${region.label} de este dispositivo?`)) return
    busy = select.disabled = download.disabled = remove.disabled = true
    try {
      await deletePackage(cache,region.files)
      if (mode === 'local') await showRegion()
    } catch {
      status.textContent='No se pudo quitar la descarga. Intenta de nuevo.'
    } finally {
      busy = select.disabled = remove.disabled = false
      if (!remove.hidden) download.disabled = download.textContent === 'Zona guardada' || !navigator.onLine
    }
  })
  locate.addEventListener('click',()=>{
    if(!mapReady) return
    const turn=viewToken
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (!mapReady || turn!==viewToken) return
      const xy=[coords.latitude,coords.longitude]
      if (!closeTo(xy,current().bounds)) {
        status.textContent='Tu ubicación está fuera de esta zona descargada.'
        return
      }
      myLocation?.remove()
      const dot=document.createElement('div')
      dot.className='street-location'
      dot.title='Mi ubicación'
      myLocation=new maplibregl.Marker({element:dot}).setLngLat([xy[1],xy[0]]).addTo(map)
      map.easeTo({center:[xy[1],xy[0]],zoom:Math.max(map.getZoom(),15)})
    },()=>{
      if (turn===viewToken) status.textContent='El teléfono no pudo determinar la ubicación.'
    },{timeout:12000,maximumAge:30000})
  })
  ;(async()=>{
    try {
      const response=await fetch('./data/street-maps.json',{signal:controller.signal})
      if(!response.ok)throw Error('Zonas no disponibles')
      regions=await response.json()
      cache=await optionalCache()
      activePlace=trip.places.find(p=>p.id===requestedId)
      for(const region of regions) select.add(new Option(region.label,region.id))
      select.value=activePlace?.streetRegion||regions[0].id
      select.disabled=false
      updateRouteOptions(activePlace?.id)
      renderList()
      await showRegion()
    } catch {
      if(!controller.signal.aborted) status.textContent='No se pudo preparar el mapa de calles.'
    }
  })()
  return ()=>{controller.abort();viewToken++;stopMap();routeMap?.remove();routeMap=undefined;routeMapReady=false}
}
