# Catálogo de películas

Catálogo personal de películas y series. La página es estática y está alojada en GitHub Pages. Los datos del catálogo viven en una hoja de Google Sheets, y Apps Script completa la información desde TMDB y YouTube.

Página: https://ado200.github.io/catalogo-peliculas/

## Arquitectura

| Componente | Función |
|---|---|
| GitHub Pages | Aloja la app: `index.html`, `paquete.js`, `paquete.css`, `manifest.json` y `sw.js`. |
| Cloudflare (Worker «catalogo-peliculas») | Servidor pequeño solo para «Juntos» (`servidor/`): guarda los enlaces compartidos en la base gratuita de un Durable Object y manda los avisos (Web Push). Ver «Juntos: ver películas con alguien». |
| Google Sheets | Base de datos del catálogo (títulos, datos, temas, tráilers). |
| Apps Script (`Código.gs`) | Completa datos desde TMDB y YouTube. Tiene un activador que corre `completarTodo` cada 10 minutos. |
| Apps Script (`Datos.gs`) | Llena las columnas de TMDB (fondo, logo, dónde verla, calificación, clasificación y etiquetas), revisa las series y guarda la filmografía de tus actores. Corre `ponerDatosAlDia` cada hora. Ver [apps-script/LEEME.md](apps-script/LEEME.md). |
| Google Drive (`appDataFolder`) | Guarda las marcas personales de cada usuario en un archivo `marcas.json` privado de la app. |
| Google Identity Services | Inicio de sesión con cuenta de Google. |

## Flujo de datos

1. El usuario inicia sesión con Google. La página recibe un token de acceso temporal en el navegador.
2. La página lee la hoja de Sheets con ese token para mostrar el catálogo.
3. Las marcas personales (vista, pendiente, estrellas) se leen y escriben en `marcas.json`, dentro de la carpeta privada de la app en el Drive del propio usuario.
4. Una copia de las marcas se guarda en `localStorage` del navegador para uso sin conexión.
5. Las imágenes se cargan desde `image.tmdb.org` y los tráilers desde YouTube.

## Permisos (scopes) solicitados

- `https://www.googleapis.com/auth/spreadsheets`: leer y escribir en las hojas de la cuenta. Es más amplio de lo necesario. La página solo usa la hoja con el ID definido en el código.
- `https://www.googleapis.com/auth/drive.appdata`: acceso solo a la carpeta privada de la app. No da acceso al resto del Drive.

## Datos que maneja el sistema

| Dato | Dónde se guarda | Quién puede leerlo |
|---|---|---|
| Catálogo (títulos, sinopsis, tráilers, temas) | Hoja de Google Sheets | Cuentas con acceso a la hoja |
| Series y capítulos con fechas de estreno | Pestañas `series` y `episodios` de la hoja | Cuentas con acceso a la hoja |
| Filmografía de tus actores (de TMDB) | Pestaña `actores` de la hoja | Cuentas con acceso a la hoja |
| Marcas personales | `marcas.json` en el Drive del usuario | Solo el usuario que inicia sesión |
| Copia local de marcas | `localStorage` del navegador | Solo ese navegador |
| Preferencias de la app (tema, avisos cerrados en Inicio, última elección del Oráculo) | `localStorage` del navegador | Solo ese navegador |
| Agenda de avisos del teléfono (si encendiste «Avisos en el teléfono») | Caché del navegador (`catalogo-avisos`) | Solo ese teléfono |
| Claves de TMDB y YouTube | Propiedades del script en Apps Script | Solo quien tenga acceso al proyecto de Apps Script |
| «Juntos»: nombres, votos, respuestas, películas de las listas, cartas a amigos y suscripciones de avisos | Servidor «Juntos» (Cloudflare), hasta que vence cada enlace | Solo quien tiene el enlace; votos y suscripciones, ni eso (ver «Juntos») |
| Llaves de tus enlaces de «Juntos» | `localStorage` (`juntos_salas`) | Solo ese navegador |

## Secretos (nunca en el repositorio)

- `TMDB_TOKEN` y `YOUTUBE_KEY` se guardan en Apps Script, en Configuración del proyecto → Propiedades del script.
- La llave de los avisos de «Juntos» (VAPID) la crea el propio servidor la primera vez y vive solo en su base de Cloudflare; no hay que configurarla.
- El ID de cliente OAuth y el ID de la hoja sí están en `index.html`. No son secretos, pero si cambian hay que actualizarlos en ambos lugares.

## Dependencias externas

- TMDB: datos de títulos, pósters y reparto. Se requiere atribución y no se debe sugerir que TMDB respalda el proyecto.
- YouTube Data API v3: búsqueda y validación de tráilers.
- Google Identity Services y las APIs de Sheets y Drive.
- Chart.js 4.4.1 (licencia MIT, en `vendor/`): las gráficas de Estadísticas. Se sirve desde la propia página.
- Formas del mapa del mundo (`vendor/mapa-mundo.json`): Natural Earth 1:50m (dominio público), en el formato de world-atlas (licencia ISC). Ver `vendor/mapa-mundo.LICENSE.md`.

## Cómo desplegar

1. Copia la hoja de cálculo y anota su ID.
2. Crea un proyecto de Apps Script, pega `Código.gs`, agrega `TMDB_TOKEN` y `YOUTUBE_KEY`, y activa el activador de `completarTodo` cada 10 minutos. Agrega también `Datos.gs` y ejecuta `crearDisparadoresDatos` una vez (paso a paso en [apps-script/LEEME.md](apps-script/LEEME.md)).
3. En Google Cloud, activa Google Sheets API, Google Drive API y YouTube Data API v3. Crea un ID de cliente OAuth tipo aplicación web y agrega el origen de la página en "Orígenes de JavaScript autorizados".
4. Cambia `HOJA_ID` y `CLIENT_ID` en `index.html`.
5. Sube el repositorio completo a uno público y activa GitHub Pages (rama `main`, carpeta raíz). El flujo «Versionar la app automáticamente» arma el paquete y pone la versión en cada cambio.
6. Para «Juntos»: en Cloudflare › Workers, conecta el repositorio (Workers Builds) a un Worker llamado `catalogo-peliculas`. Cada cambio en `main` se publica solo con `wrangler.jsonc`. Si cambias el nombre o la cuenta, cambia la dirección del servidor en `app-41-juntos.js` y `juntos.js` (constante `API`) y los orígenes permitidos en `servidor/index.js`.

