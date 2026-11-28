// Shared by the app and the classic service worker. Increment with every release.
globalThis.JAPON_OFFLINE = {
  cache: 'japon-2027-beta-3',
  shell: [
    './index.html', './app.css', './app.js', './offline.js', './data/trip.json',
    './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'
  ],
  extras: [
    './maps/tokio-fase-1.html', './maps/tokio-fase-2.html', './maps/kioto.html',
    './maps/osaka-nara-kobe.html', './media/tokyo.jpg', './media/kioto.jpg',
    './media/osaka.jpg', './media/nara.jpg', './media/kobe.jpg', './media/minoh.jpg',
    './media/map-tokio-1.jpg', './media/map-tokio-2.jpg',
    './media/map-kioto.jpg', './media/map-kansai.jpg',
    './media/kaminarimon.webp', './media/sensoji.webp', './media/gyoen.webp', './media/gyoen-greenhouse.webp'
  ],
  size: '≈ 5,4 MB'
}
