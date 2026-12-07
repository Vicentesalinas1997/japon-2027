// The miniature buildings may move to avoid overlap. Route dots stay at their projected coordinates.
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
const atlasLayouts = {
  tokio: {
    title: 'Tokio', subtitle: '28 ene – 1 feb · 11 – 17 feb · 2027', bounds: [35.608,139.541,35.763,139.912],
    water: [[35.608,139.724],[35.635,139.750],[35.651,139.766],[35.656,139.775],[35.650,139.779],[35.650,139.793],[35.659,139.806],[35.655,139.813],[35.653,139.832],[35.640,139.852],[35.633,139.865],[35.635,139.884],[35.627,139.898],[35.635,139.912],[35.608,139.912]],
    river: [[35.763,139.775],[35.749,139.794],[35.733,139.806],[35.720,139.801],[35.704,139.797],[35.691,139.793],[35.677,139.791],[35.668,139.783],[35.651,139.778]],
    labels: [['MITAKA',35.679,139.580],['NERIMA',35.755,139.648],['SHINJUKU',35.710,139.681],['TAITŌ',35.738,139.782],['MINATO',35.642,139.727],['BAHÍA DE TOKIO',35.615,139.851]],
    primary: ['tokio-1-1','tokio-2-4','tokio-3-3','tokio-4-2','tokio-5-3','tokio-6-2','tokio-7-2','tokio-8-1','tokio-9-1','tokio-10-2','tokio-12-2']
  },
  kioto: {
    title: 'Kioto', subtitle: '2 – 6 feb · 2027', bounds: [34.877,135.651,35.057,135.822],
    river: [[35.057,135.777],[35.034,135.767],[35.022,135.771],[35.007,135.772],[34.985,135.768],[34.960,135.755],[34.939,135.744],[34.922,135.734]],
    labels: [['ARASHIYAMA',35.032,135.677],['HIGASHIYAMA',34.981,135.804],['CENTRO',35.026,135.747],['OGURA',34.883,135.775]],
    primary: ['kioto-nishiki','kioto-nijo','kioto-kiyomizu','kioto-yasaka-shrine','kioto-arashiyama','kioto-kinkaku','kioto-fushimi','kioto-nintendo','kioto-ginkaku']
  },
  kansai: {
    title: 'Osaka, Nara, Kobe y Minoh', subtitle: '5 días · febrero 2027', bounds: [34.588,135.135,34.904,135.904],
    water: [[34.588,135.135],[34.666,135.135],[34.682,135.180],[34.694,135.217],[34.707,135.280],[34.717,135.353],[34.697,135.410],[34.670,135.446],[34.635,135.447],[34.608,135.430],[34.588,135.393]],
    river: [[34.852,135.586],[34.787,135.549],[34.752,135.524],[34.728,135.473],[34.711,135.451],[34.684,135.409]],
    labels: [['KOBE',34.713,135.184],['MINOH',34.885,135.455],['OSAKA',34.751,135.537],['NARA',34.720,135.836],['BAHÍA DE OSAKA',34.623,135.296]],
    primary: ['kansai-nara','kansai-dotonbori','kansai-castle','kansai-umeda','kansai-katsuo','kansai-harborland','kansai-usj','kansai-aquarium','kansai-sumiyoshi']
  }
}
