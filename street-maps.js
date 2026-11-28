import { megabytes, optionalCache, packageStatus, readPackageFile, savePackage } from './tool-storage.js'

let mapProtocol
const colors = ['#a6372e','#236b61','#365a8d','#935586','#a45824','#60538c','#547130']

export function renderStreetMap() {
  return `<div class="wrap tools-page street-page"><header class="page-head">
    <p class="kicker">Calles y lugares del itinerario</p><h1>Mapa de calles</h1>
    <p class="muted">Descarga la zona que quieras llevar. Toca un marcador para ver el lugar y su ficha.</p>
  </header><section class="card street-card">
    <div class="street-controls"><label class="field">Zona del viaje<select id="street-region" disabled></select></label>
    <button type="button" id="street-download" class="btn primary-button" disabled>Descargar zona</button>
    <button type="button" id="street-locate" class="btn" disabled>Mi ubicación</button></div>
    <div><a class="btn" id="street-google" href="https://www.google.com/maps/search/?api=1&amp;query=Jap%C3%B3n" target="_blank" rel="noopener noreferrer">Google Maps ↗</a></div>
    <p id="street-status" class="small muted" role="status">Comprobando zonas guardadas…</p>
    <progress id="street-progress" aria-label="Descarga de zona" hidden></progress>
    <div class="street-stage" id="street-stage" aria-label="Mapa interactivo"></div>
    <p class="small muted street-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://docs.protomaps.com/basemaps/downloads" target="_blank" rel="noopener noreferrer">Base de Protomaps</a></p>
    <div class="street-list-head"><label class="field">Buscar en la zona<input type="search" id="street-search" placeholder="Ej. Shibuya, templo o museo"></label>
    <a class="btn" href="#mapas">Mapas ilustrados</a></div>
    <div class="street-list" id="street-list"></div>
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

export function mountStreetMap(panel, trip, requestedId, onPlace) {
  const $ = id => panel.querySelector('#'+id)
  const select=$('street-region'), download=$('street-download'), locate=$('street-locate')
  const stage=$('street-stage'), status=$('street-status'), progress=$('street-progress'), search=$('street-search')
  const controller=new AbortController()
  const dayNumber=new Map(trip.days.map((d,i)=>[d.id,i]))
  let regions, cache, map, markers = [], myLocation, mapReady, activePlace, busy=false, viewToken=0
  const current=()=>regions?.find(r=>r.id===select.value)
  const spots=()=>trip.places.filter(p=>p.coords && p.streetRegion===current()?.id)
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
  function renderList() {
    const term=compare(search.value.trim())
    const group=spots().filter(p=>!term||compare(p.title+' '+p.category).includes(term))
    const list=$('street-list')
    list.replaceChildren()
    const fragment=document.createDocumentFragment()
    for(const place of group) {
      const button=document.createElement('button')
      button.type='button'
      button.className='btn btn-map-place'
      button.textContent=place.title
      button.addEventListener('click',()=>showSpot(place))
      fragment.append(button)
    }
    list.append(fragment)
    if(!group.length) list.textContent='No hay lugares con esa búsqueda.'
  }
  function addMarkers() {
    markers=spots().map(place=>{
      const icon=document.createElement('button')
      icon.type='button'
      icon.className='street-pin'
      icon.textContent=place.icon || '•'
      icon.style.setProperty('--pin-color',colors[(dayNumber.get(place.day)||0)%colors.length])
      icon.setAttribute('aria-label',place.title)
      icon.title=place.title
      icon.addEventListener('click',event=>{event.stopPropagation();showSpot(place)})
      return new maplibregl.Marker({element:icon,anchor:'center'}).setLngLat([place.coords[1],place.coords[0]]).addTo(map)
    })
  }
  async function showRegion() {
    const region = current()
    if(!region) return
    const [west,south,east,north] = region.bounds
    const center = [(south+north)/2,(west+east)/2].map(coordinate=>coordinate.toFixed(5)).join(',')
    const coordinates = activePlace?.coords?.join(',')
    const url = coordinates ? new URL('https://www.google.com/maps/search/') : new URL('https://www.google.com/maps/@')
    url.search = new URLSearchParams(coordinates ? {api:'1',query:coordinates} : {api:'1',map_action:'map',center,zoom:'12'})
    $('street-google').href = url.href
    const turn=++viewToken
    stopMap()
    const placeholder=document.createElement('p')
    placeholder.className='muted'
    placeholder.textContent='Comprobando la zona…'
    stage.replaceChildren(placeholder)
    renderList()
    const saved=await packageStatus(cache,region.files)
    if (turn!==viewToken || controller.signal.aborted) return
    if (saved!==region.bytes) {
      download.disabled=false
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
      if(activePlace?.streetRegion===region.id) showSpot(activePlace)
    })
    map.on('error',event=>{
      if (!mapReady && turn===viewToken) status.textContent='El mapa tuvo un problema al cargar. Las fichas siguen disponibles.'
    })
  }

  select.addEventListener('change',()=>{
    activePlace = undefined
    search.value=''
    showRegion().catch(()=>{status.textContent='No se pudo abrir la zona.'})
  })
  search.addEventListener('input',renderList)
  download.addEventListener('click',async()=>{
    if (busy || !current()) return
    busy=true
    download.disabled=true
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
      await showRegion()
    } catch {
      if(!controller.signal.aborted) {
        status.textContent='La descarga se interrumpió. Vuelve a intentarlo con Wi-Fi.'
        download.disabled=false
      }
    } finally {
      busy=false
      progress.hidden=true
      select.disabled=false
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
      await showRegion()
    } catch {
      if(!controller.signal.aborted) status.textContent='No se pudo preparar el mapa de calles.'
    }
  })()
  return ()=>{controller.abort();viewToken++;stopMap()}
}
