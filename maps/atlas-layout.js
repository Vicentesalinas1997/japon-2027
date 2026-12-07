// The miniature buildings may move to avoid overlap. Route dots stay at their projected coordinates.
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
