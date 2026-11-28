export const optionalCache = () => caches.open('japon-2027-tools-v1')
const packageUrl = record => new URL(record.path ?? record.url, document.baseURI).href

export function megabytes(bytes) {
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits:1 }).format(bytes / 1000000) + ' MB'
}

export async function packageStatus(cache, files) {
  const present = await Promise.all(files.map(async file => Boolean(await cache.match(packageUrl(file)))))
  return files.reduce((bytes, file, index) => bytes + (present[index] ? file.bytes : 0), 0)
}

export async function savePackage(cache, files, signal, onProgress) {
  let ready = 0
  const total = files.reduce((sum,file) => sum + file.bytes, 0)
  for (const file of files) {
    if (signal.aborted) throw signal.reason
    const url = packageUrl(file)
    if (!await cache.match(url)) {
      const response = await fetch(url, { signal, credentials:'omit' })
      if (!response.ok) throw new Error('Recurso no disponible: HTTP ' + response.status)
      const bytes = await response.arrayBuffer()
      if (bytes.byteLength !== file.bytes) throw new Error('El tamaño descargado no coincide')
      if (file.sha) {
        const hash = await crypto.subtle.digest('SHA-256', bytes)
        const actual = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('')
        if (actual !== file.sha) throw new Error('El archivo descargado está dañado')
      }
      if (signal.aborted) throw signal.reason
      await cache.put(url, new Response(bytes, {headers:{'Content-Type':'application/octet-stream'}}))
    }
    ready += file.bytes
    onProgress(ready,total)
  }
}

export async function readPackageFile(cache, record) {
  const data = await cache.match(packageUrl(record))
  if (!data) throw new Error('Faltan archivos en la descarga')
  return data
}

export async function deletePackage(cache, files) {
  await Promise.all(files.map(file => cache.delete(packageUrl(file))))
}
