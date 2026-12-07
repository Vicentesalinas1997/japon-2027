# Japón 2027 · Guía de viaje familiar

La guía reúne el itinerario de Japón 2027, mapas ilustrados interactivos, fichas con fotos, herramientas offline y respaldo del progreso. Tokio conserva dos fases en el itinerario y muestra sus días 1–12 en un plano común; Kioto tiene su propio mapa con el cronograma familiar actualizado, navegación táctil y fichas emergentes. La guía y las herramientas locales se pueden usar sin cuenta tras guardarlas. Las consultas online usan la cuenta de Google de cada viajero con las cuotas gratuitas de Apps Script.

## Abrir en este computador

Desde la carpeta de este archivo:

```sh
python3 -m http.server 4177 --bind 127.0.0.1
```

Visita [http://127.0.0.1:4177](http://127.0.0.1:4177). La app necesita un servidor estático por HTTPS o localhost para instalarse y comprobar la descarga. Los mapas HTML de la carpeta `maps/` se pueden abrir de forma independiente.

## Compartir por WhatsApp gratuitamente

1. Para un enlace duradero, crea un repositorio **público** en GitHub Free con solo los archivos de esta carpeta. Revisa antes la información del itinerario y los derechos de las ilustraciones familiares. Deja fuera del repositorio las planillas originales, entradas, documentos personales y los archivos JSON de progreso.
2. En el repositorio abre **Settings → Pages**. Selecciona **Deploy from a branch**, rama `main`, carpeta `/(root)`, y guarda. GitHub publicará desde esa rama en cada actualización. No hace falta contratar un dominio.
3. Envía por WhatsApp el enlace HTTPS que aparece en **Settings → Pages**. En iPhone, abre ese enlace en Safari, toca **Compartir → Agregar a inicio** y vuelve a abrirlo desde el ícono.
4. En la app ya instalada toca **Offline → Descargar para usar sin señal**. Espera la confirmación, activa modo avión y abre cada plano desde la guía. Cada teléfono debe hacer su propia descarga. Si el sistema borra los datos de la app, vuelve a descargar la guía y restaura el respaldo de progreso que hayas exportado.

[Documentación de GitHub Pages y disponibilidad del plan gratuito](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Guía de Apple para agregar una web al inicio](https://support.apple.com/es-cl/guide/iphone/iphea86e5236/ios).

## Qué queda guardado

- La portada, los planos ilustrados, las fichas con fotos, los horarios y las frases quedan guardados en el teléfono. El paquete base pesa aproximadamente 19,8 MB; puede variar un poco según caché y navegador.
- En **Mapa de calles → Local**, descarga cada zona con señal. Tokio y DisneySea pesan 22 MB, Kioto y Uji 8,9 MB, Osaka 8,6 MB y las otras cuatro zonas juntas 8,6 MB. El mapa reúne los puntos del itinerario y puede mostrar la ubicación del teléfono con permiso. Las calles vienen de OpenStreetMap y Protomaps.
- En **Traductor → Local**, descarga los idiomas por sentido. Español → japonés ocupa cerca de 92 MB y japonés → español cerca de 97 MB, con un motor compartido de 5,2 MB. Los dos sentidos juntos ocupan alrededor de 183 MB. Las 40 frases guardadas están disponibles desde la guía. La lectura requiere una voz local del sistema para el idioma de salida.
- Las marcas de visitado o descartado, favoritos, orden de actividades, tema y tipo de cambio viven en el navegador. Los respaldos JSON se pueden compartir entre los teléfonos. La importación combina las visitas y da prioridad al archivo si existe una marca para el mismo lugar. Un ajuste de tema o cambio de moneda permanece en el teléfono donde se eligió.
- **Herramientas → Entradas y direcciones** guarda capturas, PDFs de hasta 15 MB por archivo y direcciones para mostrar o copiar sin conexión. Una entrada puede quedar asociada al día del itinerario para abrirla desde ahí. Los archivos y direcciones quedan en el almacenamiento privado del navegador de cada dispositivo. Los respaldos de progreso incluyen solo los datos de progreso.
- **Online** usa un único mapa interactivo de OpenStreetMap para buscar lugares, ver los puntos del itinerario y calcular rutas. La búsqueda manual de lugares usa Nominatim y limita consultas a una por segundo; al elegir un resultado, se guarda en este dispositivo y queda disponible para las rutas. Las rutas a pie, en bicicleta o auto se dibujan en el mismo mapa; si está activo **Local** y se descargó la zona, el trazo se muestra sobre el mapa guardado. Se requiere internet para buscar y calcular; no hay rutas de tren ni datos de tráfico. Nominatim recibe el texto buscado; FOSSGIS recibe y registra las ubicaciones de ruta. Ambos servicios públicos funcionan con disponibilidad de mejor esfuerzo. El traductor reutiliza la conexión de Google después del primer handshake y ya no debe abrir una pestaña por cada frase. El correo elegido se guarda localmente, sin contraseña ni token.
- **Quitar descarga** está en el modo Local de cada mapa e idioma. La guía conserva los archivos vigentes al actualizar y descarta del caché las versiones obsoletas. Si se renovó una zona o un idioma, vuelve a descargar solo ese paquete. Las entradas y el progreso usan almacenamiento separado.

[Google Maps sin conexión en iPhone](https://support.google.com/maps/answer/6291838?co=GENIE.Platform%3DiOS&hl=es) · [Descargar idiomas en Google Traductor](https://support.google.com/translate/answer/6142473?co=GENIE.Platform%3DiOS&hl=es).

## Editar el viaje

- `data/trip.json` reúne los destinos, mapas, días, fichas y avisos en español. Conserva el identificador de cada lugar que siga vigente para que los respaldos de progreso funcionen en versiones futuras.
- Cada día del itinerario puede ofrecer una variante en `planB`, dentro de **Plan A y Plan B**. El Plan A usa el horario diario vigente.
- `maps/tokio.html` une las ilustraciones de ambas fases en un plano panorámico, con selector para enfocar cada día del 1 al 12, gestos táctiles, zoom y búsqueda de lugares. `maps/kioto.html` muestra la actualización familiar del 2 al 6 de febrero con días, horarios, paradas tocables, zoom, desplazamiento y fichas emergentes con fotos, precios y consejos. Ambos planos se guardan para usarlos sin señal.
- Tokio adopta la programación usada para los planos con ambos alojamientos por definir. Los cinco días de Kansai mantienen la numeración del mapa hasta que la familia fije las fechas. Las visitas opcionales siguen identificadas. La cuenta regresiva apunta al 28 de enero, el primer día de actividades en Tokio. El Yen a pesos parte de la referencia familiar de 6,34 CLP/JPY, editable en Preparar.
- Si cambias código, datos o recursos, incrementa la versión de caché en `offline.js` y el parámetro `v` de su importación en `sw.js`. Actualiza la lista de recursos si agregas fotos o mapas. Al abrir la guía con señal se guarda la nueva versión y, cuando está completa, aparece **Abrir versión nueva**. La primera actualización desde la beta anterior puede requerir cerrar todas las pestañas de la guía y volver a abrirla.
- La calculadora de **Inicio → Herramientas** admite suma, resta, multiplicación, división y paréntesis. La tasa guardada en el dispositivo se puede cambiar allí o en **Preparar → Tipo de cambio**.
- Las licencias de mapas, motor de traducción y componentes están en vendor/LICENCIAS.md.
- Las fotos proceden de Wikimedia Commons. Cada ficha indica autor, fuente y licencia de sus dos imágenes. Algunos panoramas usan fotos del entorno, identificadas en el pie de foto. Las tarifas son referencias consultadas el 6 de diciembre de 2026 y se distinguen de los precios variables. Las conversiones usan la tasa editable guardada por la persona.
