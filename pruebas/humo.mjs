// Prueba de humo en un navegador de verdad (Chromium): sirve la app como GitHub Pages, la abre con datos de
// ejemplo (pruebas/datos-demo.json) y revisa que arranque sin errores, también sin conexión.
// Uso: node pruebas/humo.mjs
// Necesita Playwright: npm install --no-save --no-package-lock playwright@1.63.0 && npx playwright install chromium
// Si algo falla, deja capturas en pruebas/resultados/.
import { chromium } from "playwright";
import http from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { join, extname, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { crearServidor } from "./servidor-local.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const RESULTADOS = join(RAIZ, "pruebas", "resultados");
const DEMO = JSON.parse(readFileSync(join(RAIZ, "pruebas", "datos-demo.json"), "utf8"));
const HUELLA = (readFileSync(join(RAIZ, "index.html"), "utf8").match(/paquete\.js\?v=([0-9a-f]+)/) || [])[1];

// Una serie de ejemplo con fechas relativas a hoy (en la zona horaria del navegador de prueba): la temporada 2
// estrenó ayer, su capítulo 2 sale en 6 días y el 3 aún no tiene fecha
const HOY = new Date().toLocaleDateString("en-CA", { timeZone: "America/Cancun" });
const dia = n => { const [y, m, d] = HOY.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const SERIES_DEMO = {
  series: [["titulo", "genero_principal", "año", "temporadas", "estado_serie", "proximo_episodio", "proximo_episodio_info", "ultimo_episodio", "ultimo_episodio_info"],
    ["Prueba", "Drama", "2024", "2", "En emisión", dia(6), "T2 E2 · Dos", dia(-1), "T2 E1 · Uno"]],
  episodios: [["serie", "tmdb_serie_id", "temporada", "episodio", "titulo", "estreno"],
    ["Prueba", "1", "1", "1", "Inicio", "2024-01-05"], ["Prueba", "1", "1", "2", "Medio", "12/01/2024"],
    ["Prueba", "1", "2", "1", "Uno", dia(-1)], ["Prueba", "1", "2", "2", "Dos", dia(6)], ["Prueba", "1", "2", "3", "", ""]],
  hecha: Date.now()
};

// Seis películas más, solo para las pruebas que las piden (abrir({ extra: MAS_PELICULAS })): con ellas hay ocho
// por ver para el torneo, una saga de tres para el maratón y comedias para el ánimo
const pelicula = (titulo, año, duracion, pais, genero, director, reparto, temas, saga, orden, estreno, sinopsis, tmdb, clasificacion) =>
  [titulo, "Película", año, duracion, pais, genero, director, reparto, temas, saga, orden, estreno, sinopsis, "", "", "", "", "{}", "", "", "", tmdb, clasificacion];
const MAS_PELICULAS = [
  pelicula("Volver al futuro", "1985", "1h 56min", "EE. UU.", "Ciencia ficción, Comedia", "Robert Zemeckis", "Michael J. Fox, Christopher Lloyd",
    "Viajes en el tiempo; Amistad", "Volver al futuro", "1", "1985-07-03", "Marty viaja a 1955 en un DeLorean.", "8.3", "A"),
  pelicula("Volver al futuro II", "1989", "1h 48min", "EE. UU.", "Ciencia ficción, Comedia", "Robert Zemeckis", "Michael J. Fox, Christopher Lloyd",
    "Viajes en el tiempo; Futuro", "Volver al futuro", "2", "1989-11-22", "Marty y Doc viajan a 2015.", "7.8", "A"),
  pelicula("Volver al futuro III", "1990", "1h 58min", "EE. UU.", "Ciencia ficción, Western", "Robert Zemeckis", "Michael J. Fox, Christopher Lloyd",
    "Viajes en el tiempo; Viejo Oeste", "Volver al futuro", "3", "1990-05-25", "Marty rescata a Doc en el Viejo Oeste.", "7.5", "A"),
  pelicula("Perfect Days", "2023", "2h 4min", "Japón, Alemania", "Drama", "Wim Wenders", "Kōji Yakusho",
    "Rutina; Tokio", "", "", "2023-12-21", "Hirayama limpia baños públicos en Tokio.", "7.7", "A"),
  pelicula("Past Lives", "2023", "1h 46min", "EE. UU., Corea del Sur", "Drama, Romance", "Celine Song", "Greta Lee, Teo Yoo",
    "Destino; Amor", "", "", "2023-06-02", "Dos amigos de la infancia se reencuentran.", "7.8", "B"),
  pelicula("Anatomía de una caída", "2023", "2h 31min", "Francia", "Drama, Suspenso", "Justine Triet", "Sandra Hüller, Swann Arlaud",
    "Juicio; Matrimonio", "", "", "2023-08-23", "Una escritora es juzgada por la muerte de su esposo.", "7.7", "B15")
];

// ---------- Servidor local: el repositorio bajo /catalogo-peliculas/, como en GitHub Pages ----------
// y /api/… para «Juntos» (Fase 5): el servidor de servidor/*.js corre aquí mismo, en memoria. La app lo busca
// en su mismo origen cuando está en 127.0.0.1.
const BASE = "/catalogo-peliculas/";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".md": "text/plain; charset=utf-8" };
const JUNTOS = crearServidor();
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://local").pathname);
  if (ruta.startsWith("/api/")) {
    JUNTOS.atenderNode(req, res, ORIGEN).catch(e => { res.writeHead(500); res.end(String(e && e.message)); });
    return;
  }
  if (!ruta.startsWith(BASE)) { res.writeHead(404); res.end(); return; }
  let archivo = join(RAIZ, ruta.slice(BASE.length) || "index.html");
  if (existsSync(archivo) && statSync(archivo).isDirectory()) archivo = join(archivo, "index.html");
  if (!archivo.startsWith(RAIZ + sep) || !existsSync(archivo)) { res.writeHead(404); res.end("No existe"); return; }
  res.writeHead(200, { "Content-Type": TIPOS[extname(archivo)] || "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(readFileSync(archivo));
});
await new Promise(listo => servidor.listen(0, "127.0.0.1", listo));
const ORIGEN = "http://127.0.0.1:" + servidor.address().port;
const APP = ORIGEN + BASE;

// ---------- Utilidades ----------
let fallos = 0, capturas = 0;
async function ok(cond, mensaje, pagina) {
  console.log((cond ? "✓ " : "✗ ") + mensaje);
  if (cond) return;
  fallos++;
  if (pagina) {
    mkdirSync(RESULTADOS, { recursive: true });
    await pagina.screenshot({ path: join(RESULTADOS, String(++capturas).padStart(2, "0") + ".png") }).catch(() => {});
  }
}

const navegador = await chromium.launch();

// Un teléfono nuevo: la copia del catálogo ya guardada (como tras entrar una vez) y nada de internet.
// extra: filas que se suman a las de ejemplo · reloj: la fecha y hora del teléfono (el tiempo corre desde ahí)
async function abrir({ ruta = "", ancho = 390, alto = 844, oscuro = true, series = null, extra = [], reloj = null } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: ancho < 700, hasTouch: ancho < 700,
    colorScheme: oscuro ? "dark" : "light", locale: "es-MX", timezoneId: "America/Cancun" });
  if (reloj) await ctx.clock.install({ time: new Date(reloj) });
  await ctx.route(url => !url.href.startsWith(ORIGEN), r => r.abort());    // Google, TMDB, fuentes: sin red
  await ctx.addInitScript(({ filas, series }) => {
    if (window !== window.top) return;                       // solo la app, no la película de la sala
    if (localStorage.getItem("__prueba")) return;
    localStorage.setItem("__prueba", "1");
    localStorage.setItem("catalogo_hoja_cache", JSON.stringify({ fecha: new Date().toISOString(), filas }));
    if (series) localStorage.setItem("series_cache", JSON.stringify(series));
    localStorage.setItem("nombre_usuario", "Sam");          // sin la pregunta de bienvenida
  }, { filas: DEMO.filas.concat(extra), series });
  const pagina = await ctx.newPage();
  const errores = [];
  pagina.on("pageerror", e => errores.push(e.message));
  await pagina.goto(APP + ruta, { waitUntil: "load" });
  await pagina.waitForTimeout(600);
  return { ctx, pagina, errores };
}

// Entra con los datos de ejemplo, sin Google ni Drive
async function entrar(pagina) {
  await pagina.evaluate(async marcasDemo => {
    window.cargarMarcas = async () => { marcas = envolverMarcas(marcasDemo); };
    syncTodo = async () => {};
    await cargarDesdeCopia();
  }, DEMO.marcas);
  await pagina.waitForTimeout(800);
}

