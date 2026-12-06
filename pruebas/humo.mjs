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

// ---------- Servidor local: el repositorio bajo /catalogo-peliculas/, como en GitHub Pages ----------
const BASE = "/catalogo-peliculas/";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".md": "text/plain; charset=utf-8" };
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://local").pathname);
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

// Un teléfono nuevo: la copia del catálogo ya guardada (como tras entrar una vez) y nada de internet
async function abrir({ ruta = "", ancho = 390, alto = 844, oscuro = true, series = null } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: ancho < 700, hasTouch: ancho < 700,
    colorScheme: oscuro ? "dark" : "light", locale: "es-MX", timezoneId: "America/Cancun" });
  await ctx.route(url => !url.href.startsWith(ORIGEN), r => r.abort());    // Google, TMDB, fuentes: sin red
  await ctx.addInitScript(({ filas, series }) => {
    if (window !== window.top) return;                       // solo la app, no la película de la sala
    if (localStorage.getItem("__prueba")) return;
    localStorage.setItem("__prueba", "1");
    localStorage.setItem("catalogo_hoja_cache", JSON.stringify({ fecha: new Date().toISOString(), filas }));
    if (series) localStorage.setItem("series_cache", JSON.stringify(series));
    localStorage.setItem("nombre_usuario", "Sam");          // sin la pregunta de bienvenida
  }, { filas: DEMO.filas, series });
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
        enFuncion: !!(ModoFuncion.actual() && ModoFuncion.actual().titulo === "Coco"), terminar: !!f.querySelector('[data-fn="termine"]') };
    });
    await ok(sala.visible && sala.src === "https://peliculas.invalid/coco" && sala.enFuncion && sala.terminar, "«Ver película» abre la sala con la película y la función " + JSON.stringify(sala), pagina);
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
