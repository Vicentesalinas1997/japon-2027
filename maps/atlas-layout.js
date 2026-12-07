// The miniature buildings may move to avoid overlap. Route dots stay at their projected coordinates.
export const tokyoWalks = {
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
export const stationStops = {
  4: waypoint('shimbashi', 'Estación Shimbashi', [35.6664,139.7583]),
  10: waypoint('ikebukuro', 'Estación Ikebukuro', [35.7295,139.7109]),
  11: waypoint('busta', 'Busta Shinjuku', [35.6886,139.7008]),
  12: waypoint('toshimaen', 'Estación Toshimaen', [35.7423,139.6485])
}
// Planning ranges between adjacent map stops, including access and transfers.
// The interface displays these separately from the measured straight line.
export const atlasLegEstimates = {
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
export const atlasLayouts = {
  tokio: {
    title: 'Tokio', subtitle: '28 ene – 1 feb · 11 – 17 feb · 2027', bounds: [35.608,139.541,35.763,139.912],
    base: '../media/tokyo-atlas-base.svg',
    labels: [
      ['MITAKA',35.681,139.575],['SUGINAMI',35.704,139.622],
      ['NERIMA',35.752,139.617],['NAKANO',35.717,139.666],
      ['SHINJUKU',35.697,139.674],['TAITŌ',35.737,139.781],
      ['EDOGAWA',35.716,139.867],['CHŪŌ',35.680,139.779],
      ['KŌTŌ',35.676,139.821],['SETAGAYA',35.640,139.646],
      ['MEGURO',35.628,139.697],['BAHÍA DE TOKIO',35.606,139.824]
    ],
    vignettes: [
      {x:170,y:166,size:100,col:1,row:1},
      {x:349,y:476,size:88,scene:'train'},
      {x:1143,y:303,size:90,col:2,row:1},
      {x:1030,y:105,size:72,scene:'trees'},
      {x:975,y:630,size:120,scene:'boat'}
    ],
    primary: ['tokio-1-1','tokio-2-4','tokio-3-3','tokio-4-2','tokio-5-3','tokio-6-2','tokio-7-2','tokio-8-1','tokio-9-1','tokio-10-2','tokio-12-2']
  },
  kioto: {
    title: 'Kioto', subtitle: '2 – 6 feb · 2027', bounds: [34.877,135.651,35.057,135.822],
    base: '../media/kyoto-atlas-base.svg', portrait: {center:[34.967,135.739], width:560},
    labels: [
      ['ARASHIYAMA',35.040,135.674],['HIGASHIYAMA',34.985,135.807],['CENTRO',35.029,135.746],
      ['FUSHIMI',34.938,135.773],['OGURA',34.882,135.771],['UJI',34.891,135.820],
      ['UKYŌ',35.012,135.699],['YAMASHINA',34.974,135.832],['MUKŌ',34.950,135.695],['ŌTSU',35.005,135.861],
      ['Lago Biwa',35.038,135.887,'water',-13],
      ['Río Kamo',34.955,135.748,'water',-66],
      ['Río Katsura',34.978,135.711,'water',54],
      ['Río Uji',34.915,135.794,'water',31]
    ],
    vignettes: [
      {x:246,y:319,size:98,col:2,row:2}, {x:280,y:574,size:81,scene:'trees'},
      {x:1025,y:125,size:96,scene:'trees'}, {x:1074,y:590,size:86,scene:'train'},
      {x:437,y:745,size:93,col:1,row:1}, {x:1198,y:224,size:93,scene:'boat'},
      {x:420,y:114,size:74,scene:'trees'}
    ],
    primary: ['kioto-nishiki','kioto-nijo','kioto-kiyomizu','kioto-yasaka-shrine','kioto-arashiyama','kioto-kinkaku','kioto-fushimi','kioto-nintendo','kioto-ginkaku']
  },
  kansai: {
    title: 'Osaka, Nara, Kobe y Minoh', subtitle: '5 días · febrero 2027', bounds: [34.588,135.135,34.904,135.904],
    base: '../media/kansai-atlas-base.svg', portrait: {center:[34.746,135.501]},
    labels: [
      ['KOBE',34.723,135.198],['MINOH',34.889,135.465],['OSAKA',34.749,135.534],
      ['NARA',34.719,135.839],['Bahía de Osaka',34.608,135.270,'water'],
      ['AMAGASAKI',34.753,135.387],['SUITA',34.796,135.553],
      ['IKOMA',34.726,135.696],['YAO',34.607,135.627],
      ['ITAMI',34.799,135.395],['TOYONAKA',34.817,135.468],['HIGASHIOSAKA',34.676,135.620],
      ['Montes Rokkō',34.797,135.230,'land',-12],
      ['Puerto de Kobe',34.648,135.219,'water',-10],
      ['Río Yodo',34.783,135.585,'water',-25],
      ['Río Yamato',34.595,135.550,'water',-8]
    ],
    vignettes: [
      {x:302,y:224,size:102,scene:'trees'}, {x:840,y:210,size:92,scene:'trees'},
      {x:380,y:583,size:129,scene:'boat'}, {x:1002,y:481,size:86,scene:'train'},
      {x:1108,y:208,size:100,col:1,row:1}, {x:218,y:568,size:86,scene:'boat'},
      {x:1005,y:567,size:78,scene:'trees'}
    ],
    primary: ['kansai-nara','kansai-dotonbori','kansai-castle','kansai-umeda','kansai-katsuo','kansai-harborland','kansai-usj','kansai-aquarium','kansai-sumiyoshi']
  }
}