## Velocidad: el paquete

La app se escribe en muchos archivos (`app-*.js` y `estilos*.css`), pero el navegador descarga solo dos: `paquete.js` y `paquete.css`. Los arma `herramientas/empaquetar.mjs`: minimiza cada archivo y los une en el orden de `herramientas/paquete.json`, sin cambiar cómo funcionan.

- Para armarlo a mano: `npm install --no-save esbuild@0.24.2` (una sola vez) y luego `node herramientas/empaquetar.mjs`. Escribe el paquete y pone su huella (`?v=…`) en `index.html` y `sw.js`.
- Si se te olvida, no pasa nada: el flujo «Versionar la app automáticamente» lo vuelve a armar en cada cambio a `main`.
- Para agregar un archivo de código o de estilos, súmalo en su lugar en `herramientas/paquete.json`. La herramienta avisa si hay un `app-*.js` o `estilos*.css` que no está en la lista.
- `node herramientas/empaquetar.mjs --comprobar` no escribe nada: falla si el paquete no está al día.
- No edites `paquete.js` ni `paquete.css` a mano: se sobrescriben.

Qué se descarga y cuándo:

| Pieza | Cuándo |
|---|---|
| `index.html`, `paquete.css` y `paquete.js` | Al abrir. Con el service worker, salen al instante de la copia guardada. |
| Acceso de Google (`accounts.google.com/gsi/client`) | Cuando la página ya terminó de cargar. Si tocas «Entrar» antes, el botón espera a que llegue. |
| Gráficas (`vendor/chart.umd.js`) | La primera vez que abres Estadísticas. |
| Mapa del mundo (`vendor/mapa-mundo.json`, unos 31 KB) | La primera vez que abres «Mapa de viaje» o tu Pasaporte de cine. Luego queda guardado y sirve sin conexión. |

El service worker guarda la app completa: la página, el paquete y los íconos. Los archivos con huella se sirven primero desde la copia guardada, porque una huella nueva siempre es un archivo nuevo. Cuando hay una versión nueva, la página solo se guarda después de su paquete, así la copia nunca queda a medias sin conexión.

## Columnas opcionales de la hoja

La ficha de la app, las fichas públicas, Tu Hoy y el Oráculo usan estas columnas si existen. Todas son opcionales: si faltan o están vacías, se usa el respaldo de la tabla. `Datos.gs` crea y llena las siete primeras desde TMDB (`fondo`, `logo`, `clasificacion` y `etiquetas`, solo si están vacías); las tres últimas las llenas tú.

| Columna | Qué guarda | Si falta |
|---|---|---|
| `fondo` | URL de la imagen de fondo (backdrop) de TMDB, por ejemplo `https://image.tmdb.org/t/p/original/abc.jpg`. El tamaño se ajusta solo. | El póster desenfocado |
| `logo` | URL del logo del título (PNG con transparencia de TMDB). Solo se usa si se lee bien sobre el fondo. | El título en texto |
| `donde_ver` | Plataformas en México, separadas por comas: `Netflix, Prime Video` | Botón «Buscar dónde verla en México» (JustWatch) |
| `donde_ver_link` | Página de proveedores de TMDB o JustWatch. Debe empezar con `https://`. | Búsqueda en JustWatch México |
| `calificacion_tmdb` | Calificación de TMDB de 0 a 10 (`7.8` o `7,8`) | No se muestra |
| `clasificacion` | Clasificación por edad de México (`A`, `B`, `B15`, `C`); si México no tiene, la de EE. UU. (`R`, `TV-MA`…). Con «En familia», el Oráculo evita `B15`, `C`, `D`, `R`, `NC-17`, `TV-MA` y `18`. | No se muestra y no se filtra por edad |
| `etiquetas` | Palabras clave de TMDB, en inglés y separadas por comas (`dual identity, fight, insomnia`). Ayudan a saber el tono de cada título para el ánimo. | El tono sale de la sinopsis, los géneros y los temas |
| `banda_sonora` | Enlace a la banda sonora (Spotify, YouTube Music…) | Búsqueda en Spotify |
| `resena_publica` | Tu opinión, para la ficha pública | No se muestra |
| `estrellas_publicas` | Tus estrellas para la ficha pública, de 1 a 5 | No se muestran |

`Datos.gs` también agrega `tmdb_revision`: la fecha en que revisó cada fila. Escribe `a mano` en una fila para que no la toque nunca.

También se aceptan estos nombres: `backdrop` o `fondo_url`, `logo_url`, `plataformas` o `proveedores`, `tmdb_calificacion`, `voto_tmdb` o `tmdb_voto`, `certificacion`, `soundtrack`, `reseña_publica` o `mi_opinion`, y `mis_estrellas`.

## Fichas públicas (enlaces para compartir)

Cada título tiene una página pública en `p/<título>.html` (por ejemplo, `p/respira.html`) y hay una vitrina con todo el catálogo en `p/`. Se ven **sin iniciar sesión** y, al pegar el enlace en WhatsApp o Telegram, muestran el póster y la sinopsis. Los botones «Compartir» y «Copiar enlace» de la app usan estas páginas.

- **Qué se publica:** título, tipo, año, duración, país, género, dirección, reparto con fotos, sinopsis, póster, fondo, tráiler, ID de TMDB, fecha de estreno, saga, colores del póster, calificación de TMDB, clasificación y «Dónde verla» (`donde_ver`, `donde_ver_link`). Tu reseña (`resena_publica`, `estrellas_publicas`) aparece solo si la llenas en la hoja. **Nunca** se copian la columna `link` (tu enlace para ver la película) ni las marcas, notas o estrellas de tu Drive.
- **Imagen para compartir:** cada ficha tiene una imagen de 1200×630 en `p/og/<título>.jpg`, con el fondo, el póster, el título, los datos y la calificación. Es la que muestran WhatsApp, Telegram y X al pegar el enlace. Ver «Imágenes para compartir» abajo.
- **Buscadores:** las fichas llevan `noindex`, así que Google no las lista. Para que sí aparezcan, agrega `INDEXAR: "true"` en el `env` del paso «Generar fichas» de `.github/workflows/publico.yml`.
- **Cómo se generan:** el flujo `.github/workflows/publico.yml` corre cada 6 horas (y con el botón «Run workflow» en la pestaña Actions). Lee la pestaña del catálogo publicada como CSV, ejecuta `herramientas/generar-publico.mjs` y sube los cambios de `p/`.
- **Título recién agregado:** mientras no exista su ficha, `404.html` abre la app con `?id=<título>`.
- **Nombres repetidos:** el primer título se queda con el nombre y los siguientes llevan el año (`respira-2016`). La app usa la misma regla (`slugPublico` en `app-01c-inicio-secciones.js`).

