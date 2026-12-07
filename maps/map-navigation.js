(() => {
  const body=document.body
  if(body.dataset.mapNavigation==='ready')return
  body.dataset.mapNavigation='ready'
  body.classList.add('map-nav-enabled')
  const shade=document.createElement('div')
  shade.className='map-nav-shade'
  shade.setAttribute('aria-hidden','true')
  const edge=document.createElement('aside')
  edge.className='map-edge'
  edge.setAttribute('aria-label','Navegación por día')
  edge.innerHTML='<button class="map-edge-toggle" type="button" aria-expanded="false" aria-controls="map-day-panel"><span class="map-nav-icon" aria-hidden="true">🌸</span><span>Días</span></button><section class="map-edge-panel" id="map-day-panel" aria-label="Días del itinerario"><header class="map-edge-head"><div><p>Japón 2027</p><h2>Días del viaje</h2></div><button class="map-edge-close" type="button" aria-label="Cerrar menú">×</button></header><p class="map-edge-help">Elige un día para abrir su recorrido.</p><nav class="map-day-list" aria-label="Elegir día"></nav><footer class="map-edge-tools"><button type="button" data-map-fit>Ver mapa completo</button><button type="button" data-map-places>Buscar lugar</button></footer></section>'
  body.append(shade,edge)
  const toggle=edge.querySelector('.map-edge-toggle'),list=edge.querySelector('.map-day-list')
  function setOpen(value){edge.classList.toggle('is-open',value);shade.classList.toggle('is-visible',value);toggle.setAttribute('aria-expanded',String(value));shade.setAttribute('aria-hidden',String(!value))}
  toggle.addEventListener('click',()=>setOpen(!edge.classList.contains('is-open')))
  edge.querySelector('.map-edge-close').addEventListener('click',()=>setOpen(false))
  shade.addEventListener('click',()=>setOpen(false))
  document.addEventListener('keydown',e=>{if(e.key==='Escape')setOpen(false)})
  const cards=[]
  const jump=document.querySelector('#day-choice')
  if(jump){
    for(const option of jump.options){
      if(option.value==='all')continue
      const n=option.value
      cards.push({n,title:option.textContent.replace(/^Día\s*\d+\s*[·–-]\s*/i,''),sub:'Abrir el día en el mapa',activate:()=>{jump.value=n;jump.dispatchEvent(new Event('change',{bubbles:true}));location.hash=`dia-${n}`}})
    }
    jump.addEventListener('change',()=>mark(jump.value))
  }else{
    const original=[...document.querySelectorAll('#days [data-day]')]
    if(original.length){
      original.forEach((button,index)=>{
        const day=button.dataset.day
        cards.push({n:String(index+1),title:button.title||`Día ${index+1}`,sub:button.textContent.trim()||'Abrir el día en el mapa',activate:()=>button.click(),source:button})
      })
    }else{
      const dayTargets=[...document.querySelectorAll('a.target.day')].filter(target=>/^#day\d+$/.test(target.getAttribute('href')||''))
      dayTargets.forEach((target,index)=>{
        const n=String(index+1),id=target.getAttribute('href')
        const sheet=id?.startsWith('#')?document.getElementById(id.slice(1)):null
        const title=sheet?.querySelector('h2')?.textContent?.trim()||target.getAttribute('aria-label')||`Día ${n}`
        const summary=sheet?.querySelector('.card-body p')?.textContent?.trim()||'Abrir el día en el mapa'
        cards.push({n,title,sub:summary,activate:()=>{location.hash=(id||`#day${n}`).slice(1)}})
      })
    }
  }
  function mark(n){cards.forEach(card=>card.button?.setAttribute('aria-current',String(Boolean(n)&&card.n===String(n))))}
  for(const card of cards){
    const button=document.createElement('button')
    button.type='button';button.className='map-day-card'
    button.innerHTML=`<span class="map-day-num">${card.n}</span><span class="map-day-copy"><strong></strong><small></small></span><span class="map-day-arrow" aria-hidden="true">›</span>`
    button.querySelector('strong').textContent=card.title
    button.querySelector('small').textContent=card.sub
    button.addEventListener('click',()=>{setOpen(false);card.activate();mark(card.n)})
    card.button=button;list.append(button)
  }
  if(jump)mark(jump.value==='all'?'':jump.value)
  else {
    const initial=location.hash.match(/^#(?:d|day)(\d+)$/)
    if(initial)mark(initial[1])
    window.addEventListener('hashchange',()=>{const active=location.hash.match(/^#(?:d|day)(\d+)$/);mark(active?.[1]||'')})
  }
  const fit=edge.querySelector('[data-map-fit]')
  fit.addEventListener('click',()=>{
    const fitButton=document.querySelector('[data-fit], [data-action="fit"]')
    if(jump){jump.value='all';jump.dispatchEvent(new Event('change',{bubbles:true}))}
    if(fitButton)fitButton.click()
    else {const zoom=document.querySelector('#zoom');if(zoom)zoom.checked=false}
    setOpen(false)
  })
  edge.querySelector('[data-map-places]').addEventListener('click',()=>{
    const places=document.querySelector('[data-places], [data-action="places"]')
    if(places)places.click()
    else document.querySelector('.target.place')?.focus()
    setOpen(false)
  })
})()
