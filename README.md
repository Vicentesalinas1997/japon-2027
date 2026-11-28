# Japón 2027 · Guía de viaje familiar

Primera versión funcional. Incluye cuatro mapas ilustrados, seis destinos, fichas de lugares, itinerario por día, reservas por revisar, frases en japonés y respaldo del progreso. Funciona como sitio estático y usa los recursos del propio sitio para el modo avión. No requiere API, tarjeta, período de prueba, base de datos ni cuenta para los viajeros.

## Abrir en este computador

Desde la carpeta de este archivo:

```sh
python3 -m http.server 4177 --bind 127.0.0.1
```

Visita [http://127.0.0.1:4177](http://127.0.0.1:4177). La app necesita un servidor estático por HTTPS o localhost para instalarse y comprobar la descarga. Los cuatro archivos originales de la carpeta `maps/` también se pueden abrir de forma independiente.

## Compartir por WhatsApp gratuitamente

1. Para un enlace duradero, crea un repositorio **público** en GitHub Free con solo los archivos de esta carpeta. Revisa antes la información del itinerario y los derechos de las ilustraciones familiares. Deja fuera del repositorio las planillas originales, entradas, documentos personales y los archivos JSON de progreso.
2. En el repositorio abre **Settings → Pages**. Selecciona **Deploy from a branch**, rama `main`, carpeta `/(root)`, y guarda. GitHub publicará desde esa rama en cada actualización. No hace falta contratar un dominio.
3. Envía por WhatsApp el enlace HTTPS que aparece en **Settings → Pages**. En iPhone, abre ese enlace en Safari, toca **Compartir → Agregar a inicio** y vuelve a abrirlo desde el ícono.
4. En la app ya instalada entra en **Preparar → Guía sin conexión → Descargar para usar sin señal**. Espera la confirmación, activa modo avión y abre cada mapa desde la guía. Cada teléfono debe hacer su propia descarga. Si el sistema borra los datos de la app, vuelve a descargar la guía y restaura el respaldo de progreso que hayas exportado.

[Documentación de GitHub Pages y disponibilidad del plan gratuito](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Guía de Apple para agregar una web al inicio](https://support.apple.com/es-cl/guide/iphone/iphea86e5236/ios).

## Qué queda guardado

- La portada, los cuatro planos ilustrados, 73 fichas con dos fotos cada una, los horarios y las frases. El paquete base ocupa cerca de 18,7 MB.
- Los mapas de calles se descargan por zona desde Mapas. Tokio y DisneySea pesan 22 MB, Kioto y Uji 8,9 MB, Osaka 8,6 MB y las otras cuatro zonas juntas 8,6 MB. El mapa reúne los puntos del itinerario y puede mostrar la ubicación del teléfono con permiso. Las calles vienen de OpenStreetMap y Protomaps.
- El traductor usa modelos locales de Firefox Translations y se puede descargar por sentido. Español → japonés ocupa cerca de 92 MB y japonés → español cerca de 97 MB, con un motor compartido de 5,2 MB. Los dos sentidos juntos ocupan alrededor de 183 MB. La lectura requiere una voz local del sistema para el idioma de salida.
- Las marcas de visitado o descartado, favoritos, orden de actividades, tema y tipo de cambio viven en el navegador. Los respaldos JSON se pueden compartir entre los teléfonos. La importación combina las visitas y da prioridad al archivo si existe una marca para el mismo lugar. Un ajuste de tema o cambio de moneda permanece en el teléfono donde se eligió.
- **Herramientas → Entradas y direcciones** guarda capturas, PDFs de hasta 15 MB por archivo y direcciones para mostrar o copiar sin conexión. Una entrada puede quedar asociada al día del itinerario para abrirla desde ahí. Los archivos y direcciones quedan en el almacenamiento privado del navegador de cada dispositivo. Los respaldos de progreso incluyen solo los datos de progreso.
- En **Mapa de calles**, el enlace a Google Maps abre la zona seleccionada. Las fichas abren el punto del lugar en la aplicación o el sitio de Google. Antes de salir, descarga allí las áreas que vayan a recorrer si quieren usar los mapas de Google sin conexión. Las indicaciones a pie, en bici y en transporte público de Google Maps requieren Internet.
- **Traductor** incluye 40 frases para mostrar o reproducir con una voz japonesa local. El botón de Google Traductor abre el sitio de Google con el texto y el sentido elegidos. Las confirmaciones de reserva, la disponibilidad y el transporte en vivo se consultan en los sitios externos.

[Google Maps sin conexión en iPhone](https://support.google.com/maps/answer/6291838?co=GENIE.Platform%3DiOS&hl=es) · [Descargar idiomas en Google Traductor](https://support.google.com/translate/answer/6142473?co=GENIE.Platform%3DiOS&hl=es).

## Editar el viaje

- `data/trip.json` reúne los destinos, mapas, días, fichas y avisos en español. Conserva el identificador de cada lugar que siga vigente para que los respaldos de progreso funcionen en versiones futuras.
- Cada día del itinerario puede ofrecer una variante en `planB`, dentro de **Plan A y Plan B**. El Plan A usa el horario diario vigente.
- `maps/` contiene copias de ambos planos de Tokio y los planos de Kioto y Kansai. Salvo el nombre de archivo, las copias conservan el HTML de origen. La vista integrada permite volver a la guía. Cada mapa tiene además una opción para abrirlo aparte.
- Tokio adopta la programación usada para los planos con ambos alojamientos por definir. Los cinco días de Kansai mantienen la numeración del mapa hasta que la familia fije las fechas. Las visitas opcionales siguen identificadas. La cuenta regresiva apunta al 28 de enero, el primer día de actividades en Tokio. El Yen a pesos parte de la referencia familiar de 6,34 CLP/JPY, editable en Preparar.
- Si cambias código, datos o recursos, incrementa la versión de caché en `offline.js` y el parámetro `v` de su importación en `sw.js`. Actualiza la lista de recursos si agregas fotos o mapas. Al abrir la guía con señal se guarda la nueva versión y, cuando está completa, aparece **Abrir versión nueva**. La primera actualización desde la beta anterior puede requerir cerrar todas las pestañas de la guía y volver a abrirla.
- La calculadora de **Inicio → Herramientas** admite suma, resta, multiplicación, división y paréntesis. La tasa guardada en el dispositivo se puede cambiar allí o en **Preparar → Tipo de cambio**.
- Las licencias de mapas, motor de traducción y componentes están en vendor/LICENCIAS.md.
- Las fotos proceden de Wikimedia Commons. Cada ficha indica autor, fuente y licencia de sus dos imágenes. Algunos panoramas usan fotos del entorno, identificadas en el pie de foto. Las tarifas son referencias consultadas el 28 de noviembre de 2026 y se distinguen de los precios variables. Las conversiones usan la tasa editable guardada por la persona.
