importScripts('./offline.js?v=52')

const {cache, shell, extras} = JAPON_OFFLINE
const resolve = path => new URL(path, self.registration.scope).href
const assets = new Map([...shell, ...extras].map(path => [resolve(path), JAPON_OFFLINE.assetURL(path, self.registration.scope)]))
const root = resolve('./')
const index = resolve('./index.html')

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const storage = await caches.open(cache)
    // Activate only after the updated shell, data and illustrated maps are all saved.
    await storage.addAll([...assets.values()].map(url => new Request(url, {cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('message', event => {
  if (event.data?.type === 'APPLY_UPDATE') event.waitUntil(self.skipWaiting())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('japon-2027-beta-') && key !== cache) await caches.delete(key)
    }
    await pruneTools().catch(() => {})
    await self.clients.claim()
  })())
})

async function pruneTools() {
  const name = 'japon-2027-tools-v1'
  if (!await caches.has(name)) return
  const core = await caches.open(cache)
  const regions = await (await core.match(assets.get(resolve('./data/street-maps.json')))).json()
  const translator = await (await core.match(assets.get(resolve('./data/translator.json')))).json()
  const records = [...regions.flatMap(region=>region.files),...translator.runtime,...Object.values(translator.models).flatMap(model=>model.files)]
  const current = new Set(records.map(record=>resolve(record.path ?? record.url)))
  const downloads = await caches.open(name)
  const old = (await downloads.keys()).filter(request=>!current.has(request.url))
  await Promise.all(old.map(request=>downloads.delete(request)))
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  // A map can open directly on a selected day or place with the same saved HTML.
  url.hash = ''
  const requested = url.href
  const query = url.search
  url.search = ''
  const key = assets.get(url.href === root ? index : url.href)
  if (!key || (query && requested !== key && !(url.href === root && query === '?v=' + JAPON_OFFLINE.release))) return
  event.respondWith((async () => {
    const storage = await caches.open(cache)
    const saved = await storage.match(key)
    if (saved) return saved
    try {
      return await fetch(event.request)
    } catch (error) {
      if (event.request.mode !== 'navigate') throw error
      return new Response(
        '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Mapa pendiente</title><body style="font:1rem system-ui;padding:2rem;background:#f7f1e7"><h1>Mapa pendiente de descarga</h1><p>Cuando tengas conexión, abre Offline y guarda la guía.</p><a href="../#preparar/sin-conexion">Volver a la guía</a></body></html>',
        {status:503,headers:{'Content-Type':'text/html; charset=UTF-8'}}
      )
    }
  })())
})