// La otra persona de «Juntos»: abre el enlace en su teléfono, sin la app ni datos, con el tema claro.
// ctx: el mismo teléfono de antes (guarda su nombre y sus llaves)
async function abrirEnlace(url, ctx) {
  if (!ctx) {
    ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      colorScheme: "light", locale: "es-MX", timezoneId: "America/Cancun" });
    await ctx.route(u => !u.href.startsWith(ORIGEN), r => r.abort());
  }
  const pagina = await ctx.newPage();
  const errores = [];
  pagina.on("pageerror", e => errores.push(e.message));
  await pagina.goto(url, { waitUntil: "load" });
  await pagina.waitForSelector("#juntos .jt-cabeza, #juntos .jt-error", { timeout: 8000 });
  return { ctx, pagina, errores };
}
// Espera a que algo pase en la página (o en un marco); da true o false en vez de detener la prueba
const llega = (donde, fn, arg, ms = 6000) => donde.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

try {
  // ===== 1. Arranque, catálogo, ficha, menú y módulos de la Fase 7 =====
  {
    const { ctx, pagina, errores } = await abrir();
    await ok(await pagina.evaluate(() => window.__paquete) === HUELLA, "Carga el paquete de index.html (" + HUELLA + ")", pagina);
    await ok(await pagina.evaluate(() => getComputedStyle(document.getElementById("login")).display !== "none"), "Muestra la pantalla de entrada", pagina);

    await entrar(pagina);
    const total = DEMO.filas.length - 1;
    await ok(await pagina.evaluate(n => document.body.classList.contains("con-sesion") && Nucleo.datos.peliculas().length === n, total), "Entra y carga los " + total + " títulos de ejemplo", pagina);
    await ok(await pagina.evaluate(() => { const s = document.getElementById("tuHoy"); return !!s && !s.hidden && s.textContent.trim().length > 0; }), "Inicio muestra «Tu hoy»", pagina);
    await pagina.evaluate(() => cambiarPestana("catalogo"));
    await pagina.waitForTimeout(500);
    await ok(await pagina.evaluate(() => document.getElementById("lista").children.length > 0), "El catálogo muestra la lista", pagina);

    await pagina.evaluate(() => abrirDetalle(Nucleo.datos.peliculas().find(p => p.titulo === "Coco")));
    await pagina.waitForTimeout(900);
    await ok(await pagina.evaluate(() => !!document.querySelector("#detalle .fc") && detalleActual && detalleActual.titulo === "Coco"), "Abre la ficha de «Coco»", pagina);
    await pagina.evaluate(() => cerrarDetalle());
    await pagina.waitForTimeout(400);

    // El menú no se sale de la pantalla, ni con un texto largo en la línea de estado
    await pagina.evaluate(() => setEstado("Hay novedades en la app: abre Yo → Novedades. Y un texto largo más para probar."));
    await pagina.click("#toggleMas");
    await pagina.waitForTimeout(900);
    const menu = await pagina.evaluate(() => { const m = document.getElementById("panelAvanzados"); return { abierto: m.classList.contains("abierto"), ancho: m.scrollWidth, visible: m.clientWidth }; });
    await ok(menu.abierto && menu.ancho <= menu.visible + 1, "El menú abre y cabe en la pantalla (" + menu.ancho + " de " + menu.visible + " px)", pagina);
    await ok(await pagina.evaluate(() => !!document.getElementById("avisosTelOn")), "Ajustes tiene el interruptor «Avisos en el teléfono»", pagina);
    await pagina.evaluate(() => cerrarPaneles());

    // Agregar desde cualquier app (app-35) y la agenda de avisos (app-36)
    const recibir = await pagina.evaluate(() => {
      const d = Recibir.interpretar({ titulo: "Coco (2017) - IMDb", enlace: "https://www.imdb.com/title/tt2380307/" });
      const c = Recibir.coincidencias(d)[0];
      return d.titulo + "|" + d.anio + "|" + (c ? c.p.titulo + ":" + Math.round(c.puntos) : "");
    });
    await ok(recibir === "Coco|2017|Coco:100", "Lo compartido desde otra app se reconoce: " + recibir, pagina);
    const agenda = await pagina.evaluate(() => {
      const [y, m, d] = hoyLocalISO().split("-").map(Number);
      const x = new Date(y, m - 1, d + 2);
      const fecha = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
      cambiarEstado("Interestelar", { conAlguien: true, conQuien: "Sam", conFecha: fecha });
      return AvisosTelefono.agenda().items.map(a => a.titulo);
    });
    await ok(agenda.includes("Mañana: «Interestelar» con Sam") && agenda.includes("Hoy: «Interestelar» con Sam"), "La agenda de avisos incluye el plan con alguien", pagina);

    // Service worker: deja guardada la app para abrir sin conexión
    const guardado = await pagina.evaluate(async huella => {
      await navigator.serviceWorker.ready;
      for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100));
      const claves = await caches.keys();
      const cache = claves.find(k => k.startsWith("catalogo-") && k !== "catalogo-avisos");
      return !!cache && !!(await (await caches.open(cache)).match("./paquete.js?v=" + huella)) && !!(await caches.match("./index.html"));
    }, HUELLA);
    await ok(guardado, "El service worker guarda la app y su paquete", pagina);
    await ok(!errores.length, "Sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);

    // ===== 2. Sin conexión: la app abre desde la copia guardada =====
    await ctx.setOffline(true);
    await pagina.reload({ waitUntil: "load" });
    await pagina.waitForTimeout(1500);
    await ok(await pagina.evaluate(() => window.__paquete) === HUELLA, "Sin conexión, la app abre con su paquete", pagina);
    await ok(await pagina.evaluate(() => document.body.classList.contains("con-sesion") && Nucleo.datos.peliculas().length > 0), "Sin conexión, muestra el catálogo guardado", pagina);
    await ok(!errores.length, "Sin errores sin conexión" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 3. Llega algo compartido o un aviso antes de entrar =====
  {
    const { ctx, pagina, errores } = await abrir({ ruta: "?comp_titulo=" + encodeURIComponent("Roma (2018) - IMDb") });
    const nota = await pagina.evaluate(() => (document.querySelector(".login-compartido") || {}).textContent || "");
    await ok(/Roma/.test(nota) && !/comp_/.test(await pagina.evaluate(() => location.search)), "Compartir hacia la app: la entrada lo dice y limpia la dirección", pagina);
    await entrar(pagina);
    await pagina.waitForTimeout(1000);
    await ok(await pagina.evaluate(() => { const h = document.getElementById("recibirHoja"); return !!h && !h.hidden; }), "Al entrar, se abre la hoja para agregarla", pagina);
    await ok(!errores.length, "Sin errores al recibir" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }
  {
    const { ctx, pagina, errores } = await abrir({ ruta: "?aviso=ficha&ver=" + encodeURIComponent("Dune: Parte dos"), oscuro: false });
    const nota = await pagina.evaluate(() => (document.querySelector(".login-aviso-tel") || {}).textContent || "");
    await ok(/Dune: Parte dos/.test(nota) && !!(await pagina.evaluate(() => document.getElementById("avisoInstitucional"))), "Tocar un aviso con la app cerrada: la entrada lo dice", pagina);
    await entrar(pagina);
    await pagina.waitForTimeout(1200);
    await ok(await pagina.evaluate(() => detalleActual && detalleActual.titulo === "Dune: Parte dos"), "Al entrar, abre la ficha del aviso", pagina);
    await ok(!errores.length, "Sin errores al abrir un aviso" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 4. Series con fechas (Fase 4): avance, avisos y abrir desde un aviso =====
  {
    const { ctx, pagina, errores } = await abrir({ series: SERIES_DEMO });
    await entrar(pagina);
    const r = await pagina.evaluate(() => {
      cambiarEstado("Prueba", { capitulos: { "1x1": true, "1x2": true } });
      seriesApi.asegurar();
      const s = seriesApi.lista().find(x => x.titulo === "Prueba");
      const pr = seriesApi.progreso(s);
      const bandeja = seriesApi.avisos().map(a => a.html);
      cambiarEstado("Prueba", { capitulos: { "1x1": true, "1x2": true, "2x1": true } });
      const agenda = AvisosTelefono.agenda().items.filter(a => a.accion === "serie").map(a => a.dia + " " + a.titulo);
      return { pr: pr.total + "/" + pr.vistos + "/" + (pr.siguiente ? pr.siguiente.temporada + "x" + pr.siguiente.episodio : "-"), bandeja, agenda };
    });
    await ok(r.pr === "3/2/2x1", "Series: solo cuentan los capítulos que ya salieron (" + r.pr + ")", pagina);
    await ok(r.bandeja.some(h => /Llegó la temporada 2/.test(h)), "Series: la bandeja avisa la temporada nueva", pagina);
    await ok(r.agenda.includes(dia(6) + " Hoy sale un capítulo de «Prueba»"), "Series: la agenda del teléfono avisa el próximo capítulo", pagina);
    await pagina.evaluate(() => seriesApi.abrir("Prueba"));
    await pagina.waitForTimeout(400);
    const d = await pagina.evaluate(() => ({ abierta: document.getElementById("seriesModal").classList.contains("abierto"),
      titulo: (document.querySelector("#seriesLista .serie-titulo") || {}).textContent, futuros: document.querySelectorAll("#seriesLista .cap.futuro:disabled").length }));
    await ok(d.abierta && d.titulo === "Prueba" && d.futuros === 2, "Series: el detalle abre y los capítulos por salir no se pueden marcar", pagina);
    await ok(!errores.length, "Sin errores en Series" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }
  {
    const { ctx, pagina, errores } = await abrir({ ruta: "?aviso=serie&ver=Prueba", series: SERIES_DEMO });
    const nota = await pagina.evaluate(() => (document.querySelector(".login-aviso-tel") || {}).textContent || "");
    await ok(/novedades de «Prueba»/.test(nota), "Aviso de una serie con la app cerrada: la entrada lo dice", pagina);
    await entrar(pagina);
    await pagina.waitForTimeout(1200);
    await ok(await pagina.evaluate(() => document.getElementById("seriesModal").classList.contains("abierto")
      && (document.querySelector("#seriesLista .serie-titulo") || {}).textContent === "Prueba"), "Al entrar, abre la serie del aviso", pagina);
    await ok(!errores.length, "Sin errores al abrir el aviso de una serie" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 5. Actores (Fase 4): tus favoritos, lo que te falta y «＋ Agregar»; marcas de lo recién agregado =====
  {
    const { ctx, pagina, errores } = await abrir({ oscuro: false });
    // La pestaña «actores» que llena Datos.gs: Dune y Dune: Parte dos ya están en el catálogo de ejemplo
    const filmografia = [
      { i: 438631, m: "p", t: "Dune", a: 2021, o: "Dune" }, { i: 693134, m: "p", t: "Dune: Parte dos", a: 2024, o: "Dune: Part Two" },
      { i: 787699, m: "p", t: "Wonka", a: 2023, o: "Wonka" }, { i: 331482, m: "p", t: "Mujercitas", a: 2019, o: "Little Women" },
      { i: 125935, m: "s", t: "Homeland", a: 2011, o: "Homeland" }];
    let lecturas = 0;
    await ctx.route(/sheets\.googleapis\.com\/.*\/values\/actores/, r => { lecturas++; r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ values: [["tmdb_persona", "nombre", "conteo", "filmografia", "actualizado"], ["1190668", "Timothée Chalamet", "2", JSON.stringify(filmografia), "2026-12-01"]] }) }); });
    await entrar(pagina);
    await pagina.evaluate(() => { accessToken = "prueba"; cambiarEstado("Dune: Parte dos", { vista: true, pendiente: false, estrellas: 5 }); });
    await pagina.waitForTimeout(900);   // con sesión, la app arma las claves estables de las marcas
    const fav = await pagina.evaluate(() => ActoresTmdb.favoritos(5).map(a => a.nombre + ":" + a.n));
    await ok(fav.includes("Timothée Chalamet:2") && fav.includes("Zendaya:2") && fav.length === 2, "Actores: «Tus actores favoritos» solo con 2 o más calificadas (" + fav.join(", ") + ")", pagina);
    await pagina.evaluate(() => { cambiarPestana("catalogo"); elegirZona("actores"); });
    await pagina.waitForTimeout(400);
    await ok(await pagina.evaluate(() => document.querySelectorAll("#actores .af-fav").length === 2 && !document.getElementById("actores").classList.contains("plegado")),
      "Actores: el ranking se ve en Películas › Actores", pagina);
    await pagina.evaluate(() => abrirActor("Timothée Chalamet"));
    await pagina.waitForTimeout(700);
    const zona = await pagina.evaluate(() => { const z = document.getElementById("actorFilmografia"); z.__prueba = 1; return z.innerText.replace(/\s+/g, " "); });
    await ok(/De sus 5 títulos más conocidos, tienes 2\./.test(zona) && (await pagina.evaluate(() => document.querySelectorAll("#actorFilmografia .af-item").length)) === 3,
      "Actores: «Te falta de su filmografía» con lo que no tienes", pagina);
    await pagina.evaluate(() => document.querySelector('[data-af-agregar="p:787699"]').click());
    await pagina.waitForTimeout(500);
    const hoja = await pagina.evaluate(() => { const h = document.getElementById("recibirHoja"); return h && !h.hidden && h.querySelector("#recibirTitulo").textContent + "|" + h.querySelector("#recibirEntrada").value; });
    await ok(hoja === "De la filmografía de Timothée Chalamet|Wonka", "Actores: «＋ Agregar» abre la hoja con el título (" + hoja + ")", pagina);
    await ok(await pagina.evaluate(() => document.getElementById("actorFilmografia").__prueba === 1) && lecturas === 1, "Actores: la ficha no se vuelve a dibujar y la pestaña se lee una vez", pagina);
    await pagina.evaluate(() => Recibir.cerrar());

    // Una marca puesta a un título recién agregado sigue ahí en la sesión siguiente, ya con su tmdb_id
    const m = await pagina.evaluate(() => {
      const nueva = t => { const o = {}; encabezados.forEach(n => { o[n] = ""; }); o.titulo = t; Nucleo.datos.peliculas().push(o); return o; };
      const a = nueva("Nueva A");
      cambiarEstado("Nueva A", { pendiente: true });       // antes de armar sus claves: queda guardada con el título
      const b = nueva("Nueva B");
      construirMapaTitulos();                                // como hace app-35 al agregar: queda «slug:nueva-b»
      cambiarEstado("Nueva B", { pendiente: true });
      const guardado = JSON.parse(JSON.stringify(Nucleo.datos.marcas()));
      a.tmdb_id = "9001"; b.tmdb_id = "9002";                // Código.gs ya los encontró
      mapaTitulos = {}; mapaSlugs = {};
      marcas = envolverMarcas(guardado);                     // la sesión siguiente arranca con la copia guardada
      construirMapaTitulos();
      const copia = JSON.parse(JSON.stringify(Nucleo.datos.marcas()));
      return { a: !!estadoDe(a).pendiente, b: !!estadoDe(b).pendiente, copia: !!(copia["tmdb:9001"] || {}).pendiente && !!(copia["tmdb:9002"] || {}).pendiente,
        estrellas: estadoDe(Nucleo.datos.peliculas().find(p => p.titulo === "Roma")).estrellas };
    });
    await ok(m.a && m.b && m.copia && m.estrellas === 5, "Marcas: lo recién agregado sigue pendiente en la sesión siguiente " + JSON.stringify(m), pagina);
    await ok(!errores.length, "Sin errores en Actores" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 6. «Ver película»: un solo botón que abre la sala con la película; «×» la deja sonando en una barra =====
  {
    const { ctx, pagina, errores } = await abrir({ oscuro: false });
    // La página de la película (en la hoja, la columna «link»): aquí, una de prueba
    await ctx.route("https://peliculas.invalid/**", r => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>Coco</title><p>Reproductor</p>" }));
    await entrar(pagina);
    await pagina.evaluate(() => {
      Nucleo.datos.peliculas().find(p => p.titulo === "Coco").link = "https://peliculas.invalid/coco";
      abrirDetalle(Nucleo.datos.peliculas().find(p => p.titulo === "Coco"));
    });
    await pagina.waitForTimeout(900);
    const ficha = await pagina.evaluate(() => {
      const fc = document.querySelector("#detalle .fc"), b = document.getElementById("btnVerPelicula");
      return { boton: b ? b.textContent.trim() : "", empezar: /Empezar (función|episodio)/.test(fc.textContent),
        cine: !!fc.querySelector('[data-fc="cine"]') || /Modo cine/.test(fc.textContent) };
    });
    await ok(ficha.boton === "Ver película" && !ficha.empezar && !ficha.cine, "Ficha: un solo «Ver película», sin «Empezar función» ni «Modo cine» " + JSON.stringify(ficha), pagina);
    const nombres = await pagina.evaluate(() => {
      const coco = Nucleo.datos.peliculas().find(p => p.titulo === "Coco"), roma = Nucleo.datos.peliculas().find(p => p.titulo === "Roma");
      return ModoFuncion.etiqueta(coco) + "|" + ModoFuncion.etiqueta(roma) + "|" + ModoFuncion.etiqueta(coco, true);
    });
    await ok(nombres === "Ver película|Empezar|Seguir", "Tu Hoy y el Oráculo usan el mismo nombre: " + nombres, pagina);
    await pagina.click("#btnVerPelicula");
    await pagina.waitForTimeout(900);
    const sala = await pagina.evaluate(() => {
      const f = document.getElementById("funcion"), i = f && f.querySelector("#fnPantalla iframe");
      if (i) i.__prueba = 1;
      return { visible: !!f && !f.hidden && !document.getElementById("detalle").classList.contains("abierto"), src: i ? i.src : "",
        enFuncion: !!(ModoFuncion.actual() && ModoFuncion.actual().titulo === "Coco"), terminar: !!f.querySelector('[data-fn="termine"]'),
        completa: document.fullscreenElement ? document.fullscreenElement.id : "" };
    });
    await ok(sala.visible && sala.src === "https://peliculas.invalid/coco" && sala.enFuncion && sala.terminar && sala.completa === "fnPantalla",
      "«Ver película» abre la película directo en pantalla completa, con la función " + JSON.stringify(sala), pagina);
    await pagina.evaluate(() => document.exitFullscreen());
    await pagina.waitForTimeout(300);
    await pagina.click('#funcion [data-fn="minimizar"]');
    await pagina.waitForTimeout(500);
    const barra = await pagina.evaluate(() => {
      const f = document.getElementById("funcion"), i = f.querySelector("#fnPantalla iframe"), b = document.getElementById("fnBarraMini");
      return { sigue: !!i && i.__prueba === 1, barra: !!b && !b.hidden && b.getBoundingClientRect().height > 0, clase: document.body.classList.contains("funcion-minimizada") };
    });
    await ok(barra.sigue && barra.barra && barra.clase, "«×» vuelve a la app y la película sigue en la barra " + JSON.stringify(barra), pagina);
    await pagina.click('#fnBarraMini [data-fn="agrandar"]');
    await pagina.waitForTimeout(500);
    await ok(await pagina.evaluate(() => { const i = document.querySelector("#fnPantalla iframe"); return !!i && i.__prueba === 1 && !document.body.classList.contains("funcion-minimizada"); }),
      "Al tocar la barra regresa a la sala sin recargar la película", pagina);

    // «Ajustar pantalla»: el recuadro deja fuera las barras del sitio y se recuerda para ese sitio
    const leerSala = () => pagina.evaluate(() => {
      const i = document.querySelector("#fnPantalla iframe"), aviso = document.querySelector("#funcion .fn-aviso");
      return { recorte: i ? i.style.clipPath : "", forma: document.getElementById("fnPantalla").classList.contains("con-forma"),
        ayuda: aviso ? aviso.textContent : "", guardado: JSON.parse(localStorage.getItem("sala_marcos") || "{}"), marcas: Nucleo.datos.marcas().__salaMarcos || null };
    });
    let ajuste = await leerSala();
    await ok(!ajuste.recorte && !/Ajustar pantalla/.test(ajuste.ayuda) && /pantalla completa/.test(ajuste.ayuda), "La sala ya no pide recortar: explica cómo volver a la pantalla completa " + JSON.stringify(ajuste.ayuda), pagina);
    await pagina.click('#funcion [data-fn="ajustar"]');
    await pagina.waitForTimeout(400);
    const editor = await pagina.evaluate(() => ({ capa: !!document.querySelector("#fnPantalla .fn-ajuste"), listo: !!document.querySelector('#funcion [data-fn="ajListo"]'),
      foco: document.activeElement && document.activeElement.dataset.borde }));
    await ok(editor.capa && editor.listo && editor.foco === "t", "«Ajustar pantalla» abre el recuadro, con el borde de arriba enfocado " + JSON.stringify(editor), pagina);
    for (let i = 0; i < 3; i++) await pagina.keyboard.press("Shift+ArrowDown");
    await pagina.focus('#fnPantalla [data-borde="l"]');
    for (let i = 0; i < 2; i++) await pagina.keyboard.press("Shift+ArrowRight");
    await pagina.keyboard.press("Enter");
    await pagina.waitForTimeout(500);
    ajuste = await leerSala();
    const marco = ajuste.guardado["peliculas.invalid|cel"];
    await ok(!!marco && marco.r[0] > 0 && marco.r[1] > 0 && /^inset\(/.test(ajuste.recorte) && ajuste.forma 
      && JSON.stringify(ajuste.marcas) === JSON.stringify(ajuste.guardado), "Con flechas y Enter se guarda el ajuste de ese sitio y la pantalla queda recortada " + JSON.stringify(marco), pagina);
    await pagina.click('#funcion [data-fn="ajustar"]');
    await pagina.waitForTimeout(300);
    await pagina.keyboard.press("Escape");
    await pagina.waitForTimeout(300);
    await ok(await pagina.evaluate(() => !document.querySelector(".fn-ajuste") && !document.getElementById("funcion").classList.contains("minimizada")),
      "Escape cancela el ajuste sin cerrar la sala", pagina);
    // Otra película del mismo sitio entra ya ajustada
    await pagina.click('#funcion [data-fn="cancelar"]');
    await pagina.waitForTimeout(400);
    await pagina.evaluate(() => { const r = Nucleo.datos.peliculas().find(p => p.titulo === "Roma"); r.link = "https://peliculas.invalid/roma"; ModoFuncion.ver(r); });
    await pagina.waitForTimeout(800);
    ajuste = await leerSala();
    await ok(/^inset\(/.test(ajuste.recorte) && ajuste.forma, "Otra película del mismo sitio se ve ya ajustada " + JSON.stringify(ajuste.recorte), pagina);
    await ok(!errores.length, "Sin errores en la sala" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 6b. Mapa del mundo: los países, en cualquier idioma, y «Mapa de viaje» con su mapa =====
  {
    const { ctx, pagina, errores } = await abrir({ oscuro: false });
    await entrar(pagina);
    const nombres = await pagina.evaluate(() => ["United States of America", "EE. UU.", "US", "Northern Ireland", "Soviet Union", "Belgium", "Canada", "Hong Kong"]
      .map(t => normPais(t) + ":" + codigoPais(t)).join("|"));
    await ok(nombres === "Estados Unidos:US|Estados Unidos:US|Estados Unidos:US|Reino Unido:GB|Unión Soviética:RU|Bélgica:BE|Canadá:CA|Hong Kong:HK",
      "Los países se reconocen en español, en inglés (TMDB) o con su código: " + nombres, pagina);
    const sinRepetir = await pagina.evaluate(() => JSON.stringify(paisesDe({ pais: "England, United Kingdom / Francia" })));
    await ok(sinRepetir === '["Reino Unido","Francia"]', "Un país que llega con dos nombres cuenta una vez: " + sinRepetir, pagina);
    await pagina.evaluate(() => abrirMapaViaje());
    await pagina.waitForTimeout(1200);
    const mapa = await pagina.evaluate(() => {
      const v = document.getElementById("mapaViaje");
      // Cada país con estado tiene su trazo y su punto (oculto si el país se ve): cada código cuenta una vez
      const de = clase => [...new Set([...v.querySelectorAll("." + clase + "[data-c]")].map(x => x.dataset.c))].sort().join(",");
      return { paises: v.querySelectorAll("path[data-c]").length, visto: de("mm-visto"), catalogo: de("mm-catalogo"), chips: v.querySelectorAll(".pais-chip").length };
    });
    await ok(mapa.paises > 200 && mapa.visto === "MX,US" && mapa.catalogo === "ES" && mapa.chips === 3,
      "«Mapa de viaje» pinta lo visto (México, Estados Unidos) y lo que falta por ver (España) " + JSON.stringify(mapa), pagina);
    await pagina.click('#mapaViaje [data-mm-region="europa"]');
    await pagina.waitForTimeout(700);
    const caja = await pagina.getAttribute("#mapaViaje svg", "viewBox");
    await ok(!caja.startsWith("0 0 "), "«Europa» acerca el mapa (viewBox " + caja + ")", pagina);
    await pagina.evaluate(() => document.querySelector('#mapaViaje path[data-c="ES"]').dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await pagina.waitForTimeout(400);
    await ok(/^España \(1\)/.test(await pagina.textContent("#paisDetalle h4")) && await pagina.evaluate(() => document.querySelectorAll("#mapaViaje .mm-sel > *").length === 1),
      "Al tocar España en el mapa se marca y salen sus películas", pagina);
    await pagina.evaluate(() => { document.getElementById("mapaViaje").remove(); FichaCine.abrirPasaporte(); });
    await pagina.waitForTimeout(1200);
    const pasaporte = await pagina.evaluate(() => [...new Set([...document.querySelectorAll("#fcPasaporte .mm-visto[data-c]")].map(x => x.dataset.c))].sort().join(","));
    await ok(pasaporte === "MX,US", "El Pasaporte pinta los países de sus sellos: " + pasaporte, pagina);
    await ok(!errores.length, "Sin errores en el mapa" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 6c. El Oráculo y sus juegos: torneo de 8, maratón por sagas, ánimo por el tono y clasificar; con el tema claro =====
  {
    const { ctx, pagina, errores } = await abrir({ oscuro: false, extra: MAS_PELICULAS });
    await entrar(pagina);
    // Neón coherente: con el tema claro, la hoja del Oráculo y la tarjeta de Tu Hoy son claras, con texto oscuro
    await pagina.evaluate(() => Oraculo.abrir());
    await pagina.waitForTimeout(500);
    const tema = await pagina.evaluate(() => {
      const luz = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return +((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255).toFixed(2); };
      const hoja = getComputedStyle(document.querySelector(".or-hoja")), tarjeta = document.querySelector("#decision .dc-tarjeta");
      return { fondo: luz(hoja.backgroundColor), texto: luz(hoja.color), tuHoy: tarjeta ? luz(getComputedStyle(tarjeta).color) : 1 };
    });
    await ok(tema.fondo > 0.9 && tema.texto < 0.2 && tema.tuHoy < 0.2, "Con el tema claro, el Oráculo y Tu Hoy son claros con texto oscuro " + JSON.stringify(tema), pagina);
    // Torneo de 8: cuartos, semifinales y final; la ganadora dice a quién le ganó
    await pagina.click("[data-or=tiempo][data-valor=libre]"); await pagina.waitForTimeout(250);
    await pagina.click("[data-or=compania][data-valor=solo]"); await pagina.waitForTimeout(250);
    await pagina.click('[data-or=animo][data-valor=""]'); await pagina.waitForTimeout(700);
    await ok(await pagina.textContent("[data-or=torneo]") === "Torneo de 8", "Con ocho por ver, el Oráculo ofrece «Torneo de 8»", pagina);
    await pagina.click("[data-or=torneo]"); await pagina.waitForTimeout(600);
    const cuartos = await pagina.evaluate(() => document.querySelector("#orTitulo").textContent + " · " + document.querySelector(".or-cuadro").getAttribute("aria-label"));
    await ok(cuartos === "Cuartos de final · Cuadro del torneo: partido 1 de 7", "El torneo empieza en cuartos: " + cuartos, pagina);
    for (let i = 0; i < 7; i++) { await pagina.click(".or-lado[data-lado=a]"); await pagina.waitForTimeout(650); }
    const camino = await pagina.evaluate(() => (document.querySelector(".or-camino") || {}).textContent || "");
    await ok(/^Le ganó a «.+», «.+» y «.+»\.$/.test(camino), "Tras siete partidos, la ganadora dice a quién le ganó: " + camino, pagina);
    // Ánimo por el tono: «Quiero reír» trae lo divertido y lo explica
    await pagina.evaluate(() => Oraculo.cerrar());
    await pagina.waitForTimeout(400);
    await pagina.evaluate(() => Oraculo.abrir());
    await pagina.waitForTimeout(500);
    await pagina.click("[data-or=tiempo][data-valor=libre]"); await pagina.waitForTimeout(250);
    await pagina.click("[data-or=compania][data-valor=solo]"); await pagina.waitForTimeout(250);
    await pagina.click("[data-or=animo][data-valor=reir]"); await pagina.waitForTimeout(700);
    const risa = await pagina.evaluate(() => [...document.querySelectorAll(".or-tarjeta")].map(li => li.querySelector(".or-nombre").textContent + ": " +
      [...li.querySelectorAll(".or-razones li")].map(x => x.textContent).join(" / ")));
    await ok(risa.length === 3 && risa.every(t => /[Dd]ivertida[^/]*: va con tu ánimo/.test(t)), "«Quiero reír»: tres divertidas, con su tono como razón " + JSON.stringify(risa), pagina);
    await pagina.evaluate(() => Oraculo.cerrar());
    await pagina.waitForTimeout(400);
    await pagina.evaluate(() => { desdeAleatorio = false; abrirDetalle(Nucleo.datos.peliculas().find(x => x.titulo === "Intensamente 2")); });
    await pagina.waitForTimeout(900);
    const lineas = await pagina.evaluate(() => [...document.querySelectorAll("#modal .fc-decidir > span")].map(x => x.textContent.trim()));
    await ok(lineas.includes("Divertida y tierna, para relajarte"), "La ficha dice el tono: «Divertida y tierna, para relajarte» " + JSON.stringify(lineas), pagina);
    await pagina.evaluate(() => cerrarDetalle());
    await pagina.waitForTimeout(400);
    // Maratón: la saga va en orden, con pausas; la tercera sola trae las anteriores; el calendario lleva una por película
    const plan = await pagina.evaluate(() => {
      const seis = new Date(); seis.setHours(18, 0, 0, 0);
      const p = Maraton.planear({ saga: "Volver al futuro", inicio: seis });
      return { titulos: p.items.map(x => x.titulo).join(" | "), pausas: p.items.map(x => x.pausa ? x.pausa.tipo : "fin").join(" | "), minutos: p.minutos,
        eventos: (Maraton.ics(p).match(/BEGIN:VEVENT/g) || []).length, tercera: Maraton.planear({ titulos: ["Volver al futuro III"] }).items.map(x => x.titulo).join(" | ") };
    });
    await ok(plan.titulos === "Volver al futuro | Volver al futuro II | Volver al futuro III" && plan.pausas === "cena | descanso | fin" && plan.minutos === 402 && plan.eventos === 3,
      "Maratón de una saga a las 6 p. m.: en orden, cena tras la primera, descanso tras la segunda y 6 h 42 min " + JSON.stringify(plan), pagina);
    await ok(plan.tercera === plan.titulos, "Si eliges la tercera, entran antes la primera y la segunda", pagina);
    await pagina.evaluate(() => document.getElementById("maraton").click());
    await pagina.waitForTimeout(700);
    await pagina.click('[data-or=maratonSaga][data-valor="Volver al futuro"]');
    await pagina.waitForTimeout(500);
    const pantalla = await pagina.evaluate(() => document.querySelector("#orTitulo").textContent + " · " +
      [...document.querySelectorAll(".or-plan-peli .or-plan-nombre")].map(x => x.textContent).join(" | ") + (document.getElementById("maraMin") ? " · ventana vieja" : ""));
    await ok(pantalla === "Maratón de «Volver al futuro» · Volver al futuro | Volver al futuro II | Volver al futuro III", "«Maratón» abre el plan y la saga va en orden: " + pantalla, pagina);
    const [descarga] = await Promise.all([pagina.waitForEvent("download"), pagina.click("[data-or=maratonCalendario]")]);
    const ics = readFileSync(await descarga.path(), "utf8");
    await ok(/^maraton-\d{4}-\d{2}-\d{2}\.ics$/.test(descarga.suggestedFilename()) && (ics.match(/BEGIN:VEVENT/g) || []).length === 3 && ics.includes("SUMMARY:Maratón 1/3: Volver al futuro"),
      "«Agregar al calendario» descarga un .ics con las tres películas", pagina);
    await pagina.evaluate(() => Oraculo.cerrar());
    await pagina.waitForTimeout(400);
    // Clasificar como juego: → pendiente, «Con alguien», Z deshace, ← descarta, racha y Esc
    await pagina.evaluate(() => document.getElementById("clasificar").click());
    await pagina.waitForTimeout(600);
    const juego = () => pagina.evaluate(() => {
      const r = document.getElementById("clasRacha"), t = document.querySelector("#clasCard h2");
      return { titulo: t ? t.textContent : "", contador: document.getElementById("clasContador").textContent, racha: r.hidden ? 0 : Number(r.querySelector("b").textContent) };
    });
    const marca = t => pagina.evaluate(t => Object.assign({}, Nucleo.datos.marcas()[t]), t);
    let j = await juego();
    const primera = j.titulo;
    await ok(j.contador === "0 de 9" && !j.racha, "Clasificar empieza en «0 de 9» y sin racha", pagina);
    await pagina.keyboard.press("ArrowRight"); await pagina.waitForTimeout(450);
    const segunda = (await juego()).titulo;
    await pagina.click("#clasArriba"); await pagina.waitForTimeout(450);
    j = await juego();
    const conAlguien = await marca(segunda);
    await ok((await marca(primera)).pendiente && conAlguien.pendiente && conAlguien.conAlguien && j.contador === "2 de 9" && j.racha === 2,
      "→ la pone en pendientes, «Con alguien» la aparta para verla acompañado y la racha llega a 2", pagina);
    await pagina.keyboard.press("z"); await pagina.waitForTimeout(350);
    j = await juego();
    await ok(j.titulo === segunda && !(await marca(segunda)).pendiente && j.contador === "1 de 9", "Z deshace la última: vuelve la tarjeta y su marca", pagina);
    await pagina.keyboard.press("ArrowLeft"); await pagina.waitForTimeout(450);
    await ok((await marca(segunda)).descartada, "← la descarta", pagina);
    await pagina.keyboard.press("Escape"); await pagina.waitForTimeout(400);
    await ok(await pagina.evaluate(() => !document.getElementById("clasificador").classList.contains("abierto")), "Esc cierra el clasificador", pagina);
    await ok(!errores.length, "Sin errores en el Oráculo y sus juegos" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 6d. Tu Hoy según la hora (un viernes y el sábado): planear la noche, la función y «¿Qué te pareció?» =====
  {
    const tuHoy = pagina => pagina.evaluate(() => {
      // Los espacios de no separación (entre «4» y «estrellas», en las horas) cuentan como espacios
      const q = s => ((document.querySelector("#decision " + s) || {}).textContent || "").replace(/\s+/g, " ").trim();
      return { modo: TuHoy.modo(), etiqueta: q(".dc-etiqueta"), titulo: q(".dc-titulo"), pregunta: q(".dc-pregunta"),
        botones: [...document.querySelectorAll("#decision .dc-acciones button")].map(b => b.dataset.dc).join(" "),
        estela: (document.querySelector("#tuHoy .th-estela-texto") || {}).textContent || "" };
    });
    // Viernes 10:00: «Planea tu noche»; «Apartar» la guarda para esta noche
    let { ctx, pagina, errores } = await abrir({ reloj: "2026-12-11T10:00:00-05:00", extra: MAS_PELICULAS });
    await entrar(pagina);
    let h = await tuHoy(pagina);
    await ok(h.modo === "dia" && h.etiqueta === "Planea tu noche" && h.botones === "apartar otra oraculo" && h.estela.includes("noche perfecta para «" + h.titulo + "»"),
      "De día, Tu Hoy propone planear la noche y Estela lo resume " + JSON.stringify(h), pagina);
    await pagina.click("#decision [data-dc=apartar]"); await pagina.waitForTimeout(500);
    h = await tuHoy(pagina);
    const apartada = await pagina.evaluate(() => JSON.parse(localStorage.getItem("tuhoy_plan_noche") || "null"));
    await ok(h.modo === "apartada" && h.etiqueta === "Apartada para esta noche" && apartada && apartada.fecha === "2026-12-11" && h.botones === "calendario cambiar empezar",
      "«Apartar» la guarda para esta noche, con calendario, «Cambiar» y «Ver ahora»", pagina);
    await ok(!errores.length, "Sin errores en Tu Hoy de día" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
    // Viernes 20:00: «Tu función de hoy», lista para empezar
    ({ ctx, pagina, errores } = await abrir({ reloj: "2026-12-11T20:00:00-05:00", extra: MAS_PELICULAS }));
    await entrar(pagina);
    h = await tuHoy(pagina);
    await ok(h.modo === "noche" && h.etiqueta === "Tu función de hoy" && h.botones.startsWith("empezar "), "De noche, «Tu función de hoy» empieza con «Empezar» " + JSON.stringify(h), pagina);
    await ctx.close();
    // Sábado 9:00, después de ver «Perfect Days» el viernes: «¿Qué te pareció?» con estrellas
    ({ ctx, pagina, errores } = await abrir({ reloj: "2026-12-12T09:00:00-05:00", extra: MAS_PELICULAS }));
    await entrar(pagina);
    await pagina.evaluate(() => {
      Nucleo.datos.marcas()["Perfect Days"] = { vista: true, vistaDesde: "2026-12-11", historial: [{ f: "2026-12-11", a: "vista" }] };
      TuHoy.pintar();
    });
    await pagina.waitForTimeout(300);
    h = await tuHoy(pagina);
    await ok(h.modo === "resena" && h.etiqueta === "Anoche viste" && h.titulo === "Perfect Days" && h.pregunta === "¿Qué te pareció?" && h.botones === "resena despues",
      "A la mañana pregunta qué te pareció lo de anoche " + JSON.stringify(h), pagina);
    await pagina.click('#decision [data-dc=estrella][data-n="4"]'); await pagina.waitForTimeout(700);
    h = await tuHoy(pagina);
    const calificada = await pagina.evaluate(() => Object.assign({}, Nucleo.datos.marcas()["Perfect Days"]));
    await ok(calificada.estrellas === 4 && h.pregunta === "Le diste 4 estrellas: muy buena." && h.botones === "resena listo", "Una estrella la califica y la tarjeta lo confirma " + JSON.stringify({ estrellas: calificada.estrellas, pregunta: h.pregunta, botones: h.botones }), pagina);
    await ok(!errores.length, "Sin errores en Tu Hoy" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }

  // ===== 6e. Juntos (Fase 5): match en dos teléfonos, «¿Vienes?», lista compartida y cartas, con el servidor de verdad =====
  {
    const { ctx, pagina, errores } = await abrir();
    await entrar(pagina);
    const otras = [];                                          // las páginas de Ale, para revisar sus errores al final
    const enlace = async () => { await pagina.waitForSelector("#juntos .jn-listo"); return pagina.inputValue("#juntos .jn-url"); };
    const alInicio = async () => { await pagina.click('#juntos [data-jn="volver"]'); await pagina.waitForSelector("#juntos .jn-grid"); };
    const marcoSala = async () => {
      const f = await (await pagina.waitForSelector(".jn-capa-marco")).contentFrame();
      await f.waitForSelector("#juntos .jt-cabeza");
      return f;
    };
    const sinAvisos = async () => { if (await pagina.$("#jnAvisar")) await pagina.uncheck("#jnAvisar"); };
    const estadoSala = (id, re) => llega(pagina, ([i, r]) => {
      const e = document.querySelector('#juntos li[data-id="' + i + '"] .jn-estado');
      return !!e && new RegExp(r).test(e.textContent);
    }, [id, re]);
    // Espera a que se registre el voto: la siguiente carta o «Ya votaste todas»
    const votado = (donde, n, total) => llega(donde, ([v, t]) => {
      const e = document.querySelector(".jt-progreso");
      return v >= t ? !!document.querySelector(".jt-listo") : !!e && e.textContent === (v + 1) + " de " + t;
    }, [n, total]);

    // Configuración → «Con alguien» → «Juntos»
    await pagina.click("#toggleMas");
    await pagina.click("#juntosBtn");
    await pagina.waitForSelector("#juntos .jn-grid");
    await ok(await pagina.$$eval("#juntos .jn-tarjeta", bs => bs.map(b => b.dataset.jn).join(" ")) === "match invitacion lista carta" &&
      (await pagina.textContent("#juntos .jn-salas")).includes("Aún no tienes nada abierto"),
      "Configuración → «Juntos» muestra las cuatro opciones y nada abierto", pagina);

    // --- Match: Sam arma la baraja y vota «sí» a todas desde la app ---
    await pagina.click('#juntos [data-jn="match"]');
    await pagina.check('#juntos input[name="jnOrigen"][value="todas"]');
    await sinAvisos();
    await pagina.click('#juntos [data-jn="crearMatch"]');
    const urlMatch = await enlace();
    const idMatch = (urlMatch.match(/#m=([A-Za-z0-9_-]{16})$/) || [])[1];
    await ok(!!idMatch && urlMatch.startsWith(APP + "juntos.html#m="), "Crea el match y da su enlace (" + urlMatch.slice(ORIGEN.length) + ")", pagina);
    await pagina.click('#juntos .jn-listo [data-jn="abrir"]');
    let f = await marcoSala();
    const total = Number((await f.textContent(".jt-progreso")).split(" de ")[1]);
    let todoBien = total >= 4;
    for (let k = 0; k < total && todoBien; k++) { await f.click('[data-voto="1"]'); todoBien = await votado(f, k + 1, total); }
    await ok(todoBien && await f.evaluate(() => document.querySelector(".jt-listo h1").textContent === "Ya votaste todas" &&
      document.querySelector(".jt-otros").textContent.startsWith("Aún nadie abre el enlace") &&
      document.documentElement.dataset.tema === (window.parent.document.body.classList.contains("oscuro") ? "oscuro" : "claro")),
      "Dentro de la app, Sam vota las " + total + " películas y espera a la otra persona, con el tema de la app", pagina);

    // Ale abre el enlace en su teléfono, sin cuenta ni app
    const ale = await abrirEnlace(urlMatch);
    otras.push(ale);
    await ok(await ale.pagina.textContent("#juntos h1") === "Sam quiere ver una película contigo" &&
      await ale.pagina.evaluate(() => document.documentElement.dataset.tema) === "claro",
      "Ale abre el enlace sin cuenta: «Sam quiere ver una película contigo», con el tema de su teléfono", ale.pagina);
    await ale.pagina.fill("#jtNombre", "Ale");
    await ale.pagina.click('[data-accion="empezar"]');
    await ale.pagina.waitForSelector(".jt-carta:not(.atras)");
    const primera = await ale.pagina.textContent(".jt-carta:not(.atras) h2");
    await ale.pagina.click('[data-voto="1"]');
    const hayMatch = await llega(ale.pagina, () => !!document.querySelector(".jt-match-capa"));
    const capaAle = hayMatch ? await ale.pagina.textContent(".jt-match-capa") : "";
    await ok(capaAle.includes("¡Match!") && capaAle.includes("Sam y tú quieren ver «" + primera + "»"),
      "Ale dice que sí a «" + primera + "» y le sale «¡Match!» al instante", ale.pagina);
    if (hayMatch) await ale.pagina.click(".jt-match-capa [data-cerrar]");
    // La segunda la desliza a la izquierda; la tercera, con la flecha del teclado; el resto, con el botón «No»
    let sello = "";
    if (await votado(ale.pagina, 1, total)) {
      await ale.pagina.$eval(".jt-carta:not(.atras)", e => e.scrollIntoView({ block: "center" }));
      const c = await (await ale.pagina.$(".jt-carta:not(.atras)")).boundingBox();
      const x = c.x + c.width / 2, y = c.y + c.height / 2;
      await ale.pagina.mouse.move(x, y);
      await ale.pagina.mouse.down();
      await ale.pagina.mouse.move(x - 90, y, { steps: 5 });
      sello = await ale.pagina.$eval(".jt-carta:not(.atras)", e => e.dataset.hacia);
      await ale.pagina.mouse.move(x - 200, y, { steps: 5 });
      await ale.pagina.mouse.up();
    }
    todoBien = await votado(ale.pagina, 2, total);
    if (todoBien) { await ale.pagina.focus(".jt-carta:not(.atras)"); await ale.pagina.keyboard.press("ArrowLeft"); todoBien = await votado(ale.pagina, 3, total); }
    for (let k = 3; k < total && todoBien; k++) { await ale.pagina.click('[data-voto="-1"]'); todoBien = await votado(ale.pagina, k + 1, total); }
    const finAle = await ale.pagina.evaluate(() => ({
      titulo: (document.querySelector(".jt-listo h1") || {}).textContent, otros: document.querySelector(".jt-otros").textContent,
      matches: [...document.querySelectorAll(".jt-matches li b")].map(b => b.textContent).join(), plan: !!document.querySelector('[data-accion="plan"]')
    }));
    await ok(todoBien && sello === "no" && finAle.titulo === "Ya votaste todas" && finAle.matches === primera && finAle.otros === "Sam votó " + total + " de " + total && !finAle.plan,
      "Ale desliza (sello «NO»), usa la flecha y el botón; ve el match y el avance de Sam " + JSON.stringify(finAle), ale.pagina);

    // A Sam le llega el «¡Match!» solo (la página pregunta cada 4 s) y lo guarda como plan con Ale
    const llegoASam = await llega(f, () => !!document.querySelector(".jt-match-capa"), undefined, 9000);
    const capaSam = llegoASam ? await f.textContent(".jt-match-capa") : "";
    if (llegoASam) { await f.click(".jt-match-capa [data-cerrar]"); await f.click('.jt-matches [data-accion="plan"]'); await pagina.waitForTimeout(300); }
    const planMatch = await pagina.evaluate(t => Object.assign({}, Nucleo.datos.marcas()[t]), primera);
    await ok(capaSam.includes("Ale y tú quieren ver «" + primera + "»") && planMatch.conAlguien === true && planMatch.conQuien === "Ale",
      "A Sam le llega el «¡Match!» sin recargar, y «Hacer plan» lo guarda como plan con Ale", pagina);
    await pagina.click('.jn-capa [data-jn-capa="cerrar"]');
    await alInicio();
    await ok(await estadoSala(idMatch, "^¡1 match! «"), "«Lo que tienes abierto» dice «¡1 match!»", pagina);

    // --- «¿Vienes?»: Sam invita a ver «Interestelar» mañana; Ale contesta que sí ---
    await pagina.click('#juntos [data-jn="invitacion"]');
    await pagina.selectOption("#jnPeli", "Interestelar");
    await pagina.fill("#jnDia", dia(1));
    await pagina.fill("#jnHora", "20:30");
    await pagina.fill("#jnLugar", "En mi casa");
    await pagina.fill("#jnMensaje", "Hay palomitas");
    await sinAvisos();
    await pagina.click('#juntos [data-jn="crearInvitacion"]');
    const urlInv = await enlace();
    const idInv = urlInv.split("#i=")[1];
    const planInv = await pagina.evaluate(() => Object.assign({}, Nucleo.datos.marcas()["Interestelar"]));
    await ok(/^[A-Za-z0-9_-]{16}$/.test(idInv || "") && planInv.conAlguien === true && planInv.conFecha === dia(1),
      "La invitación da su enlace y también queda como plan en la app, con su día", pagina);
    const inv = await abrirEnlace(urlInv, ale.ctx);
    otras.push(inv);
    const tarjetaInv = await inv.pagina.evaluate(() => ({
      kicker: document.querySelector(".jt-kicker").textContent, h1: document.querySelector("h1").textContent,
      cuando: document.querySelector(".jt-cuando").textContent, lugar: document.querySelector(".jt-lugar").textContent,
      mensaje: document.querySelector(".jt-mensaje").textContent, nombre: document.getElementById("jtNombre").value
    }));
    await ok(tarjetaInv.kicker === "Sam te invita a ver" && tarjetaInv.h1 === "Interestelar" && tarjetaInv.cuando.includes(":30") &&
      tarjetaInv.lugar === "En mi casa" && tarjetaInv.mensaje === "Hay palomitas" && tarjetaInv.nombre === "Ale",
      "Ale ve la invitación (película, día, hora, lugar y mensaje) y su nombre ya está puesto " + JSON.stringify(tarjetaInv), inv.pagina);
    await inv.pagina.fill("#jtNota", "Llevo las palomitas");
    await inv.pagina.click('[data-respuesta="si"]');
    const contesto = await llega(inv.pagina, () => document.getElementById("jtPregunta").textContent === "Tu respuesta: Sí voy");
    const quienes = await inv.pagina.textContent(".jt-quienes");
    await ok(contesto && quienes.includes("1 va") && quienes.includes("Ale (tú) va") && quienes.includes("«Llevo las palomitas»") &&
      !!(await inv.pagina.$('[data-accion="calendarioInvitacion"]')),
      "Ale contesta «Sí voy» con una nota: sale en la lista y puede agregarlo a su calendario", inv.pagina);
    await alInicio();
    await ok(await estadoSala(idInv, "· 1 va$"), "Sam ve en «Juntos» que Ale va", pagina);

    // --- Lista compartida: empieza con los pendientes de Sam; Ale agrega una; Sam agrega otra y marca una vista ---
    await pagina.click('#juntos [data-jn="lista"]');
    await pagina.fill("#jnTitulo", "Vacaciones");
    const pendientes = await pagina.evaluate(() => pendientesNoVistas().length);
    await pagina.click('#juntos [data-jn="crearLista"]');
    const urlLista = await enlace();
    const lis = await abrirEnlace(urlLista, ale.ctx);
    otras.push(lis);
    await lis.pagina.fill("#jtNueva", "Amélie");
    await lis.pagina.press("#jtNueva", "Enter");
    const agrego = await llega(lis.pagina, n => document.querySelectorAll(".jt-elementos li").length === n, pendientes + 1);
    const ultima = await lis.pagina.evaluate(() => { const li = [...document.querySelectorAll(".jt-elementos li")].pop(); return li ? li.innerText : ""; });
    await ok(pendientes >= 2 && agrego && ultima.includes("Amélie") && ultima.includes("la agregó Ale (tú)"),
      "Ale abre «Vacaciones» (con los " + pendientes + " pendientes de Sam) y agrega «Amélie»", lis.pagina);
    await pagina.click('#juntos .jn-listo [data-jn="abrir"]');
    f = await marcoSala();
    await f.fill("#jtNueva", "Coco");
    await f.press("#jtNueva", "Enter");
    await llega(f, n => document.querySelectorAll(".jt-elementos li").length === n, pendientes + 2);
    const fichaCoco = await f.evaluate(() => {
      const li = [...document.querySelectorAll(".jt-elementos li")].find(x => x.querySelector("b").textContent === "Coco");
      const a = li && li.querySelector("a.jt-enlace");
      return a ? a.getAttribute("href") : "";
    });
    await f.check('.jt-elementos li:has(b:text-is("Amélie")) input[data-accion="vista"]');
    const vistaSam = await llega(f, () => document.querySelector('[data-filtro="vistas"]').textContent === "Vistas (1)");
    await lis.pagina.evaluate(() => JuntosPagina.refrescar());
    const vistaAle = await llega(lis.pagina, () => document.querySelector('[data-filtro="vistas"]').textContent === "Vistas (1)" &&
      [...document.querySelectorAll(".jt-elementos li b")].some(b => b.textContent === "Coco"));
    await ok(/^https:\/\/ado200\.github\.io\/catalogo-peliculas\/p\/[a-z0-9-]+\.html$/.test(fichaCoco) && vistaSam && vistaAle,
      "Sam agrega «Coco» desde la app (con su ficha) y marca «Amélie» como vista; a Ale le aparece todo", lis.pagina);
    await pagina.click('.jn-capa [data-jn-capa="cerrar"]');

    // --- Carta a un amigo: la de «En un mes» llega cerrada; la de «Hoy mismo» se abre con su animación ---
    await alInicio();
    await pagina.click('#juntos [data-jn="carta"]');
    await pagina.selectOption("#jnPeli", "Coco");
    await pagina.fill("#jnPara", "Ale");
    await pagina.fill("#jnTexto", "Vela con tu abuela. Lleva pañuelos.");
    await pagina.click('#juntos [data-jn="crearCarta"]');      // «En un mes» viene elegido
    const urlCarta = await enlace();
    const car = await abrirEnlace(urlCarta, ale.ctx);
    otras.push(car);
    const sobre = await car.pagina.evaluate(async id => ({
      cerrado: !!document.querySelector(".jt-sobre.cerrado"), h1: document.querySelector("h1").textContent,
      faltan: (document.querySelector(".jt-cuando .jt-meta") || {}).textContent, enPagina: document.body.innerHTML.includes("pañuelos"),
      enServidor: (await (await fetch("/api/salas/" + id)).text()).includes("pañuelos")
    }), urlCarta.split("#c=")[1]);
    await ok(sobre.cerrado && sobre.h1 === "Sobre «Coco»" && sobre.faltan === "Faltan 30 días" && !sobre.enPagina && !sobre.enServidor,
      "La carta «En un mes» le llega cerrada a Ale, con cuenta atrás; el texto ni siquiera sale del servidor " + JSON.stringify(sobre), car.pagina);
    await alInicio();
    await pagina.click('#juntos [data-jn="carta"]');
    await pagina.selectOption("#jnPeli", "Roma");
    await pagina.fill("#jnPara", "Ale");
    await pagina.fill("#jnTexto", "Para el domingo.\nCon cariño.");
    await pagina.selectOption("#jnAbre", "0");
    await pagina.click('#juntos [data-jn="crearCarta"]');
    const urlHoy = await enlace();
    const idHoy = urlHoy.split("#c=")[1];
    const hoy = await abrirEnlace(urlHoy, ale.ctx);
    otras.push(hoy);
    const lista = await hoy.pagina.textContent("h1") === "Ya puedes abrir tu carta";
    await hoy.pagina.click('.jt-boton[data-accion="abrirCarta"]');
    const papel = await llega(hoy.pagina, () => !!document.querySelector(".jt-papel")) ? await hoy.pagina.innerText(".jt-papel") : "";
    await ok(lista && papel.includes("Para Ale:") && papel.includes("Para el domingo.\nCon cariño.") && papel.includes("— Sam"),
      "La carta de «Hoy mismo» se abre: saludo, texto con sus renglones y firma", hoy.pagina);

    // Sam borra esa carta (con confirmación) y el enlace deja de funcionar
    await alInicio();
    pagina.once("dialog", d => d.accept());
    await pagina.click('#juntos [data-jn="borrar"][data-id="' + idHoy + '"]');
    const borrada = await llega(pagina, id => !document.querySelector('#juntos li[data-id="' + id + '"]'), idHoy);
    await hoy.pagina.reload();
    const sinEnlace = await llega(hoy.pagina, () => { const e = document.querySelector(".jt-error p"); return !!e && e.textContent.startsWith("Este enlace ya no existe"); });
    await ok(borrada && sinEnlace, "Sam borra una carta (pide confirmación) y su enlace deja de funcionar", hoy.pagina);

    // También se llega desde Herramientas, la ficha y el Oráculo
    await pagina.click("#juntos .dlg-x");
    await pagina.evaluate(() => { cerrarPaneles(); abrirExplorar(); });
    const herramienta = await pagina.evaluate(() => { const b = document.querySelector('#explorarTodo .explorar-item[data-id="juntosBtn"]'); return b ? b.innerText : ""; });
    await pagina.click('#explorarTodo .explorar-item[data-id="juntosBtn"]');
    await ok(herramienta.includes("Juntos") && herramienta.includes("sin cuenta") && await llega(pagina, () => !!document.querySelector("#juntos .jn-grid") && !document.getElementById("explorarTodo")),
      "Herramientas lista «Juntos» con su explicación y lo abre", pagina);
    await pagina.click("#juntos .dlg-x");
    await pagina.evaluate(() => abrirDetalle(Nucleo.datos.peliculas().find(p => p.titulo === "Dune: Parte dos")));
    await pagina.waitForSelector('#detalle [data-fc="invitar"]');
    await pagina.click('#detalle [data-fc="invitar"]');
    await ok(await llega(pagina, () => { const s = document.getElementById("jnPeli"); return !!s && s.value === "Dune: Parte dos"; }),
      "En la ficha, «Invitar: ¿Vienes?» abre la invitación con esa película", pagina);
    await pagina.evaluate(() => Juntos.nuevoMatch(Nucleo.datos.peliculas().slice(0, 3)));
    await ok(await pagina.evaluate(() => { const r = document.querySelector('#juntos input[value="oraculo"]'); return !!r && r.checked && r.parentElement.textContent.includes("(3)"); }),
      "Desde el Oráculo, el match empieza con las películas que propuso", pagina);

    const todos = errores.concat(...otras.map(o => o.errores));
    await ok(!todos.length, "Sin errores en «Juntos», ni en la app ni en el teléfono de Ale" + (todos.length ? ": " + todos.join(" | ") : ""), pagina);
    await ale.ctx.close();
    await ctx.close();
  }

  // ===== 7. Computadora =====
  {
    const { ctx, pagina, errores } = await abrir({ ancho: 1366, alto: 900 });
    await entrar(pagina);
    await ok(await pagina.evaluate(() => document.body.classList.contains("con-sesion")), "En computadora también arranca", pagina);
    await ok(!errores.length, "Sin errores en computadora" + (errores.length ? ": " + errores.join(" | ") : ""), pagina);
    await ctx.close();
  }
} catch (e) {
  fallos++;
  console.log("✗ La prueba se detuvo: " + (e && e.message ? e.message.split("\n")[0] : e));
} finally {
  await navegador.close();
  servidor.close();
}

console.log(fallos ? "\n" + fallos + " comprobación(es) fallaron." + (capturas ? " Capturas en pruebas/resultados/." : "") : "\nTodo en orden.");
process.exit(fallos ? 1 : 0);