### Configuración (una sola vez)

1. En Google Sheets: **Archivo → Compartir → Publicar en la web**. Elige **solo la pestaña del catálogo** (no «Documento completo») y el formato **Valores separados por comas (.csv)**. Pulsa **Publicar** y copia el enlace.
2. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Nombre: `CATALOGO_CSV_URL`. Valor: el enlace del paso 1. Se guarda como secreto para que nadie vea el CSV completo, que incluye la columna `link`.
3. En la pestaña **Actions**, abre «Publicar fichas públicas» y pulsa **Run workflow**.

Para dejar de publicar: en Sheets, **Publicar en la web → Detener publicación**, y borra la carpeta `p/`.

Para probar en local: `node herramientas/generar-publico.mjs ruta/al/catalogo.csv`.

### Imágenes para compartir

- Las crea `herramientas/imagen-og.mjs` con la librería [sharp](https://sharp.pixelplumbing.com/) y la fuente Inter. El flujo las instala en cada corrida (`fonts-inter` y `sharp@0.35.6`); no hay `package.json` ni carpeta `node_modules` en el repositorio.
- Solo se vuelven a crear las que cambian: `p/og/huellas.json` guarda una huella de los datos de cada imagen. Las de títulos borrados se eliminan.
- Si sharp no se instala o una imagen falla, la ficha se publica igual y usa el póster como vista previa.
- Para cambiar el diseño de todas las imágenes, edita `imagen-og.mjs` y sube `DISENO_OG` en `generar-publico.mjs`: así se vuelven a crear todas.
- En local, instala sharp con `npm install --no-save sharp@0.35.6` antes de generar. Con `SIN_IMAGENES=1` se generan solo las páginas.

## Inicio: Tu Hoy

`app-27-tu-hoy.js` y `estilos-tu-hoy.css`. Inicio abre con:

1. **Saludo y resumen:** la fecha, un saludo según la hora y una línea con lo de la semana (vistas, pendientes y racha). Debajo, **una frase de Estela que resume tu día**: el clima y el día («Lluvia y viernes: noche perfecta para…»), tu plan de la semana con alguien, el estreno de una de tus sagas, cómo va tu maratón o lo que aún no le cuentas. Todo se calcula en el navegador.
2. **Tarjeta para decidir:** una sola propuesta y el porqué (cuánto dura, a qué hora termina, cuánto lleva esperando). Da prioridad a los planes con alguien para hoy, a lo que cabe antes de dormir (23:30, o 00:30 viernes y sábado) y a tus géneros con mejor promedio. Evita la segunda parte de una saga si no viste la anterior. Las series se proponen por su siguiente capítulo. «Otra» cambia la propuesta y «Ayúdame a elegir» abre el Oráculo. La tarjeta cambia con la hora (`TuHoy.modo()`):
   - **De día** (de 5:00 a 18:00), «Planea tu noche»: la función se propone a las 9:00 p. m. «Apartar para esta noche» la guarda (`tuhoy_plan_noche`) y ofrece «Agregar al calendario» (un `.ics` con aviso 15 minutos antes), «Cambiar» y «Ver ahora».
   - **De noche**, «Tu función de hoy»: lo que apartaste, o la mejor propuesta, lista para «Empezar».
   - **A la mañana siguiente**, «Anoche viste · ¿Qué te pareció?» (después de mediodía, «Ayer viste»): cinco estrellas, cada una con su significado («5 estrellas: una joya»), y «Escribir reseña» abre Estela crítica. «Después» no vuelve a preguntar hoy. Si marcaste cinco o más títulos el mismo día (poner al día el catálogo), no pregunta.
   - **Un maratón a medias va primero:** «Tu maratón · 2 de 3», con «Ver la siguiente» y «Terminar aquí».
3. **Bandeja de avisos:** reúne en un solo lugar los planes con alguien, los estrenos de tus sagas, lo próximo en cine que tienes pendiente y lo que lleva más de 30 días en pendientes. Muestra tres avisos y el resto con «Ver más». Cerrar un aviso lo oculta 1 día; «Decidir», 7 días, y un estreno en cine, hasta su fecha. Se guarda en `localStorage` (`bandeja_cerrados`); los planes usan el cierre de siempre.

Los bloques que Tu Hoy reemplaza («Para esta noche», el encabezado anterior y los avisos sueltos) quedan ocultos con CSS. Si el módulo no arranca, Inicio se ve como antes.

## El Oráculo

`app-28-oraculo.js` y `estilos-oraculo.css`. Una hoja (oscura con el tema oscuro y clara con el claro) que hace tres preguntas: **cuánto tiempo tienes**, **con quién la ves** y **qué se te antoja**. Responde con tres tarjetas, cada una con su porcentaje de afinidad (50 a 99 %) y sus razones: si cabe en tu tiempo y a qué hora termina, tu promedio en ese género, cuánto lleva en pendientes, con quién la tenías planeada o en qué capítulo vas.

- Cada tarjeta tiene «Ver película» (abre la sala con la película puesta) y «Otra». Dice «Seguir» en una serie que vas viendo y «Empezar» si el título no tiene enlace.
- **Duelo:** dos pendientes, eliges una. **Torneo de 8**, como un Mundial: cuartos, semifinales y final (de 4 si no alcanzan). Entran primero las tres que ves y luego tus pendientes; la 1 y la 2 del ranking solo pueden cruzarse en la final. El cuadro muestra quién va pasando, «Atrás» deshace el último partido y la ganadora dice a quién le ganó en cada ronda.
- **El ánimo según el tono** (`app-38-tono.js`): cada título tiene seis rasgos de 0 a 1 (divertida, intensa, oscura, emotiva, tierna y para pensar) que salen de su sinopsis, sus géneros, sus temas y las `etiquetas` de TMDB. Cada ánimo («Tranquilo», «Emocionado», «Quiero reír», «Melancólico», «Para pensar») pide su mezcla: «Parásitos» es comedia, pero oscura, y ya no sale primero en «Quiero reír». La razón lo dice («Divertida y tierna: va con tu ánimo») y la ficha muestra el tono («Divertida y tierna, para relajarte»). También ordena el catálogo con el ánimo.
- **Ordenar el catálogo con este ánimo:** aplica el ánimo elegido a la lista de Películas.
- La última elección se guarda en `localStorage` (`oraculo_ultimo`).

Los accesos de siempre ahora abren el Oráculo con su pregunta ya resuelta:

| Acceso | Abre |
|---|---|
| «Para esta noche», el botón 🍿 «Qué ver esta noche» y `?accion=noche` | El tiempo hasta dormir ya calculado; pregunta con quién |
| «¿Cómo te sientes?» | Directo a la pregunta del ánimo |
| «Sorpréndeme», «Sorpresa con reglas» y «Al azar» | Directo a tres propuestas al azar entre lo que más te va |
| «Noche temática» y «Temática» | Las propuestas con el tema de hoy |
| «Duelo» (Películas) | Un duelo entre tus dos pendientes más fuertes |
| «Ayúdame a elegir» (Tu Hoy) | Desde la primera pregunta |
| «🎬 Maratón» (Herramientas › Descubrir) y Estela («ármame un maratón de 6 horas») | El plan del maratón |

**Maratón** (`app-39-maraton.js`): un plan para la noche completa, que dibuja el Oráculo.

- Eliges cuántas (de 2 a 5) o una saga con al menos dos por ver. La saga va en su orden y una secuela nunca entra sin la anterior: si eliges la tercera, entran antes la primera y la segunda. No entra nada sin estrenar ni series.
- Entre una y otra, un descanso de 15 minutos; si el maratón cruza la hora de la cena (o de la comida), una pausa de 45. Cada película dice a qué hora empieza, y arriba, a qué hora termina todo. La hora de inicio se cambia y el plan se recalcula sin perder lo que cambiaste.
- «Otra» cambia solo esa película (no aparece en las que otra del plan necesita). «Agregar al calendario» descarga un `.ics` con un evento por película, que dice qué pausa sigue.
- «Empezar el maratón» pone la primera en la sala y guarda la cola en el navegador (`maraton_activo`). Al tocar «Terminé», la sala propone la siguiente («Ver la siguiente», «Más tarde» o «Terminar aquí»); al final, «¡Maratón completo!».

## Clasificar como juego

`app-04b-clasificador.js` («⚡ Clasificar», en Herramientas › Planear y recordar). Una tarjeta a la vez, con la siguiente asomando detrás:

- Deslizas con el dedo o el mouse, o usas las flechas: **→ pendiente**, **← descartar** y **↑ para verla con alguien** (también queda en pendientes). También hay botones.
- Vibra al decidir (distinto para «con alguien») y lleva una **racha** de decisiones seguidas; superar tu récord (`clasificar_record`) se celebra. Con movimiento reducido no vibra ni anima.
- **Z** (o el botón «Deshacer») regresa la última tarjeta con su marca. Esc cierra.
- Al final, el resumen de la ronda: cuántas pendientes, para ver con alguien y descartadas.

## Cerebro de gustos, ADN cinéfilo y Estela crítica

**Cerebro** (`app-29-cerebro.js`) aprende de tus marcas, todo en el navegador:

- Cada calificación cuenta respecto a **tu promedio**: si sueles dar 4,5 ★, un 3 ★ resta.
- Señales: géneros, dirección, reparto principal, década, país, duración y tipo (película o serie). Lo que descartas y lo que rechazas con «Otra» también cuenta, en contra.
- Las señales raras pesan más que las comunes (un director poco frecuente dice más de ti que «Drama»).
- Da un **porcentaje de coincidencia** con su razón: «77 % para ti: dirige Denis Villeneuve (le diste 5★ a «Dune: Parte dos»)». Aparece en la ficha, en Tu Hoy, en el Oráculo y en las recomendaciones.
- En las recomendaciones guarda un lugar para algo **fuera de tu zona** (un país o una década que casi no ves).
- Se activa con 3 calificaciones o 6 señales; antes se usa el cálculo anterior por género.

**ADN cinéfilo** (`app-30-adn-critica.js`, botón «Tu ADN cinéfilo» en Inicio): un radar con seis ejes (Emoción, Adrenalina, Risa, Miedo, Imaginación, Realidad), comparado con hace un mes. También muestra tus rasgos (dirección favorita, reparto, década, cine del mundo, duración y cómo calificas) y tres pendientes que van contigo. Necesita al menos 3 vistas.

**Estela crítica:** para lo que viste en los últimos 3 días sin nota, aparece un aviso «¿Qué te pareció?» en Tu Hoy (también está el botón «Reseña con Estela» en la ficha). Pide estrellas, cómo te dejó y qué fue lo mejor, y redacta la reseña, que puedes cambiar antes de guardar. La reseña se guarda como tu nota y las estrellas como tu calificación. Si ya tenías nota, se agrega al final.

## Modo Función, tema de la película y computadora

**Modo Función: la sala** (`app-31-funcion.js`, `estilos-funcion.css`). Ver una película es un solo botón, **«Ver película»**, con el mismo nombre en la ficha («Ver serie» en las series), en Tu Hoy y en el Oráculo; también puedes pedírselo a Estela («ponla»). En Tu Hoy y el Oráculo dice «Seguir» en una serie que vas viendo y «Empezar» si el título no tiene enlace (`ModoFuncion.etiqueta`). Abre una pantalla oscura con la luz del póster y la película puesta ahí mismo, con tu enlace de la columna `link`. Debajo: «Función de las 9:40 p. m. · termina a las 11:47 p. m.», el avance, «Terminé» y «Cancelar función».

- «Ver película» la abre **directo en pantalla completa** (en el celular, además, intenta girarla a horizontal). Al salir de ella, el botón de arriba la vuelve a poner. En iPhone el navegador no permite pantalla completa a las páginas: ahí se ve en la sala. Debajo de la película, **«Ajustar pantalla»** y **«Abrir aparte»**, por si esa página no deja verla dentro de la app.
- **«Ajustar pantalla»:** muchas páginas ponen el reproductor entre su barra de arriba y su menú del costado. Se ve la página completa con un recuadro encima. Arrastras sus bordes (o los mueves con las flechas; Mayús da pasos largos) hasta que solo quede el reproductor, y tocas «Listo» o Enter. «Ver todo» lo devuelve a la página completa y Esc cancela.
  - La app lo recuerda **por sitio y por tipo de aparato** (celular o computadora): la próxima película de ese sitio entra ya ajustada.
  - Se guarda en el navegador (`sala_marcos`) y viaja con tus marcas a tus otros aparatos (`__salaMarcos`).
  - Funciona así: la página se dibuja siempre del mismo tamaño y se escala para que el reproductor quepa sin deformarse; lo de fuera queda oculto (`clip-path`).
  - En el celular, la pantalla toma la forma del video, sin franjas negras.
  - **Play automático:** la app no puede apretar el play de una página de otro sitio, porque el navegador no lo permite. Solo los enlaces de YouTube empiezan solos.
- Con el celular de lado, la película ocupa toda la pantalla.
- **«×» o Esc** vuelven a la app y la película sigue: la sala se vuelve una barra abajo («En función», el título y la hora de término). Al tocarla regresas a la sala sin que la película empiece de nuevo. Su «×» quita la película, y la función sigue en Inicio.
- Sin enlace en la hoja, la sala muestra el póster y un solo botón: «Dónde verla» (la página de TMDB con sus plataformas o la búsqueda en JustWatch). En la ficha, esos títulos muestran «Ver tráiler» o «Dónde verla».
- Ya no existen «Empezar función» ni el «Modo cine» del tráiler. El tráiler sigue en su sección de la ficha, y «Tráiler» en la portada de Inicio lo pone en el reproductor flotante.
- La función queda guardada en el navegador (`funcion_activa`). Si cierras la pantalla, Inicio muestra «En función» con lo que falta; al tocarla vuelves a la sala, que ofrece «Ver película».
- «Terminé» quita la película, la marca como vista (o el episodio, en una serie) y Estela crítica pregunta qué te pareció. En una serie sin capítulos cargados se abre su lista para marcar el episodio.
- **Volver a verla:** si ya estaba vista, «Terminé» guarda la fecha de hoy en su historial (una vez por día), así cuenta en tu diario y en Tu año en cine. Si ya tiene estrellas, no vuelve a pedir la reseña.
- Si pasa la hora de término sin respuesta, la bandeja de avisos pregunta «¿Terminaste…?». «Sí» la marca como vista; quitar el aviso la deja en pendientes. Después de día y medio la función se olvida sola.

**Tema de la película:** la app toma el color del póster de lo que vas a ver (la función en curso o la propuesta de Tu Hoy): un brillo suave arriba y el color de la pestaña activa, con contraste revisado (WCAG AA). Se apaga en Ajustes con «Tema de la película» (`tema_pelicula`). Con alto contraste no se aplica.

**Computadora** (`app-32-escritorio.js`, `estilos-escritorio.css`), desde 1100 px de ancho:

- Barra lateral con Inicio, Catálogo y Buscar, y Estela abajo.
- Contenido ancho, Inicio en dos columnas (la propuesta del día junto a los avisos) y 6 pósters por fila en una pantalla de 1440 px (8 con el botón de columnas).
- La ficha se abre como panel a la derecha, sin tapar todo el catálogo.

## Tu memoria de cine: tu año, tu diario y juegos

En Inicio, la sección **«Tu memoria de cine»** reúne todo en mosaicos: Tu año en cine, Diario, Pasaporte, ADN cinéfilo, Logros, Retos del mes, Trivia del día y Seis grados.

**Tu año en cine** (`app-33-memoria.js`, `estilos-memoria.css`): historias a pantalla completa, como las de las redes sociales.

- Diez historias: portada con tus pósters, tus números (títulos, horas, películas y series), tus meses, tu primera y tu última del año, tu dirección favorita, la que más te movió, con quién viste más, tu cine del mundo, tu personalidad de cine y el cierre.
- Cada historia toma los colores de su póster. Avanzan solas; se pausan al mantener el dedo, con la barra espaciadora o si cambias de pestaña. Con teclado: flechas para moverte y Esc para cerrar.
- «Compartir» crea una imagen de 1080 × 1920 con tu año.
- Del 1 de diciembre al 15 de enero, la bandeja de avisos dice que tu año está listo (con al menos 3 títulos vistos en el año). En enero muestra el año anterior.
- También se abre desde la tarjeta «Tu huella» y desde Herramientas.

**Diario visual:** un calendario por mes con el póster de lo que viste cada día (con «+N» si viste más de uno). Al tocar un día ves sus títulos; abajo, «Tu año en colores» (un punto por día, del color del póster) y la lista del mes con tus notas.

**Pasaporte de cine y Mapa de viaje:** el Pasaporte (desde un boleto de la ficha, Tu memoria de cine o Herramientas › Planear y recordar) junta tus funciones, tus países con su sello y tus boletos. Arriba de los sellos, **«Tu mapa»**: un mapa del mundo con los países que visitaste con el cine pintados; al tocar uno se abre en el Mapa de viaje. **«Mapa de viaje»** (Herramientas › Descubrir) pinta todo tu catálogo: azul fuerte donde ya viste algo, azul claro donde tienes algo por ver y gris donde no hay nada. Se acerca por continente (Mundo, América, Europa, Asia, África y Oceanía) y al tocar un país, en el mapa o en la lista de abajo, salen sus películas. Los países chicos llevan un punto que se puede tocar. Con mouse, cada país muestra su nombre y cuántas películas tiene. La lista de países es el camino con teclado y lector de pantalla.

- El mapa (`app-40-mapa-mundo.js`, `estilos-mapa.css`) se dibuja en SVG con `MapaMundo.dibujar(caja, { estados, info, alTocar, regiones, leyenda, etiqueta })`. Las formas están en `vendor/mapa-mundo.json`: ya proyectadas (Equal Earth, sin la Antártida) y con el código ISO de cada país. Se regeneran con `herramientas/mapa-mundo.mjs` (las instrucciones están al principio del archivo) y luego `node herramientas/empaquetar.mjs`.
- Los países se reconocen en español, en inglés (como llegan de TMDB) o con su código: «United States of America», «EE. UU.» y «US» son el mismo país y cuentan una vez (`codigoPais`, `normPais` y `nombrePais` en `app-05a-descubrimiento.js`). El nombre lo pone el navegador; los países que ya no existen conservan su nombre (la Unión Soviética se pinta en Rusia).

**Logros** (`app-34-juegos.js`): 20 medallas de bronce, plata y oro (títulos vistos, semanas seguidas, países, clásicos, notas, calificaciones, compañía, la trivia, Seis grados y los retos). Las que te faltan muestran tu avance. Una vez ganada, la medalla se queda aunque después cambies tus marcas. La primera vez se guardan sin avisar las que ya tenías; después, cada medalla nueva avisa al momento.

**Retos del mes:** tres retos hechos con tus datos, que cambian cada mes:

- Siempre uno de cantidad: tu promedio de los últimos 6 meses, más uno (entre 2 y 8).
- Dos más, elegidos de: el rasgo de tu ADN que menos ves, un país que todavía no visitas, la pendiente que más tiempo lleva esperando (30 días o más), otra de la dirección que mejor calificas o un clásico de antes de 1980.
- Cada uno propone un título de tu catálogo que ya se estrenó y aún no ves. Sustituyen al «Reto del mes» fijo en Estadísticas › Año y reto.

**Trivia del día:** una pregunta sobre tu propio catálogo (quién la dirigió, en qué año se estrenó, quién actúa, de qué país es, cuál se estrenó primero o cuánto dura), con preferencia por lo que ya viste. Es la misma pregunta todo el día. La racha cuenta los días seguidos que juegas, aciertes o no. Mientras no la juegues, aparece en la bandeja de avisos.

**Seis grados:** eliges dos títulos de tu catálogo y muestra el camino más corto entre ellos a través de la dirección y los primeros 10 nombres del reparto («Damien Chazelle dirigió las dos»). «Sorpréndeme» elige dos títulos lejanos (de 2 a 4 pasos, cuando los hay).

Logros, retos y trivia se apagan con el interruptor **«Juegos»** de Ajustes (`juego_on`); Tu año en cine y el diario, con **«Herramientas»**.

**Tema claro:** el Oráculo y las hojas que comparten su estilo (Estela crítica, ADN, Diario, Logros, Retos, Trivia, Seis grados y «Agregar») y la tarjeta de Tu Hoy siguen el tema de la app. Todo su color sale de variables (`--or-*` en `estilos-oraculo.css`, `--dc-*` en `estilos-tu-hoy.css`); el tema claro solo las cambia, con contraste AA revisado. Alto contraste sigue oscuro.

Datos que se guardan en el navegador: `memoria_colores` (colores de los pósters), `memoria_ano_visto`, `logros_fechas` y `logros_inicial`, `retos_mes` y `retos_completos`, `trivia_estado` y `grados_conexiones`. No se suben a ningún lado.

## Agregar desde cualquier app

En Android, con la app instalada desde Chrome, el catálogo aparece en el menú **Compartir** de otras apps (IMDb, Netflix, YouTube, Letterboxd, el navegador…). Al compartir algo (`app-35-recibir.js`):

- Se abre una hoja que entiende lo que llegó: saca el título y el año del texto o del enlace (también de los enlaces de TMDB, Letterboxd y JustWatch) y quita el nombre del sitio y palabras como «Tráiler oficial».
- Si ya está en tu catálogo, dice **«Ya la tienes»** y ofrece «Ver ficha» y «Pendiente». Si se parece a algo (otro año, una letra distinta, el título en otro idioma), pregunta **«¿Es esta?»**.
- Si no está, **«Agregar a tu hoja»** escribe una fila nueva **con el título** (y, si llegó un enlace de TMDB, si es película o serie y su año) y, si dejas la casilla, la marca como pendiente. `Código.gs` la completa en su siguiente vuelta (portada, sinopsis, tráiler).
- Si todavía no entras, la pantalla de entrada dice qué te compartieron y la hoja se abre sola al entrar.
- También se abre desde el menú: **Planear y recordar › ➕ Agregar película o serie**.

`manifest.json` declara el `share_target` con los parámetros `comp_titulo`, `comp_texto` y `comp_enlace`. iPhone no deja que una app web reciba lo compartido; ahí sirve el botón del menú. Para agregar a la hoja hacen falta conexión y una cuenta con permiso de edición.

## Avisos en el teléfono

Ajustes › **«Avisos en el teléfono»** (`app-36-avisos-telefono.js`). La app nunca pide el permiso sola: lo pide al encender el interruptor, y debajo explica en qué estado quedó.

| Aviso | Cuándo llega |
|---|---|
| Plan con alguien | Un día antes («Mañana: «Dune» con Ana») y el mismo día |
| Estreno de tu catálogo | El día del estreno, si aún no la ves |
| Pendiente que llega a cines | El día que llega (pestaña `proximos` de la hoja) |
| Racha de trivia | El día siguiente al último que jugaste, si llevas 2 días o más |
| Series que sigues | El día que sale un capítulo; una temporada nueva, también un día antes |

Cómo funciona, sin servidor:

1. Con el interruptor encendido, la app guarda en el teléfono una agenda de los próximos 45 días (caché `catalogo-avisos`). La pone al día cuando cambian tus marcas y cuando sales de la app.
2. El navegador despierta al service worker más o menos una vez al día (Periodic Background Sync) y este muestra **un solo aviso** con lo de hoy, lo más urgente primero. Nunca repite un aviso y de 22:00 a 8:00 llega sin sonido.
3. Tocar el aviso abre la ficha, la trivia o Inicio. Si la app estaba cerrada, la pantalla de entrada dice qué aviso espera.

Límites: solo funciona en Chrome o Edge con la app instalada (en Android o en la computadora), y la hora la decide el navegador. En iPhone, Safari y Firefox el interruptor explica que no se puede; los avisos siguen en la bandeja de Inicio. Para avisos a una hora exacta, y en iPhone, hace falta un servidor de avisos: `sw.js` ya sabe mostrar un *push* con este formato: `{ "titulo", "cuerpo", "accion": "ficha" | "trivia" | "inicio", "ver": "<título>", "etiqueta" }`.

Para probarlo en Chrome: DevTools › Application › Service workers › «Periodic sync» con la etiqueta `avisos-del-dia`.

## Series: próximos capítulos y avisos

La ventana **Series** (📺, `app-09a-ficha-series.js`) usa las pestañas `series` y `episodios` que mantiene `Datos.gs`:

- Cada capítulo tiene su fecha (`estreno`, en `2026-12-15` o `15/12/2026`). Los que aún no salen se ven con su fecha («Sale el viernes», «Próximamente») y no se pueden marcar: no cuentan en tu avance ni como pendientes en Tu Hoy, el Oráculo o «Continuar».
- **«Sigues viendo»**: arriba, las series que sigues y siguen vivas (a medias, con algo nuevo o por salir, o en emisión), con su novedad: «Llegó la temporada 3», «2 capítulos nuevos», «T3 E5 llega el viernes».
- Sigues una serie si marcaste algún capítulo o la tienes vista. En su ficha, **«Avísame de capítulos nuevos»** lo enciende o lo apaga a mano (`avisarSerie` en tus marcas).
- Avisos: la bandeja de Inicio muestra lo que salió en los últimos 7 días y lo que llega pronto; el teléfono avisa el día que sale (ver «Avisos en el teléfono»).
- Al abrir la ventana, la app vuelve a leer las dos pestañas si pasaron más de 2 minutos. Con la app abierta, también cada 6 horas (no con el ahorro de datos): ahí lee `series` y solo vuelve a pedir los capítulos si algo cambió.

## Actores: lo que te falta y tus favoritos

- **Ficha del actor** (`app-01b-sagas-actores.js`): foto y biografía de `actores_info` (sin las marcas de notas de Wikipedia), y **«En tu catálogo»** con lo que ya tienes.
- **«Te falta de su filmografía»** (`app-37-actores.js`): lee la pestaña `actores` una vez por sesión, al abrir el primer actor (con el ahorro de datos, solo si tocas el botón). Un título cuenta como tuyo si coincide su número de TMDB o su título (o el original) con el año ±1. **«＋ Agregar»** abre la hoja de agregar con el título y su enlace de TMDB, así la fila nueva ya lleva si es película o serie y su año; al agregarla, el botón queda «✓ Agregada».
- **«Tus actores favoritos»**, en Películas › Actores: los 5 con mejor promedio de tus estrellas, con al menos 2 títulos calificados. Usa un promedio bayesiano: con pocas calificadas, el puntaje se acerca a tu promedio general, así nadie gana por una sola de 5★.

## Juntos: ver películas con alguien

Configuración › **Con alguien › «Juntos»** (también en Herramientas, en la ficha y en el Oráculo). Quien recibe el enlace no necesita cuenta ni la app: abre `juntos.html#…` en su navegador.

| | Qué hace | Enlace |
|---|---|---|
| **Elegir juntos (Match)** | Una baraja de hasta 12 películas (tus pendientes, cualquiera que no hayas visto o las que propuso el Oráculo). Cada quien desliza en su teléfono: derecha sí, izquierda no (o flechas, o botones). Nadie ve los votos de los demás, solo cuántas lleva. Si todas dicen que sí a la misma: **«¡Match!»**, en las dos pantallas, sin recargar. Dentro de la app, «Hacer plan» la deja como plan con esa persona. | `#m=` |
| **«¿Vienes?»** | Película, día, hora, lugar y mensaje. Cada quien contesta «Sí voy», «Tal vez» o «No puedo», con una nota. Quien va puede pedir un aviso 3 horas antes o agregarlo a su calendario (.ics). También queda como plan en tu app. | `#i=` |
| **Lista compartida** | Una lista que todas las personas llenan y marcan como vista; puede empezar con tus pendientes. | `#l=` |
| **Carta a un amigo** | Una carta con la película que se abre el día que elijas. Antes solo se ve el sobre cerrado con la cuenta atrás: el texto ni siquiera sale del servidor. Quien la recibe puede pedir un aviso para ese día (a las 10:00). | `#c=` |

Además, en el **Buzón** las cartas para ti mismo pueden avisarte de verdad el día que se abren («Avísame ese día con una notificación»): al servidor solo va el título y la fecha; el texto se queda en tu teléfono.

**Archivos.** `app-41-juntos.js` y `estilos-juntos.css` (la ventana dentro de la app, en el paquete); `juntos.html`, `juntos.js`, `juntos.css` y `sw-juntos.js` (la página de la otra persona y su service worker de avisos; dentro de la app se abre en una capa y usa el tema y los avisos de la app). La app guarda la llave de cada enlace en `localStorage` (`juntos_salas`); «Lo que tienes abierto» muestra cómo va cada uno.

**Servidor** (`servidor/`, Worker `catalogo-peliculas` con `wrangler.jsonc`):

- `index.js` atiende `/api/…` (con CORS solo para la app) y entrega todo lo demás como archivos estáticos; `.assetsignore` deja fuera el servidor, las pruebas y la documentación.
- `central.js` es un Durable Object con SQLite (plan gratuito): tablas `salas`, `personas`, `elementos` y `envios` (avisos programados). Una alarma borra lo vencido y manda los avisos; reintenta hasta 4 veces si el servicio de avisos falla y olvida las suscripciones que ya no existen.
- `push.js` cifra los avisos (RFC 8291) y los firma (VAPID, RFC 8292) con WebCrypto, sin librerías. `util.js` limpia y limita todo lo que llega.

| Ruta | Qué hace |
|---|---|
| `GET /api/salud` · `GET /api/push/clave` | Estado · llave pública para suscribirse a avisos |
| `POST /api/salas` | Crea un enlace (`match`, `invitacion`, `lista`, `carta` o `aviso`); responde su `id` y la llave de quien lo creó |
| `GET`, `PATCH`, `DELETE /api/salas/:id` | Verlo · renombrar la lista · borrarlo (solo quien lo creó) |
| `POST /api/salas/:id/personas` · `PATCH`, `DELETE /api/salas/:id/yo` | Entrar · votar, contestar, nombre, nota o avisos · salir |
| `POST /api/salas/:id/elementos` · `PATCH`, `DELETE …/elementos/:eid` | Agregar a la lista · marcar vista · quitar |
| `POST /api/subs/cambiar` | El navegador renovó su suscripción de avisos |

Seguridad: los enlaces tienen 16 caracteres al azar y cada persona una llave propia de 32 (cabecera `X-Persona`); el servidor solo guarda su huella SHA-256. Límites por IP (crear 40 por hora; escribir 400 y leer 2000 cada 10 minutos), cuerpos de hasta 48 KB y cupo de personas por enlace (match 8, invitación 40, lista 12, carta 6). Los pósters solo se aceptan de `image.tmdb.org` y las suscripciones solo de los servicios de avisos de Google, Mozilla, Microsoft y Apple.

**Cuándo se borra todo** (solo, sin que nadie haga nada): un match 30 días después del último voto; una invitación 7 días después de la función; una lista un año después del último cambio; una carta un año después de abrirse; un aviso del Buzón 2 días después de llegar. Quien creó el enlace lo puede borrar antes (× en «Lo que tienes abierto») y cualquiera puede salirse.

Para probarlo en tu computadora: `npx wrangler dev` sirve la app y el servidor en `http://localhost:8787`; la app usa el servidor de su mismo origen cuando está en `localhost`, `127.0.0.1` o `*.workers.dev`.

## Pruebas automáticas

En cada PR, el flujo **«Pruebas automáticas»** (`.github/workflows/pruebas.yml`) arma el paquete y corre tres pruebas:

- `node pruebas/revisar.mjs` (sin navegador, unos segundos): la sintaxis de todo el código; que existan los archivos que piden `index.html`, `sw.js` y `manifest.json`; que no se repitan los id; que el paquete tenga la misma huella en `index.html` y `sw.js`; los nombres de «compartir hacia la app»; que el paquete incluya todos los archivos; y la prueba simulada de `Datos.gs` (`pruebas/datos-gs.mjs`).
- `node pruebas/servidor.mjs` (sin navegador ni Cloudflare, unos segundos): corre el servidor de «Juntos» en Node (`pruebas/servidor-local.mjs`, con `node:sqlite`) y un reloj falso. Revisa los cuatro tipos de enlace, que nadie vea los votos ni la carta antes de tiempo, los permisos, los límites, los vencimientos, los avisos programados y sus reintentos; descifra cada aviso con `node:crypto` y comprueba su firma VAPID.
- `node pruebas/humo.mjs` (Chromium, un par de minutos): sirve la app como GitHub Pages y la abre con datos de ejemplo (`pruebas/datos-demo.json`). Revisa la entrada, Inicio, el catálogo, una ficha, que el menú quepa en la pantalla, compartir hacia la app, la agenda de avisos, el service worker, la apertura sin conexión, la llegada desde un aviso, las series con fechas, los actores (favoritos, lo que te falta y «＋ Agregar»), que lo que marcas al agregar un título no se pierda en la sesión siguiente, «Ver película», el mapa del mundo (países en cualquier idioma, «Mapa de viaje» y el Pasaporte), el Oráculo con el tema claro (torneo de 8, «Quiero reír», el maratón de una saga y su calendario), clasificar como juego, Tu Hoy a distintas horas (con el reloj del navegador fijo en un viernes y un sábado), «Juntos» con dos teléfonos (el match con su «¡Match!» en las dos pantallas, «¿Vienes?», la lista compartida y las cartas cerradas y abiertas, con el servidor corriendo en la misma prueba) y la vista de computadora, sin errores en la página.

Si algo falla, el PR muestra una ✗ y deja capturas en «Artifacts». Para correrlas en tu computadora:

```bash
npm install --no-save --no-package-lock esbuild@0.24.2 playwright@1.63.0
npx playwright install chromium
node pruebas/revisar.mjs && node pruebas/servidor.mjs && node pruebas/humo.mjs
```

`servidor.mjs` y `humo.mjs` necesitan Node 22.13 o más nuevo (por `node:sqlite`).

## Funciones principales de `Código.gs`

- `completarTodo`: completa datos de filas nuevas desde TMDB.
- `completarPortadas`: trae portadas faltantes.
- `comprobarLinks`: revisa que los enlaces respondan y escribe el estado en `estado_link`.
- `completarTrailersYouTube` y `corregirTrailers`: buscan tráilers en español e inglés y validan que puedan incrustarse.
- `doGet`: versión antigua servida por Apps Script. Ya no se usa, porque la página está en GitHub Pages.
- `prepararPestanasSeries` y `cargarSeries`: crean las pestañas de series y agregan las de `SERIES_CATALOGO`. Los capítulos y lo demás de las series ya lo hace `Datos.gs`.

## Funciones de `Datos.gs`

- `ponerDatosAlDia`: todo en una vuelta (es la que corre cada hora). Primero la hoja principal, luego las series, las filmografías y al final los capítulos. Se detiene a los 4.5 minutos y la siguiente vuelta sigue donde se quedó.
- `completarDatosTmdb`, `revisarSeries` y `completarFilmografias`: cada parte por separado.
- `crearDisparadoresDatos` y `quitarDisparadoresDatos`: encienden o apagan la vuelta de cada hora.
- `probarDatos`: revisa la llave y muestra lo que escribiría, sin escribir nada.
- Se prueba sin Google con `node pruebas/datos-gs.mjs` (simula la hoja, TMDB y Apps Script, junto con `Código.gs`).

## Limitaciones conocidas

- Google Sheets y Apps Script no están pensados para miles de registros ni muchos usuarios simultáneos.
- El permiso de Sheets es más amplio de lo necesario.
- Las cuotas de la API de YouTube y de Apps Script pueden agotarse con uso intensivo.
- Los avisos en el teléfono dependen del navegador (Chrome o Edge con la app instalada) y no llegan a una hora exacta. Los de «Juntos» sí llegan a su hora (los manda el servidor); en iPhone solo con la app o la página agregada a la pantalla de inicio (iOS 16.4 o más nuevo).
- «Juntos» no es en vivo: la página pregunta cada pocos segundos mientras está abierta (match 4 s, lista 8 s, invitación 12 s). El plan gratuito de Cloudflare alcanza de sobra para un uso personal.
- Compartir hacia la app solo funciona en Android; iPhone no lo permite a las apps web.
- Las series se revisan una vez al día: un capítulo que TMDB agrega hoy aparece en la app a más tardar mañana.
- «Te falta de su filmografía» muestra los 15 títulos más conocidos de cada actor según TMDB, para los primeros 300 actores de tu catálogo.

## Aviso de privacidad

Ver [PRIVACIDAD.md](PRIVACIDAD.md).

## Créditos

Este producto utiliza la API de TMDB, pero no está respaldado ni certificado por TMDB.
