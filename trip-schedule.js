const tokyoWalks = {
  1: ['0,75 km · 10 min', '0,54 km · 7 min', '0,97 km · 13 min'],
  2: ['1,3 km · 18 min', '0,59 km · 8 min', '1,1 km · 15 min'],
  3: ['0,85 km · 11 min a pie', '2,4 km en línea recta · prever 20–30 min en transporte', '2,5 km en línea recta · 15–25 min en transporte'],
  4: ['12,3 km en línea recta · 40–60 min en transporte'],
  5: ['1,1 km · 14 min', '1,1 km · 14 min'],
  6: ['1,1 km · 15 min', '0,99 km · 13 min'],
  7: ['1 km · 13 min', '1,5 km · 20 min'],
  8: ['1,4 km · 18 min'],
  9: ['0,61 km · 8 min', '1,4 km · 19 min'],
  10: ['1,1 km · 15 min'],
  11: ['Aprox. 104 km por carretera · depende del tour o bus', '1,8 km · 22 min a pie'],
  12: ['0,54 km · 7 min', '12,7 km en línea recta · 45–60 min en transporte']
}
const waypoint = (id, title, coords) => ({ id, title, coords, category: 'Estaciones y transporte' })
const stationStops = {
  4: waypoint('shimbashi', 'Estación Shimbashi', [35.6664,139.7583]),
  10: waypoint('ikebukuro', 'Estación Ikebukuro', [35.7295,139.7109]),
  11: waypoint('busta', 'Busta Shinjuku', [35.6886,139.7008]),
  12: waypoint('toshimaen', 'Estación Toshimaen', [35.7423,139.6485])
}
// Planning ranges between adjacent map stops, including access and transfers.
// The interface displays these separately from the measured straight line.
const atlasLegEstimates = {
  'kioto-2': ['25–35 min · a pie o metro', '25–35 min · a pie', '30–45 min · bus o taxi', '30–45 min · a pie o bus'],
  'kioto-3': ['10–15 min · a pie', '5–10 min · a pie', '8–15 min · a pie', '5–10 min · a pie', '10–20 min · a pie'],
  'kioto-4': ['40–60 min · tren y caminata', '10–20 min · a pie', '30–45 min · transporte y caminata', '15–25 min · a pie o bus'],
  'kioto-5': ['45–60 min · tren y caminata', '20–30 min · tren y caminata'],
  'kioto-6': ['5–10 min · a pie', '25–40 min · paseo a pie'],
  'kansai-1': ['15–25 min · a pie dentro del parque', '55–80 min · Kintetsu y caminatas', '15–25 min · a pie', '10–15 min · a pie', '10–15 min · a pie'],
  'kansai-2': ['25–40 min · transporte y caminata', '15–25 min · a pie', '25–35 min · a pie o metro', '25–40 min · metro y caminata', '15–25 min · a pie'],
  'kansai-3': ['80 min aprox. · sendero vía centro de visitantes, verificar estado', '90–130 min · regreso a estación y conexión hacia Kobe', '15–25 min · a pie'],
  'kansai-5': ['3–8 min · a pie', '40–60 min · transporte y caminata', '3–8 min · a pie dentro del recinto']
}
export function routeStops(day, places) {
  const stops = day.places.filter(id => id !== 'kansai-kobe').map(id => places.get(id)).filter(place => place?.coords)
  const station = day.map === 'tokio' && stationStops[Number(day.id.split('-').at(-1))]
  return station ? [station, ...stops] : stops
}

export function describeLeg(day, index, stops) {
  const a = stops[index], b = stops[index + 1]
  const dy = (b.coords[0] - a.coords[0]) * 111.2
  const longitudeFactor = Math.cos((a.coords[0] + b.coords[0]) * Math.PI / 360)
  const dx = (b.coords[1] - a.coords[1]) * 111.2 * longitudeFactor
  const km = Math.hypot(dx, dy)
  const straight = (km < 1 ? Math.round(km * 100) * 10 + ' m' : km.toFixed(1).replace('.', ',') + ' km') + ' en línea recta'
  const estimate = day.legTimes?.[index] ?? atlasLegEstimates[day.id]?.[index]
  const tokyoEstimate = day.map === 'tokio' ? tokyoWalks[Number(day.id.split('-').at(-1))]?.[index] : undefined
  if (tokyoEstimate?.includes('línea recta')) return straight + ' · ' + tokyoEstimate.split(' · ')[1]
  return tokyoEstimate || [straight, estimate ? '≈ ' + estimate : ''].filter(Boolean).join(' · ')
}

export const blockTime = block => block.window || [block.start, block.end].filter(Boolean).join('–')
