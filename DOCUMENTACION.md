# Catálogo de películas

Catálogo personal de películas y series. La página es estática y está alojada en GitHub Pages. Los datos del catálogo viven en una hoja de Google Sheets, y Apps Script completa la información desde TMDB y YouTube.

Página: https://ado200.github.io/catalogo-peliculas/

## Arquitectura

| Componente | Función |
|---|---|
| GitHub Pages | Aloja `index.html` y `manifest.json`. No hay servidor propio. |
| Google Sheets | Base de datos del catálogo (títulos, datos, temas, tráilers). |
| Apps Script (`Código.gs`) | Completa datos desde TMDB y YouTube. Tiene un activador que corre `completarTodo` cada 10 minutos. |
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
| Marcas personales | `marcas.json` en el Drive del usuario | Solo el usuario que inicia sesión |
| Copia local de marcas | `localStorage` del navegador | Solo ese navegador |
| Claves de TMDB y YouTube | Propiedades del script en Apps Script | Solo quien tenga acceso al proyecto de Apps Script |

## Secretos (nunca en el repositorio)

- `TMDB_TOKEN` y `YOUTUBE_KEY` se guardan en Apps Script, en Configuración del proyecto → Propiedades del script.
- El ID de cliente OAuth y el ID de la hoja sí están en `index.html`. No son secretos, pero si cambian hay que actualizarlos en ambos lugares.

## Dependencias externas

- TMDB: datos de títulos, pósters y reparto. Se requiere atribución y no se debe sugerir que TMDB respalda el proyecto.
- YouTube Data API v3: búsqueda y validación de tráilers.
- Google Identity Services y las APIs de Sheets y Drive.

## Cómo desplegar

1. Copia la hoja de cálculo y anota su ID.
2. Crea un proyecto de Apps Script, pega `Código.gs`, agrega `TMDB_TOKEN` y `YOUTUBE_KEY`, y activa el activador de `completarTodo` cada 10 minutos.
3. En Google Cloud, activa Google Sheets API, Google Drive API y YouTube Data API v3. Crea un ID de cliente OAuth tipo aplicación web y agrega el origen de la página en "Orígenes de JavaScript autorizados".
4. Cambia `HOJA_ID` y `CLIENT_ID` en `index.html`.
5. Sube `index.html`, `manifest.json` e `icon.svg` a un repositorio público y activa GitHub Pages (rama `main`, carpeta raíz).

## Fichas públicas (enlaces para compartir)

Cada título tiene una página pública en `p/<título>.html` (por ejemplo, `p/respira.html`) y hay una vitrina con todo el catálogo en `p/`. Se ven **sin iniciar sesión** y, al pegar el enlace en WhatsApp o Telegram, muestran el póster y la sinopsis. Los botones «Compartir» y «Copiar enlace» de la app usan estas páginas.

- **Qué se publica:** título, tipo, año, duración, país, género, dirección, reparto, sinopsis, póster, tráiler, ID de TMDB, fecha de estreno, saga y colores del póster. **Nunca** se copian la columna `link` (dónde ver la película) ni las marcas, notas o estrellas.
- **Buscadores:** las fichas llevan `noindex`, así que Google no las lista. Para que sí aparezcan, cambia `INDEXAR` en `herramientas/generar-publico.mjs`.
- **Cómo se generan:** el flujo `.github/workflows/publico.yml` corre cada 6 horas (y con el botón «Run workflow» en la pestaña Actions). Lee la pestaña del catálogo publicada como CSV, ejecuta `herramientas/generar-publico.mjs` y sube los cambios de `p/`.
- **Título recién agregado:** mientras no exista su ficha, `404.html` abre la app con `?id=<título>`.
- **Nombres repetidos:** el primer título se queda con el nombre y los siguientes llevan el año (`respira-2016`). La app usa la misma regla (`slugPublico` en `app-01c-inicio-secciones.js`).

### Configuración (una sola vez)

1. En Google Sheets: **Archivo → Compartir → Publicar en la web**. Elige **solo la pestaña del catálogo** (no «Documento completo») y el formato **Valores separados por comas (.csv)**. Pulsa **Publicar** y copia el enlace.
2. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Nombre: `CATALOGO_CSV_URL`. Valor: el enlace del paso 1. Se guarda como secreto para que nadie vea el CSV completo, que incluye la columna `link`.
3. En la pestaña **Actions**, abre «Publicar fichas públicas» y pulsa **Run workflow**.

Para dejar de publicar: en Sheets, **Publicar en la web → Detener publicación**, y borra la carpeta `p/`.

Para probar en local: `node herramientas/generar-publico.mjs ruta/al/catalogo.csv`.

## Funciones principales de `Código.gs`

- `completarTodo`: completa datos de filas nuevas desde TMDB.
- `completarPortadas`: trae portadas faltantes.
- `comprobarLinks`: revisa que los enlaces respondan y escribe el estado en `estado_link`.
- `completarTrailersYouTube` y `corregirTrailers`: buscan tráilers en español e inglés y validan que puedan incrustarse.
- `doGet`: versión antigua servida por Apps Script. Ya no se usa, porque la página está en GitHub Pages.

## Limitaciones conocidas

- Google Sheets y Apps Script no están pensados para miles de registros ni muchos usuarios simultáneos.
- El permiso de Sheets es más amplio de lo necesario.
- Las cuotas de la API de YouTube y de Apps Script pueden agotarse con uso intensivo.

## Aviso de privacidad

Ver [PRIVACIDAD.md](PRIVACIDAD.md).

## Créditos

Este producto utiliza la API de TMDB, pero no está respaldado ni certificado por TMDB.
