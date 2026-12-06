// Prueba de apps-script/Datos.gs sin Google: simula la hoja, TMDB y Apps Script, y revisa lo que escribe.
// Uso: node pruebas/datos-gs.mjs   (también la corre pruebas/revisar.mjs en cada PR)
// Los datos de TMDB de aquí son inventados con la misma forma que las respuestas reales.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CODIGO = readFileSync(join(RAIZ, "apps-script/Codigo.gs"), "utf8");
const DATOS = readFileSync(join(RAIZ, "apps-script/Datos.gs"), "utf8");

let fallos = 0, revisiones = 0;
function ok(cond, mensaje, detalle) {
  revisiones++;
  if (!cond) { fallos++; console.log("✗ " + mensaje + (detalle !== undefined ? "\n    " + (typeof detalle === "string" ? detalle : JSON.stringify(detalle)) : "")); }
  else if (process.argv.includes("--detalle")) console.log("✓ " + mensaje);
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- Hoja de cálculo simulada (con los límites reales de la cuadrícula) ---------- */
class Rango {
  constructor(h, f, c, nf, nc) { Object.assign(this, { h, f, c, nf, nc }); }
  getValues() {
    const s = [];
    for (let i = 0; i < this.nf; i++) { const fila = []; for (let j = 0; j < this.nc; j++) fila.push(this.h.valor(this.f + i, this.c + j)); s.push(fila); }
    return s;
  }
  setValues(v) {
    if (!Array.isArray(v) || v.length !== this.nf || v.some(f => f.length !== this.nc)) throw new Error("Las dimensiones de los datos no coinciden con el rango");
    v.forEach((fila, i) => fila.forEach((x, j) => this.h.poner(this.f + i, this.c + j, x)));
    this.h.escrituras++;
    return this;
  }
  setValue(x) { return this.setValues([[x]]); }
  setNumberFormat(fmt) {
    for (let i = 0; i < this.nf; i++) for (let j = 0; j < this.nc; j++) this.h.formatos[(this.f + i) + ":" + (this.c + j)] = fmt;
    return this;
  }
}
class Hoja {
  constructor(nombre, filas = [], { maxFilas = 1000, maxCols = 26 } = {}) {
    this.nombre = nombre; this.celdas = filas.map(f => f.slice()); this.formatos = {};
    this.maxFilas = maxFilas; this.maxCols = maxCols; this.congeladas = 0; this.escrituras = 0;
  }
  getName() { return this.nombre; }
  valor(f, c) { const v = (this.celdas[f - 1] || [])[c - 1]; return v === undefined || v === null ? "" : v; }
  // Como Sheets: un texto que parece fecha o número se convierte, salvo en celdas con formato de texto «@»
  poner(f, c, v) {
    while (this.celdas.length < f) this.celdas.push([]);
    const fila = this.celdas[f - 1];
    while (fila.length < c) fila.push("");
    if (typeof v === "string" && this.formatos[f + ":" + c] !== "@") {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v = new Date(v + "T00:00:00Z");
      else if (/^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
    }
    fila[c - 1] = v;
  }
  getLastRow() { for (let f = this.celdas.length; f >= 1; f--) if ((this.celdas[f - 1] || []).some(v => v !== "" && v !== null && v !== undefined)) return f; return 0; }
  getLastColumn() { let m = 0; this.celdas.forEach(fila => fila.forEach((v, i) => { if (v !== "" && v !== null && v !== undefined) m = Math.max(m, i + 1); })); return m; }
  getMaxRows() { return this.maxFilas; }
  getMaxColumns() { return this.maxCols; }
  insertColumnsAfter(despues, n) { if (despues !== this.maxCols) throw new Error("La simulación solo agrega columnas al final"); this.maxCols += n; }
  insertRowsAfter(despues, n) { if (despues !== this.maxFilas) throw new Error("La simulación solo agrega filas al final"); this.maxFilas += n; }
  getFrozenRows() { return this.congeladas; }
  setFrozenRows(n) { this.congeladas = n; }
  getRange(f, c, nf = 1, nc = 1) {
    if (![f, c, nf, nc].every(Number.isInteger) || f < 1 || c < 1 || nf < 1 || nc < 1) throw new Error("Rango inválido: " + [f, c, nf, nc]);
    if (f + nf - 1 > this.maxFilas || c + nc - 1 > this.maxCols) throw new Error("The coordinates of the range are outside the dimensions of the sheet.");
    return new Rango(this, f, c, nf, nc);
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  // Para las pruebas
  encabezados() { return (this.celdas[0] || []).map(String); }
  fila(titulo, columna = "titulo") { const k = this.encabezados().indexOf(columna); return this.celdas.find((f, i) => i > 0 && String(f[k]) === String(titulo)); }
  dato(titulo, nombre, columna = "titulo") { const f = this.fila(titulo, columna); const k = this.encabezados().indexOf(nombre); return f && k !== -1 ? (f[k] === undefined ? "" : f[k]) : undefined; }
  copia() { return JSON.stringify(this.celdas); }
}
class Libro {
  constructor(hojas) { this.hojas = hojas; }
  getSheets() { return this.hojas; }
  getSheetByName(n) { return this.hojas.find(h => h.nombre === n) || null; }
  insertSheet(n) { const h = new Hoja(n); this.hojas.push(h); return h; }
}

/* ---------- TMDB simulado ---------- */
const reloj = { hoy: "2026-12-06" };
const tmdb = { pedidos: [], llaveMala: false, fallaSiempre: /query=Falla%20Red/ };
const episodios = (serie, t, n, extra = {}) => ({
  episodes: Array.from({ length: n }, (_, k) => Object.assign({
    id: serie * 1000 + t * 100 + k + 1, episode_number: k + 1, name: "Capítulo " + t + "." + (k + 1),
    air_date: (2008 + t) + "-0" + (k + 1) + "-10", overview: "Sinopsis " + t + "." + (k + 1)
  }, (extra[k + 1] || {})))
});
function respuestaTmdb(url) {
  tmdb.pedidos.push(url);
  if (tmdb.llaveMala) return [401, { status_message: "Invalid API key" }];
  if (tmdb.fallaSiempre.test(url)) return [500, {}];
  const u = new URL(url);
  const ruta = u.pathname.replace(/^\/3/, "");
  const q = k => u.searchParams.get(k);
  const dia = reloj.hoy;
  let m;
  if (ruta === "/movie/550") {
    const despues = dia >= "2027-01-05";
    return [200, {
      id: 550, title: "El club de la pelea", original_title: "Fight Club", backdrop_path: "/fondo-principal.jpg",
      vote_average: despues ? 8.46 : 8.438, vote_count: 30123,
      images: {
        backdrops: [
          { file_path: "/fondo-en.jpg", iso_639_1: "en", vote_average: 6.1, vote_count: 10 },
          { file_path: "/fondo-sin-texto-b.jpg", iso_639_1: null, vote_average: 5.2, vote_count: 4 },
          { file_path: "/fondo-sin-texto-a.jpg", iso_639_1: null, vote_average: 5.6, vote_count: 3 }
        ],
        logos: [{ file_path: "/logo-en.png", iso_639_1: "en", vote_average: 5.8 }, { file_path: "/logo-es.svg", iso_639_1: "es", vote_average: 5.3 }]
      },
      "watch/providers": { results: {
        MX: {
          link: "https://www.themoviedb.org/movie/550-fight-club/watch?locale=MX",
          flatrate: despues ? [{ provider_name: "Max Amazon Channel", display_priority: 30 }]
            : [{ provider_name: "Netflix", display_priority: 1 }, { provider_name: "Max Amazon Channel", display_priority: 30 }],
          ads: despues ? [] : [{ provider_name: "Netflix basic with Ads", display_priority: 5 }],
          rent: [{ provider_name: "Apple TV", display_priority: 2 }]
        },
        US: { flatrate: [{ provider_name: "Hulu", display_priority: 1 }] }
      } },
      release_dates: { results: [
        { iso_3166_1: "US", release_dates: [{ type: 3, certification: "R" }] },
        { iso_3166_1: "MX", release_dates: [{ type: 4, certification: "" }, { type: 3, certification: "B-15" }] }
      ] },
      keywords: { keywords: [{ id: 825, name: "Dual Identity" }, { id: 1541, name: "Fight" }, { id: 4565, name: " Insomnia " }] }
    }];
  }
  if (ruta === "/movie/807") return [200, {
    id: 807, title: "Seven: Los siete pecados capitales", original_title: "Se7en", backdrop_path: "/seven.jpg", vote_average: 8.4, vote_count: 15,
    images: { backdrops: [{ file_path: "/seven-en.jpg", iso_639_1: "en" }], logos: [{ file_path: "/seven-logo-en.png", iso_639_1: "en" }] },
    "watch/providers": { results: {} },
    release_dates: { results: [{ iso_3166_1: "US", release_dates: [{ type: 3, certification: "R" }] }] }
  }];
  if (ruta === "/movie/1234567") return [200, {
    id: 1234567, title: "Masterplan", original_title: "Masterplan", backdrop_path: "/mp.jpg", vote_average: 6.9, vote_count: 40,
    images: { backdrops: [], logos: [{ file_path: "/mp-null.svg", iso_639_1: null, vote_average: 9 }, { file_path: "/mp-en.png", iso_639_1: "en", vote_average: 5 }] },
    "watch/providers": { results: { MX: { link: "https://www.themoviedb.org/movie/1234567/watch?locale=MX", flatrate: [{ provider_name: "Amazon Prime Video", display_priority: 3 }] } } },
    release_dates: { results: [{ iso_3166_1: "MX", release_dates: [{ type: 3, certification: "B" }] }] }
  }];
  if (ruta === "/movie/551") return [200, {
    id: 551, title: "Con datos a mano", original_title: "Hand Data", backdrop_path: "/mano.jpg", vote_average: 7.1, vote_count: 100,
    images: { backdrops: [], logos: [] },
    "watch/providers": { results: { MX: { link: "https://www.themoviedb.org/movie/551/watch?locale=MX", flatrate: [{ provider_name: "Disney Plus", display_priority: 2 }] } } },
    release_dates: { results: [] }
  }];
  if (ruta === "/movie/999") return [404, { status_message: "The resource you requested could not be found." }];
  if (ruta === "/search/movie") {
    const titulo = q("query");
    if (titulo === "Masterplan") return [200, { results: [
      { id: 1234567, title: "Masterplan", original_title: "Masterplan", release_date: "2026-01-21" },
      { id: 77, title: "Master Plan", original_title: "Master Plan", release_date: "2026-03-01" }
    ] }];
    if (titulo === "El Drama") return [200, { results: [
      { id: 1, title: "El drama", original_title: "El drama", release_date: "2026-04-03" },
      { id: 2, title: "El Drama", original_title: "The Drama", release_date: "2025-11-01" }
    ] }];
    return [200, { results: [] }];
  }
  if (ruta === "/search/tv") {
    const t = q("query");
    const r = {
      "Breaking Bad": [{ id: 1396, name: "Breaking Bad", original_name: "Breaking Bad" }],
      "The Office": [{ id: 2316, name: "The Office", original_name: "The Office" }, { id: 2996, name: "The Office", original_name: "The Office" }],
      "Severance": [{ id: 95396, name: "Separación", original_name: "Severance" }],
      "Cosmos": [{ id: 58474, name: "Cosmos: Una odisea espacial", original_name: "Cosmos: A Spacetime Odyssey" }],
      "La casa de papel": [{ id: 71446, name: "La casa de papel", original_name: "La casa de papel" }]
    }[t] || [];
    return [200, { results: r }];
  }
  if ((m = ruta.match(/^\/tv\/(\d+)$/))) {
    const id = Number(m[1]);
    const segundoDia = dia >= "2026-12-07";
    const fichas = {
      1396: { id: 1396, name: "Breaking Bad", status: "Ended", number_of_seasons: 2, number_of_episodes: 6, genres: [{ name: "Drama" }],
        first_air_date: "2008-01-20", overview: "Un profesor de química…", poster_path: "/bb.jpg",
        last_episode_to_air: { season_number: 2, episode_number: 3, air_date: "2010-03-10" }, next_episode_to_air: null },
      2316: { id: 2316, name: "The Office", status: "Ended", number_of_seasons: 1, number_of_episodes: 2, genres: [{ name: "Comedia" }],
        first_air_date: "2005-03-24", overview: "Oficina", poster_path: "/office.jpg", next_episode_to_air: null },
      95396: segundoDia
        ? { id: 95396, name: "Separación", status: "Returning Series", number_of_seasons: 3, number_of_episodes: 6, genres: [{ name: "Drama" }],
            first_air_date: "2022-02-17", overview: "Lumon", poster_path: "/sev.jpg",
            last_episode_to_air: { season_number: 2, episode_number: 2, air_date: "2010-02-10" },
            next_episode_to_air: { season_number: 3, episode_number: 1, air_date: "2027-01-15", name: "Episodio 1" } }
        : { id: 95396, name: "Separación", status: "Returning Series", number_of_seasons: 2, number_of_episodes: 4, genres: [{ name: "Drama" }],
            first_air_date: "2022-02-17", overview: "Lumon", poster_path: "/sev.jpg",
            last_episode_to_air: { season_number: 2, episode_number: 2, air_date: "2010-02-10" }, next_episode_to_air: null },
      58474: { id: 58474, name: "Cosmos: Una odisea espacial", status: "Ended", number_of_seasons: 1, number_of_episodes: 13, genres: [{ name: "Documental" }],
        first_air_date: "2014-03-09", overview: "Universo", poster_path: "/cosmos.jpg" },
      71446: { id: 71446, name: "La casa de papel", status: "Ended", number_of_seasons: 1, number_of_episodes: 2, genres: [{ name: "Crimen" }],
        first_air_date: "2017-05-02", overview: "Atraco", poster_path: "/lcdp.jpg",
        next_episode_to_air: { season_number: 2, episode_number: 1, air_date: "2027-03-01", name: "El regreso" } }
    };
    return fichas[id] ? [200, fichas[id]] : [404, {}];
  }
  if ((m = ruta.match(/^\/tv\/(\d+)\/season\/(\d+)$/))) {
    const id = Number(m[1]), t = Number(m[2]);
    const tercerDia = dia >= "2026-12-08";
    if (id === 1396 && t <= 2) return [200, episodios(id, t, 3)];
    if (id === 2316 && t === 1) return [200, episodios(id, t, 2)];
    if (id === 71446 && t === 1) return [200, episodios(id, t, 2)];
    if (id === 95396 && t === 1) return [200, episodios(id, t, 2)];
    if (id === 95396 && t === 2) return [200, episodios(id, t, 2, tercerDia ? { 1: { name: "Título nuevo del 2.1" } } : {})];
    if (id === 95396 && t === 3) return [200, episodios(id, t, 2, { 1: { air_date: "2027-01-15", name: "Episodio 1" }, 2: { air_date: "2027-01-22" } })];
    return [404, {}];
  }
  if ((m = ruta.match(/^\/person\/(\d+)\/combined_credits$/))) {
    const id = Number(m[1]);
    const cast = {
      287: [
        { media_type: "movie", id: 550, title: "El club de la pelea", original_title: "Fight Club", release_date: "1999-10-15", vote_count: 30000, poster_path: "/fc.jpg", character: "Tyler Durden" },
        { media_type: "movie", id: 807, title: "Seven: Los siete pecados capitales", original_title: "Se7en", release_date: "1995-09-22", vote_count: 20000, poster_path: "/se7en.jpg", character: "Mills" },
        { media_type: "movie", id: 550, title: "El club de la pelea", original_title: "Fight Club", release_date: "1999-10-15", vote_count: 30000, character: "Otro papel" },
        { media_type: "tv", id: 1, name: "The Tonight Show", genre_ids: [10767], episode_count: 12, first_air_date: "1954-09-27", character: "Self - Guest", vote_count: 300 },
        { media_type: "tv", id: 2, name: "Friends", genre_ids: [35], episode_count: 1, first_air_date: "1994-09-22", character: "Will Colbert", vote_count: 9000 },
        { media_type: "movie", id: 3, title: "Proyecto sin fecha", release_date: "", vote_count: 0, character: "?" },
        { media_type: "movie", id: 4, title: "Detrás de cámaras", release_date: "2000-01-01", vote_count: 5000, character: "Himself" },
        { media_type: "tv", id: 5, name: "Serie larga", original_name: "Long Show", genre_ids: [18], episode_count: 8, first_air_date: "2020-01-01", vote_count: 100, poster_path: "/ls.jpg", character: "Joe" }
      ],
      819: [{ media_type: "movie", id: 550, title: "El club de la pelea", original_title: "Fight Club", release_date: "1999-10-15", vote_count: 30000, character: "Narrador sin nombre" }],
      192: [{ media_type: "movie", id: 807, title: "Seven: Los siete pecados capitales", original_title: "Se7en", release_date: "1995-09-22", vote_count: 20000, character: "Somerset" }],
      6696: [{ media_type: "movie", id: 424, title: "La lista de Schindler", original_title: "Schindler's List", release_date: "1993-11-30", vote_count: 16000, character: "Marcel Goldberg" }],
      2283: []
    }[id];
    return cast ? [200, { id: id, cast: cast }] : [404, {}];
  }
  return [404, { status_message: "ruta no simulada: " + ruta }];
}

/* ---------- Apps Script simulado ---------- */
function entorno(libro, { props = {}, disparadores = [] } = {}) {
  const registro = [];
  const propiedades = Object.assign({ TMDB_TOKEN: "llave-de-prueba" }, props);
  const contexto = {
    console,
    SpreadsheetApp: { openById: () => libro, getActiveSpreadsheet: () => libro },
    UrlFetchApp: {
      fetchAll: pedidos => pedidos.map(p => {
        if (!/^Bearer llave-de-prueba$/.test((p.headers || {}).Authorization || "")) throw new Error("Falta la llave en el pedido");
        const [codigo, cuerpo] = respuestaTmdb(p.url);
        return { getResponseCode: () => codigo, getContentText: () => JSON.stringify(cuerpo) };
      }),
      fetch: () => { throw new Error("Datos.gs debe usar fetchAll"); }
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in propiedades ? propiedades[k] : null),
      setProperty: (k, v) => { propiedades[k] = String(v); },
      deleteProperty: k => { delete propiedades[k]; },
      getProperties: () => Object.assign({}, propiedades)
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: {
      formatDate: (d, tz, formato) => {
        if (formato !== "yyyy-MM-dd") throw new Error("Formato no simulado: " + formato);
        return Math.abs(d.getTime() - Date.now()) < 60000 ? reloj.hoy : d.toISOString().slice(0, 10);
      },
      sleep: () => {}
    },
    Session: { getScriptTimeZone: () => "America/Mexico_City" },
    ScriptApp: {
      getProjectTriggers: () => disparadores.slice(),
      deleteTrigger: t => { disparadores.splice(disparadores.indexOf(t), 1); },
      newTrigger: nombre => ({ timeBased: () => ({ everyHours: h => ({ create: () => { const t = { getHandlerFunction: () => nombre, horas: h }; disparadores.push(t); return t; } }) }) })
    },
    Logger: { log: m => registro.push(String(m)) }
  };
  vm.createContext(contexto);
  vm.runInContext(CODIGO, contexto, { filename: "Codigo.gs" });
  vm.runInContext(DATOS, contexto, { filename: "Datos.gs" });
  const correr = f => vm.runInContext(f, contexto);
  // Una vuelta que se cae también cuenta como falla (con su mensaje), en vez de detener la prueba
  const vuelta = f => {
    try { return correr(f); }
    catch (e) { ok(false, "La vuelta «" + f + "» no debe caerse", String((e && e.stack) || e).split("\n").slice(0, 3).join(" · ")); }
  };
  return { ctx: contexto, registro, propiedades, disparadores, correr, vuelta };
}

/* ---------- Libro parecido al real ---------- */
const ENC_PRINCIPAL = ["titulo", "tipo", "link", "año", "duracion", "pais", "director", "genero", "reparto", "sinopsis", "portada", "temas", "tmdb_id",
  "estado_link", "trailer", "trailer_es", "trailer_en", "color_poster", "paleta_poster", "saga", "fotos_reparto", "estreno", "actores_info"];
const filaPrincipal = (o) => ENC_PRINCIPAL.map(h => (h in o ? o[h] : ""));
function libroBase({ maxFilasEpisodios = 12 } = {}) {
  const principal = new Hoja("Untitled", [
    ENC_PRINCIPAL,
    filaPrincipal({ titulo: "Masterplan", tipo: "Película", año: "2026", tmdb_id: "manual", reparto: "Stanley Tucci, Mark Ivanir",
      actores_info: JSON.stringify({ "Stanley Tucci": { id: 2283 }, "Mark Ivanir": { id: 6696 } }) }),
    filaPrincipal({ titulo: "El Drama", tipo: "Película", año: "2026", tmdb_id: "manual", reparto: "Persona borrada",
      actores_info: JSON.stringify({ "Persona borrada": { id: 424242 } }) }),
    filaPrincipal({ titulo: "El club de la pelea", tipo: "Película", año: 1999, tmdb_id: 550, reparto: "Brad Pitt, Edward Norton",
      actores_info: JSON.stringify({ "Brad Pitt": { id: 287 }, "Edward Norton": { id: 819 }, "Helena Bonham Carter": { id: 1283 } }) }),
    filaPrincipal({ titulo: "Seven", tipo: "Película", año: 1995, tmdb_id: 807, reparto: "Brad Pitt, Morgan Freeman, Gwyneth Paltrow",
      actores_info: JSON.stringify({ "Brad Pitt": { id: 287 }, "Morgan Freeman": { id: 192 } }) }),
    filaPrincipal({ titulo: "Película rota", tipo: "Película", año: 2001, tmdb_id: 999, actores_info: "-" }),
    filaPrincipal({ titulo: "Sin coincidencia", tipo: "Película", año: 2003, tmdb_id: "no encontrado", actores_info: "{no es json" }),
    filaPrincipal({ titulo: "Recién agregada", tipo: "", año: "", tmdb_id: "" })
  ], { maxCols: 26 });
  const ENC_SERIES = ["titulo", "genero_principal", "genero", "año", "tipo", "sinopsis", "portada", "temporadas", "episodios_total", "tmdb_id", "estado_carga"];
  const serie = (titulo, genero) => [titulo, genero, "", "", "", "", "", "", "", "no encontrado", "no encontrada"];
  const series = new Hoja("series", [ENC_SERIES, serie("Breaking Bad", "Drama"), serie("The Office (US)", "Comedia"), serie("Severance", "Ciencia ficción y fantasía"),
    serie("Cosmos", "Documental"), serie("Serie inexistente", "Drama"), serie("Falla Red", "Drama"), serie("Money Heist", "Crimen y suspenso")]);
  const ep = new Hoja("episodios", [["serie", "tmdb_serie_id", "temporada", "episodio", "titulo", "estreno", "sinopsis", "tmdb_episodio_id", "vista"]], { maxFilas: maxFilasEpisodios });
  return new Libro([principal, new Hoja("datos_internet"), series, ep, new Hoja("proximos")]);
}

/* ===================== Escenarios ===================== */

// 0) Los dos archivos conviven en el mismo proyecto: sin nombres repetidos
{
  const nombres = codigo => [...codigo.matchAll(/^(?:async\s+)?(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))/gm)].map(m => m[1] || m[2]);
  const deCodigo = new Set(nombres(CODIGO));
  const repetidos = nombres(DATOS).filter(n => deCodigo.has(n));
  ok(!repetidos.length, "Datos.gs no repite nombres de Código.gs", repetidos.join(", "));
  const propios = nombres(DATOS);
  ok(new Set(propios).size === propios.length, "Datos.gs no repite nombres dentro de sí mismo");
}

// 1) Primera vuelta con una hoja como la tuya
const libro = libroBase();
const [principal, , series, ep] = libro.getSheets();
const e1 = entorno(libro);
e1.vuelta("ponerDatosAlDia()");
const reg1 = JSON.parse(e1.propiedades.DATOS_TMDB_ULTIMA || "{}");
ok(!reg1.error, "Primera vuelta sin errores", reg1.error);
ok(!("DATOS_TMDB_EN_CURSO" in e1.propiedades), "Al terminar se libera la marca «en curso»");
ok(igual(principal.encabezados().slice(23), ["fondo", "logo", "donde_ver", "donde_ver_link", "calificacion_tmdb", "clasificacion", "etiquetas", "tmdb_revision"]),
  "Hoja principal: agrega las 8 columnas al final", principal.encabezados().slice(23));
ok(principal.getMaxColumns() === 36, "Hoja principal: amplía la cuadrícula de 26 a 36 columnas (31 con datos y 5 de holgura para la columna «paleta» de la app)", principal.getMaxColumns());
const d = (t, n) => principal.dato(t, n);
ok(d("El club de la pelea", "fondo") === "https://image.tmdb.org/t/p/w1280/fondo-sin-texto-a.jpg", "Fondo: la imagen sin texto mejor votada", d("El club de la pelea", "fondo"));
ok(d("El club de la pelea", "logo") === "https://image.tmdb.org/t/p/w500/logo-es.png", "Logo: el de español (en PNG), no el inglés si el título de la hoja no es el original", d("El club de la pelea", "logo"));
ok(d("El club de la pelea", "donde_ver") === "Netflix, Max", "Dónde verla: suscripción y gratis en México, sin repetir ni «Amazon Channel»", d("El club de la pelea", "donde_ver"));
ok(d("El club de la pelea", "donde_ver_link") === "https://www.themoviedb.org/movie/550-fight-club/watch?locale=MX", "Dónde verla: enlace de México");
ok(d("El club de la pelea", "calificacion_tmdb") === "8.4", "Calificación: texto con punto (8.4), no número", d("El club de la pelea", "calificacion_tmdb"));
ok(d("El club de la pelea", "clasificacion") === "B15", "Clasificación de México (B-15 → B15)", d("El club de la pelea", "clasificacion"));
ok(d("El club de la pelea", "etiquetas") === "dual identity, fight, insomnia", "Etiquetas: las palabras clave de TMDB, en minúsculas y separadas por comas", d("El club de la pelea", "etiquetas"));
ok(d("Seven", "etiquetas") === "", "Etiquetas: vacías si TMDB no trae palabras clave", d("Seven", "etiquetas"));
ok(d("El club de la pelea", "tmdb_revision") === "2026-12-06", "tmdb_revision queda como texto 2026-12-06", d("El club de la pelea", "tmdb_revision"));
ok(d("Seven", "clasificacion") === "R" && d("Seven", "calificacion_tmdb") === "" && d("Seven", "logo") === "" && d("Seven", "fondo") === "https://image.tmdb.org/t/p/w1280/seven.jpg",
  "Seven: clasificación de EE. UU., sin calificación (pocos votos), sin logo en inglés y con el fondo principal",
  [d("Seven", "clasificacion"), d("Seven", "calificacion_tmdb"), d("Seven", "logo"), d("Seven", "fondo")]);
ok(d("Masterplan", "tmdb_id") === 1234567, "«manual» con una sola coincidencia exacta: recibe su número", d("Masterplan", "tmdb_id"));
ok(d("Masterplan", "logo") === "https://image.tmdb.org/t/p/w500/mp-en.png" && d("Masterplan", "donde_ver") === "Prime Video" && d("Masterplan", "clasificacion") === "B",
  "Masterplan: logo en inglés (el título es el original), Prime Video y clasificación B", [d("Masterplan", "logo"), d("Masterplan", "donde_ver"), d("Masterplan", "clasificacion")]);
ok(d("El Drama", "tmdb_id") === "manual" && d("El Drama", "tmdb_revision") === "2026-12-06" && d("El Drama", "fondo") === "",
  "«manual» con dos coincidencias: se queda en «manual» y se reintenta en 30 días");
ok(d("Película rota", "tmdb_revision") === "2026-12-06" && d("Película rota", "fondo") === "", "Número que no existe en TMDB (404): solo marca la fecha");
ok(d("Sin coincidencia", "tmdb_revision") === "" && d("Recién agregada", "tmdb_revision") === "", "No toca filas «no encontrado» ni vacías (esas son de completarTodo)");
ok((reg1.idsEncontrados || []).join() === "Masterplan → 1234567", "El registro dice qué números encontró", reg1.idsEncontrados);

const s = (t, n) => series.dato(t, n);
ok(s("Breaking Bad", "tmdb_id") === 1396 && s("Breaking Bad", "estado_carga") === "episodios ok" && s("Breaking Bad", "estado_serie") === "Terminada",
  "Series: «Breaking Bad» se recupera, carga sus capítulos y queda «episodios ok»", [s("Breaking Bad", "tmdb_id"), s("Breaking Bad", "estado_carga"), s("Breaking Bad", "estado_serie")]);
ok(s("Breaking Bad", "genero") === "Drama" && String(s("Breaking Bad", "año")) === "2008" && s("Breaking Bad", "portada") === "https://image.tmdb.org/t/p/w500/bb.jpg" && s("Breaking Bad", "temporadas") === 2,
  "Series: llena género, año, portada y temporadas", [s("Breaking Bad", "genero"), s("Breaking Bad", "año"), s("Breaking Bad", "portada"), s("Breaking Bad", "temporadas")]);
ok(s("The Office (US)", "tmdb_id") === 2316, "Series: usa la búsqueda alterna de Código.gs («The Office») y la primera coincidencia exacta", s("The Office (US)", "tmdb_id"));
ok(s("Money Heist", "tmdb_id") === 71446 && s("Money Heist", "proximo_episodio") === "2027-03-01" && s("Money Heist", "proximo_episodio_info") === "T2 E1 · El regreso",
  "Series: «Money Heist» se busca como «La casa de papel» y guarda su próximo capítulo", [s("Money Heist", "tmdb_id"), s("Money Heist", "proximo_episodio"), s("Money Heist", "proximo_episodio_info")]);
ok(s("Severance", "tmdb_id") === 95396 && s("Severance", "estado_serie") === "En emisión", "Series: coincide por el título original (TMDB en español dice «Separación»)");
ok(/^revisar: TMDB dice «Cosmos: Una odisea espacial»$/.test(s("Cosmos", "estado_carga")) && s("Cosmos", "tmdb_id") === 58474,
  "Series: sin coincidencia exacta queda «revisar» (como cargarSeries) y no carga capítulos", s("Cosmos", "estado_carga"));
ok(s("Serie inexistente", "estado_carga") === "no encontrada" && s("Serie inexistente", "revisada") === "2026-12-06", "Series: sin resultados queda «no encontrada» con fecha (se reintenta en 30 días)");
ok(s("Falla Red", "estado_carga") === "no encontrada" && s("Falla Red", "revisada") === "", "Series: si TMDB falla no se marca nada (se reintenta en la siguiente vuelta)");
ok(series.dato("Breaking Bad", "revisada") === "2026-12-06", "Series: «revisada» queda como texto");
ok(s("Breaking Bad", "ultimo_episodio") === "2010-03-10" && s("Breaking Bad", "ultimo_episodio_info") === "T2 E3" && s("Breaking Bad", "proximo_episodio") === "",
  "Series: último capítulo con fecha y «T2 E3»; sin próximo si terminó", [s("Breaking Bad", "ultimo_episodio"), s("Breaking Bad", "ultimo_episodio_info"), s("Breaking Bad", "proximo_episodio")]);
ok(igual(series.encabezados().slice(11), ["estado_serie", "proximo_episodio", "proximo_episodio_info", "ultimo_episodio", "ultimo_episodio_info", "revisada"]),
  "Series: agrega 6 columnas al final (caben en A:Z)", series.encabezados().slice(11));

const filasEp = ep.celdas.slice(1).filter(f => f[0]);
const idsEp = filasEp.map(f => f[7]);
ok(filasEp.length === 14, "Capítulos: 14 cargados (6 + 2 + 4 + 2), ampliando la pestaña más allá de sus 12 filas", filasEp.length);
ok(new Set(idsEp).size === idsEp.length, "Capítulos: ninguno repetido");
ok(filasEp.every(f => typeof f[5] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f[5])), "Capítulos: la fecha queda como texto 2009-01-10");
ok(!filasEp.some(f => f[0] === "Cosmos"), "Capítulos: no carga los de series por revisar");

const actores = libro.getSheetByName("actores");
ok(!!actores && igual(actores.encabezados(), ["tmdb_persona", "nombre", "conteo", "filmografia", "actualizado"]), "Actores: crea la pestaña con sus columnas", actores && actores.encabezados());
const nombresActores = actores ? actores.celdas.slice(1).map(f => f[1]) : [];
ok(igual(nombresActores, ["Brad Pitt", "Edward Norton", "Mark Ivanir", "Morgan Freeman", "Persona borrada", "Stanley Tucci"]),
  "Actores: los de 2+ títulos y los protagonistas, del que más sale al que menos", nombresActores);
ok(actores && actores.dato(424242, "filmografia", "tmdb_persona") === "[]" && actores.dato(424242, "actualizado", "tmdb_persona") === "2026-12-06",
  "Actores: si TMDB ya no tiene a la persona (404), queda sin filmografía y no se pide en cada vuelta");
ok(!actores || !actores.fila(1283, "tmdb_persona"), "Actores: no agrega a quien sale en un solo título sin ser protagonista");
const filmoBrad = actores ? JSON.parse(actores.dato(287, "filmografia", "tmdb_persona")) : [];
ok(igual(filmoBrad, [
  { i: 550, m: "p", t: "El club de la pelea", a: 1999, o: "Fight Club", p: "/fc.jpg" },
  { i: 807, m: "p", t: "Seven: Los siete pecados capitales", a: 1995, o: "Se7en", p: "/se7en.jpg" },
  { i: 5, m: "s", t: "Serie larga", a: 2020, o: "Long Show", p: "/ls.jpg" }
]), "Filmografía: sin repetidos, sin «Self», programas de entrevistas, participaciones de un capítulo ni títulos sin fecha", filmoBrad);
ok(actores && actores.dato(287, "conteo", "tmdb_persona") === 2 && actores.dato(287, "actualizado", "tmdb_persona") === "2026-12-06", "Actores: conteo 2 y fecha como texto");

// 2) Segunda vuelta el mismo día: casi no pide nada
tmdb.pedidos = [];
e1.vuelta("ponerDatosAlDia()");
ok(!tmdb.pedidos.some(u => /\/movie\/|\/search\/movie|\/person\//.test(u)), "Mismo día: no vuelve a pedir películas ni filmografías", tmdb.pedidos.filter(u => /\/movie\/|\/search\/movie|\/person\//.test(u)));
ok(tmdb.pedidos.every(u => /query=Falla%20Red/.test(u)), "Mismo día: solo reintenta la serie que falló", tmdb.pedidos);
ok(ep.celdas.slice(1).filter(f => f[0]).length === 14, "Mismo día: no duplica capítulos");

// 3) Día siguiente: Severance anuncia la temporada 3
reloj.hoy = "2026-12-07";
tmdb.pedidos = [];
e1.vuelta("ponerDatosAlDia()");
ok(s("Severance", "temporadas") === 3 && s("Severance", "estado_carga") === "episodios ok", "Temporada nueva: se detecta y se cargan sus capítulos", [s("Severance", "temporadas"), s("Severance", "estado_carga")]);
ok(s("Severance", "proximo_episodio") === "2027-01-15" && s("Severance", "proximo_episodio_info") === "T3 E1", "Próximo capítulo con fecha; sin el nombre genérico «Episodio 1»", [s("Severance", "proximo_episodio"), s("Severance", "proximo_episodio_info")]);
ok(ep.celdas.filter(f => f[1] === 95396 && f[2] === 3).length === 2, "Temporada 3: 2 capítulos nuevos");
ok(!tmdb.pedidos.some(u => /\/tv\/1396\/season/.test(u)), "Las series terminadas no se vuelven a cargar");
ok(s("Breaking Bad", "revisada") === "2026-12-07", "Cada serie se revisa una vez al día");

// 4) Tercer día: un capítulo de la temporada en curso cambió de nombre en TMDB → se corrige, no se duplica
reloj.hoy = "2026-12-08";
e1.vuelta("ponerDatosAlDia()");
const cap21 = ep.celdas.filter(f => f[7] === 95396 * 1000 + 2 * 100 + 1);
ok(cap21.length === 1 && cap21[0][4] === "Título nuevo del 2.1", "Temporada en curso: corrige el nombre del capítulo sin duplicarlo", cap21.map(f => f[4]));

// 5) 30 días después: dónde verla y calificación se actualizan; fondo y logo no se tocan
principal.celdas.find(f => f[0] === "El club de la pelea")[principal.encabezados().indexOf("logo")] = "https://mi-logo.png";
reloj.hoy = "2027-01-06";
e1.vuelta("ponerDatosAlDia()");
ok(d("El club de la pelea", "donde_ver") === "Max" && d("El club de la pelea", "calificacion_tmdb") === "8.5", "A los 30 días: dónde verla y calificación al día", [d("El club de la pelea", "donde_ver"), d("El club de la pelea", "calificacion_tmdb")]);
ok(d("El club de la pelea", "logo") === "https://mi-logo.png", "A los 30 días: respeta el logo que cambiaste a mano");
ok(d("El club de la pelea", "tmdb_revision") === "2027-01-06", "A los 30 días: nueva fecha de revisión");

// 6) Columnas que ya tenías escritas a mano antes del script
{
  const lb = libroBase();
  const hp = lb.getSheets()[0];
  hp.celdas[0].push("donde_ver", "tmdb_revision");
  hp.celdas.push(filaPrincipal({ titulo: "Con datos a mano", tipo: "Película", año: 1990, tmdb_id: 551 }).concat(["Mi Netflix", ""]));
  hp.celdas.push(filaPrincipal({ titulo: "Bloqueada", tipo: "Película", año: 1999, tmdb_id: 550 }).concat(["", "a mano"]));
  reloj.hoy = "2026-12-06";
  const e = entorno(lb);
  e.vuelta("completarDatosTmdb()");
  ok(hp.dato("Con datos a mano", "donde_ver") === "Mi Netflix" && hp.dato("Con datos a mano", "tmdb_revision") === "a mano" && hp.dato("Con datos a mano", "fondo") === "https://image.tmdb.org/t/p/w1280/mano.jpg",
    "Valores escritos a mano: se respetan, se llenan los vacíos y la fila queda «a mano»", [hp.dato("Con datos a mano", "donde_ver"), hp.dato("Con datos a mano", "tmdb_revision"), hp.dato("Con datos a mano", "fondo")]);
  ok(hp.dato("Bloqueada", "fondo") === "" && hp.dato("Bloqueada", "tmdb_revision") === "a mano", "Fila con «a mano» en tmdb_revision: no se toca");
  ok(!lb.getSheetByName("actores") && ep.encabezados()[0] === "serie", "completarDatosTmdb solo trabaja la hoja principal");
}

// 7) Marca «en curso»: otra vuelta al mismo tiempo no hace nada; una marca vieja (de una vuelta cortada) se ignora
{
  const lb = libroBase();
  const e = entorno(lb, { props: { DATOS_TMDB_EN_CURSO: String(Date.now() - 60000) } });
  tmdb.pedidos = [];
  e.correr("ponerDatosAlDia()");
  ok(!tmdb.pedidos.length && e.registro.some(l => /en curso/.test(l)), "Con otra vuelta en curso no hace nada", e.registro);
  e.propiedades.DATOS_TMDB_EN_CURSO = String(Date.now() - 8 * 60000);
  e.correr("ponerDatosAlDia()");
  ok(tmdb.pedidos.length > 0, "Una marca de hace 8 minutos ya no detiene el trabajo");
}

// 8) Llave rechazada (401): se detiene con un mensaje claro y libera la marca
{
  const lb = libroBase();
  const e = entorno(lb);
  tmdb.llaveMala = true;
  let error = "";
  try { e.correr("ponerDatosAlDia()"); } catch (x) { error = String(x.message || x); }
  tmdb.llaveMala = false;
  ok(/401/.test(error) && /TMDB_TOKEN/.test(error), "Llave rechazada: error claro", error);
  ok(!("DATOS_TMDB_EN_CURSO" in e.propiedades) && /401/.test(JSON.parse(e.propiedades.DATOS_TMDB_ULTIMA).error), "Llave rechazada: libera la marca y guarda el error");
  const sinLlave = entorno(libroBase(), { props: { TMDB_TOKEN: null } });
  let error2 = "";
  try { sinLlave.correr("completarDatosTmdb()"); } catch (x) { error2 = String(x.message || x); }
  ok(/Falta TMDB_TOKEN/.test(error2), "Sin llave: lo dice", error2);
}

// 9) Sin tiempo: no hace nada a medias y dice cuánto falta
{
  const lb = libroBase();
  const e = entorno(lb);
  e.correr("DATOS_TMDB.LIMITE_MS = -1");
  e.correr("ponerDatosAlDia()");
  const r = JSON.parse(e.propiedades.DATOS_TMDB_ULTIMA);
  ok(/Faltan 5/.test(r.principal) && /faltan/.test(r.series), "Sin tiempo: el registro dice cuánto falta", r);
}

// 10) Filas movidas mientras trabajaba: cada cambio cae en su título; si hay dos iguales, no escribe
{
  const h = new Hoja("x", [["titulo", "dato"], ["A", ""], ["B", ""], ["C", ""], ["C", ""]]);
  const e = entorno(new Libro([h]));
  h.celdas.splice(1, 0, ["Nueva", ""]);   // alguien insertó una fila arriba
  e.ctx.__h = h;
  const n = e.correr(`datosEscribir_(__h, ["titulo", "dato"], [
    { fila: 2, clave: "A", valores: { dato: "a" } }, { fila: 3, clave: "B", valores: { dato: "b" } },
    { fila: 4, clave: "C", valores: { dato: "c" } }], "titulo")`);
  ok(h.dato("A", "dato") === "a" && h.dato("B", "dato") === "b" && h.dato("Nueva", "dato") === "" && n === 2,
    "Filas movidas: escribe en el título correcto y omite el que está repetido", h.celdas);
}

// 11) Disparador: uno solo aunque se ejecute dos veces; y se puede quitar
{
  const e = entorno(libroBase());
  e.vuelta("crearDisparadoresDatos(); crearDisparadoresDatos()");
  ok(e.disparadores.length === 1 && e.disparadores[0].getHandlerFunction() === "ponerDatosAlDia" && e.disparadores[0].horas === 1, "crearDisparadoresDatos: uno solo, cada hora");
  e.vuelta("quitarDisparadoresDatos()");
  ok(e.disparadores.length === 0, "quitarDisparadoresDatos: lo quita");
}

// 12) probarDatos no escribe nada
{
  const lb = libroBase();
  const antes = lb.getSheets().map(h => h.copia()).join("|");
  const e = entorno(lb);
  e.vuelta("probarDatos()");
  ok(lb.getSheets().map(h => h.copia()).join("|") === antes && lb.getSheets().length === 5, "probarDatos: no cambia la hoja");
  ok(e.registro.some(l => /Película de prueba «El club de la pelea»/.test(l)) && e.registro.some(l => /3 títulos sin datos de TMDB todavía y 2 con tmdb_id «manual»/.test(l)),
    "probarDatos: muestra la prueba y lo pendiente", e.registro);
}

console.log((fallos ? "✗ " : "✓ ") + "Datos.gs: " + (revisiones - fallos) + " de " + revisiones + " revisiones en orden");
process.exit(fallos ? 1 : 0);
