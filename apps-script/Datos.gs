/* =====================================================================
   Datos.gs · Fase 4 · Datos de TMDB para el catálogo

   Es un archivo NUEVO dentro del mismo proyecto de Apps Script, junto a
   Código.gs. No cambia nada de Código.gs ni de la app web publicada.
   Usa la misma llave TMDB_TOKEN de Propiedades del script.

   Qué hace:
   1. Hoja principal: llena fondo, logo, donde_ver, donde_ver_link,
      calificacion_tmdb, clasificacion y etiquetas (las palabras clave de TMDB,
      con las que la app calcula el tono de cada título) de cada película o
      serie con tmdb_id.
      Las filas con tmdb_id «manual» reciben su número si hay UNA sola
      coincidencia exacta de título y año (si no, se quedan en «manual»).
   2. Pestaña «series»: vuelve a buscar las series que quedaron «no encontrada»,
      revisa una vez al día su estado y su próximo capítulo, y carga los
      capítulos que falten en «episodios» (también los de temporadas nuevas).
   3. Pestaña «actores» (la crea): filmografía de los actores de tu catálogo.

   Cómo se usa:
   - Una sola vez: ejecuta crearDisparadoresDatos. Desde ahí, ponerDatosAlDia
     corre sola cada hora y solo trabaja si hay algo pendiente.
   - Para empezar ya: ejecuta ponerDatosAlDia. Se detiene sola a los 4.5 min
     y la siguiente vuelta sigue donde se quedó.
   - probarDatos revisa la llave y muestra lo que escribiría, sin escribir nada.

   Reglas:
   - Una fila con «a mano» en tmdb_revision no se toca nunca.
   - fondo, logo, clasificacion y etiquetas solo se llenan si están vacíos:
     lo que cambies a mano se respeta.
   - donde_ver, donde_ver_link y calificacion_tmdb se actualizan cada 30 días.
   - No se usa el candado del proyecto mientras trabaja: el chat de Estela
     sigue respondiendo aunque esto esté corriendo.
   ===================================================================== */

const DATOS_TMDB = {
  LIMITE_MS: 270000,            // 4.5 min: se detiene antes del límite de 6 min de Apps Script
  PAIS: "MX",                   // país para «dónde verla» y clasificación
  REVISAR_CADA_DIAS: 30,        // dónde verla y calificación
  REINTENTAR_DIAS: 30,          // filas sin coincidencia en TMDB
  FILMOGRAFIA_CADA_DIAS: 60,
  MAX_ACTORES: 300,
  TITULOS_POR_ACTOR: 15,
  VOTOS_MINIMOS: 20,            // con menos votos, la calificación de TMDB no es confiable
  BUSCAR_IDS_MANUALES: true,    // false: no busca el número de las filas «manual»
  LOTE: 8,                      // pedidos a TMDB al mismo tiempo
  IMG: "https://image.tmdb.org/t/p/",
  COLUMNAS_PRINCIPAL: ["fondo", "logo", "donde_ver", "donde_ver_link", "calificacion_tmdb", "clasificacion", "etiquetas", "tmdb_revision"],
  COLUMNAS_SERIES: ["estado_serie", "proximo_episodio", "proximo_episodio_info", "ultimo_episodio", "ultimo_episodio_info", "revisada"],
  COLUMNAS_ACTORES: ["tmdb_persona", "nombre", "conteo", "filmografia", "actualizado"],
  ESTADOS_SERIE: {
    "Returning Series": "En emisión", "Ended": "Terminada", "Canceled": "Cancelada",
    "In Production": "En producción", "Planned": "Planeada", "Pilot": "Piloto"
  }
};

/* ---------------------------------------------------------------------
   Funciones para ejecutar desde el editor
   --------------------------------------------------------------------- */

// Todo en una vuelta (es la que corre cada hora). Primero lo rápido y visible,
// al final los capítulos, que es lo que más tarda la primera vez.
function ponerDatosAlDia() {
  datosConCandado_("ponerDatosAlDia", (fin, reg) => {
    const libro = datosLibro_();
    datosHojaPrincipal_(libro, fin, reg);
    const series = datosSeries_(libro, fin, reg);
    datosFilmografias_(libro, fin, reg);
    if (series) datosCapitulos_(libro, series, fin, reg);
  });
}

// Solo la hoja principal: fondo, logo, dónde verla, calificación y clasificación.
function completarDatosTmdb() {
  datosConCandado_("completarDatosTmdb", (fin, reg) => datosHojaPrincipal_(datosLibro_(), fin, reg));
}

// Solo las series: repara las «no encontrada», revisa estados y carga capítulos.
function revisarSeries() {
  datosConCandado_("revisarSeries", (fin, reg) => {
    const libro = datosLibro_();
    const series = datosSeries_(libro, fin, reg);
    if (series) datosCapitulos_(libro, series, fin, reg);
  });
}

// Solo la pestaña «actores».
function completarFilmografias() {
  datosConCandado_("completarFilmografias", (fin, reg) => datosFilmografias_(datosLibro_(), fin, reg));
}

// Ejecútala UNA vez: ponerDatosAlDia correrá sola cada hora (sin duplicarse).
function crearDisparadoresDatos() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === "ponerDatosAlDia") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("ponerDatosAlDia").timeBased().everyHours(1).create();
  Logger.log("Listo: ponerDatosAlDia correrá sola cada hora. Solo trabaja si hay algo pendiente " +
    "(películas nuevas, series por revisar una vez al día o filmografías viejas).");
  Logger.log("Para empezar ahora mismo, ejecuta ponerDatosAlDia.");
}

// Por si quieres apagar la actualización automática.
function quitarDisparadoresDatos() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === "ponerDatosAlDia") { ScriptApp.deleteTrigger(t); n++; }
  });
  Logger.log(n ? "Se quitó la actualización automática." : "No había actualización automática.");
}

// Revisa la llave, muestra lo que escribiría con una película y una serie de
// prueba, y cuenta lo pendiente. No escribe nada en la hoja.
function probarDatos() {
  const props = PropertiesService.getScriptProperties();
  Logger.log("TMDB_TOKEN: " + (props.getProperty("TMDB_TOKEN") ? "sí está." : "FALTA. Agrégala en Configuración del proyecto → Propiedades del script."));
  const r = datosTmdb_([
    "/movie/550?language=es-MX&include_image_language=es,en,null&append_to_response=images,watch/providers,keywords,release_dates",
    "/tv/1396?language=es-MX"
  ]);
  if (r[0].json) {
    const d = r[0].json;
    Logger.log("Película de prueba «" + d.title + "»: " + JSON.stringify(datosValoresTmdb_(d, false, d.title), null, 2));
  } else {
    Logger.log("TMDB respondió " + r[0].codigo + " con la película de prueba.");
  }
  if (r[1].json) {
    const s = r[1].json;
    Logger.log("Serie de prueba «" + s.name + "»: " + datosEstadoSerie_(s.status) + ", " + s.number_of_seasons + " temporadas.");
  }

  const libro = datosLibro_();
  const hoy = datosHoy_();
  const principal = libro.getSheets()[0];
  const encP = datosEncabezados_(principal);
  const n = principal.getLastRow() - 1;
  if (n > 0) {
    const col = nombre => encP.indexOf(nombre) === -1 ? null : principal.getRange(2, encP.indexOf(nombre) + 1, n, 1).getValues();
    const ids = col("tmdb_id") || [], rev = col("tmdb_revision");
    let sinDatos = 0, manuales = 0;
    ids.forEach((v, i) => {
      const id = String(v[0]).trim();
      if (/^\d+$/.test(id) && !(rev && datosFechaISO_(rev[i][0]))) sinDatos++;
      if (/^manual$/i.test(id)) manuales++;
    });
    Logger.log("Hoja principal: " + sinDatos + " títulos sin datos de TMDB todavía y " + manuales + " con tmdb_id «manual».");
  }
  const hs = libro.getSheetByName("series");
  if (hs && hs.getLastRow() > 1) {
    const encS = datosEncabezados_(hs);
    const datos = hs.getRange(2, 1, hs.getLastRow() - 1, encS.length).getValues();
    const cTit = encS.indexOf("titulo"), cId = encS.indexOf("tmdb_id"), cRev = encS.indexOf("revisada");
    const sinId = datos.filter(f => String(f[cTit]).trim() && !/^\d+$/.test(String(f[cId]).trim())).length;
    const porRevisar = datos.filter(f => /^\d+$/.test(String(f[cId]).trim()) && (cRev === -1 || datosFechaISO_(f[cRev]) !== hoy)).length;
    Logger.log("Series: " + datos.length + " en total, " + sinId + " sin número de TMDB y " + porRevisar + " por revisar hoy.");
  }
  const ultima = props.getProperty("DATOS_TMDB_ULTIMA");
  if (ultima) Logger.log("Última vuelta: " + ultima);
  const activos = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "ponerDatosAlDia").length;
  Logger.log(activos ? "La actualización automática está activa." : "La actualización automática NO está activa: ejecuta crearDisparadoresDatos.");
}

/* ---------------------------------------------------------------------
   1. Hoja principal
   --------------------------------------------------------------------- */

function datosHojaPrincipal_(libro, fin, reg) {
  const hoja = libro.getSheets()[0];
  const enc = datosColumnas_(hoja, DATOS_TMDB.COLUMNAS_PRINCIPAL, DATOS_TMDB.COLUMNAS_PRINCIPAL);
  const n = hoja.getLastRow() - 1;
  if (n < 1) return;
  const leer = ["titulo", "tipo", "año", "tmdb_id"].concat(DATOS_TMDB.COLUMNAS_PRINCIPAL);
  if (leer.slice(0, 4).some(nombre => enc.indexOf(nombre) === -1)) {
    reg.principal = "faltan columnas básicas (titulo, tipo, año o tmdb_id)";
    return;
  }
  const col = {};
  leer.forEach(nombre => { col[nombre] = hoja.getRange(2, enc.indexOf(nombre) + 1, n, 1).getValues().map(r => r[0]); });
  const texto = (nombre, i) => String(col[nombre][i] === null || col[nombre][i] === undefined ? "" : col[nombre][i]).trim();
  const hoy = datosHoy_();

  const pendientes = [];
  for (let i = 0; i < n; i++) {
    const titulo = texto("titulo", i);
    if (!titulo) continue;
    if (/^(a mano|manual|no tocar)$/i.test(texto("tmdb_revision", i))) continue;
    const revisada = datosFechaISO_(col.tmdb_revision[i]);
    if (revisada && datosDias_(revisada, hoy) < DATOS_TMDB.REVISAR_CADA_DIAS) continue;
    const id = texto("tmdb_id", i);
    const base = { i: i, fila: i + 2, titulo: titulo, esSerie: /serie/i.test(texto("tipo", i)), anio: Number(texto("año", i).slice(0, 4)) || 0, revisada: revisada };
    if (/^\d+$/.test(id)) pendientes.push(Object.assign(base, { id: Number(id) }));
    else if (DATOS_TMDB.BUSCAR_IDS_MANUALES && /^manual$/i.test(id)) pendientes.push(Object.assign(base, { id: 0 }));
  }
  // Primero las que nunca se han llenado, luego las más viejas
  pendientes.sort((a, b) => a.revisada.localeCompare(b.revisada));

  let llenas = 0, sinCambio = 0, encontradas = 0, noEncontradas = 0, errores = 0;
  const ids = [];
  for (let k = 0; k < pendientes.length && Date.now() < fin; k += 40) {
    const grupo = pendientes.slice(k, k + 40);
    const cambios = [];

    // a) Filas «manual»: busca su número de TMDB
    const buscar = grupo.filter(p => !p.id);
    if (buscar.length) {
      datosBuscarIds_(buscar);
      buscar.forEach(p => {
        if (p.id) {
          encontradas++;
          ids.push(p.titulo + " → " + p.id);
          cambios.push({ fila: p.fila, clave: p.titulo, valores: { tmdb_id: p.id } });
        } else if (p.error) {
          errores++;
        } else {
          noEncontradas++;
          cambios.push({ fila: p.fila, clave: p.titulo, valores: { tmdb_revision: hoy } });
        }
      });
    }

    // b) Datos de TMDB de las que ya tienen número
    const conId = grupo.filter(p => p.id);
    const resp = datosTmdb_(conId.map(p => (p.esSerie ? "/tv/" : "/movie/") + p.id +
      "?language=es-MX&include_image_language=es,en,null&append_to_response=images,watch/providers,keywords," +
      (p.esSerie ? "content_ratings" : "release_dates")));
    conId.forEach((p, j) => {
      const r = resp[j];
      if (r.codigo === 404) {
        // El número no existe en TMDB: se vuelve a intentar en 30 días
        cambios.push({ fila: p.fila, clave: p.titulo, valores: { tmdb_revision: hoy } });
        errores++;
        return;
      }
      if (!r.json) { errores++; return; }
      const nuevos = datosValoresTmdb_(r.json, p.esSerie, p.titulo);
      const actual = nombre => texto(nombre, p.i);
      const vacio = nombre => !actual(nombre) || actual(nombre) === "-";
      const v = {};
      if (vacio("fondo") && nuevos.fondo) v.fondo = nuevos.fondo;
      if (vacio("logo") && nuevos.logo) v.logo = nuevos.logo;
      if (vacio("clasificacion") && nuevos.clasificacion) v.clasificacion = nuevos.clasificacion;
      if (vacio("etiquetas") && nuevos.etiquetas) v.etiquetas = nuevos.etiquetas;
      const aMano = !p.revisada && (actual("donde_ver") || actual("donde_ver_link") || actual("calificacion_tmdb"));
      if (aMano) {
        // Ya habías escrito algo antes de este script: solo se llena lo vacío y no se vuelve a tocar
        if (vacio("donde_ver") && nuevos.donde_ver) v.donde_ver = nuevos.donde_ver;
        if (vacio("donde_ver_link") && nuevos.donde_ver_link) v.donde_ver_link = nuevos.donde_ver_link;
        if (vacio("calificacion_tmdb") && nuevos.calificacion_tmdb) v.calificacion_tmdb = nuevos.calificacion_tmdb;
        v.tmdb_revision = "a mano";
      } else {
        ["donde_ver", "donde_ver_link", "calificacion_tmdb"].forEach(nombre => {
          if (nuevos[nombre] !== actual(nombre)) v[nombre] = nuevos[nombre];
        });
        v.tmdb_revision = hoy;
      }
      if (Object.keys(v).length > 1) llenas++; else sinCambio++;
      cambios.push({ fila: p.fila, clave: p.titulo, valores: v });
    });
    datosEscribir_(hoja, enc, cambios, "titulo");
  }

  const faltan = pendientes.length - llenas - sinCambio - noEncontradas - errores;
  reg.principal = llenas + " títulos con datos nuevos, " + sinCambio + " sin cambios" +
    (encontradas ? ", " + encontradas + " números de TMDB encontrados" : "") +
    (noEncontradas ? ", " + noEncontradas + " «manual» sin coincidencia única" : "") +
    (errores ? ", " + errores + " con error (se reintentan)" : "") +
    (faltan > 0 ? ". Faltan " + faltan + " para la siguiente vuelta" : "");
  if (ids.length) reg.idsEncontrados = ids.slice(0, 40);
}

// Fondo, logo, dónde verla, calificación y clasificación a partir de la respuesta de TMDB
function datosValoresTmdb_(d, esSerie, tituloHoja) {
  const donde = datosDondeVer_(d);
  const votos = Number(d.vote_count) || 0;
  return {
    fondo: datosElegirFondo_(d),
    logo: datosElegirLogo_(d, tituloHoja),
    donde_ver: donde.lista,
    donde_ver_link: donde.link,
    calificacion_tmdb: votos >= DATOS_TMDB.VOTOS_MINIMOS && Number(d.vote_average) > 0
      ? (Math.round(Number(d.vote_average) * 10) / 10).toFixed(1) : "",
    clasificacion: datosClasificacion_(d, esSerie),
    etiquetas: datosEtiquetas_(d)
  };
}

// Palabras clave de TMDB (en inglés, como las da TMDB; hasta 15): la app las usa para el tono
function datosEtiquetas_(d) {
  const k = d.keywords || {};
  return (k.keywords || k.results || []).map(x => String(x.name || "").trim().toLowerCase()).filter(Boolean).slice(0, 15).join(", ");
}

// Fondo: de preferencia una imagen sin texto, la mejor votada; si no hay, la principal
function datosElegirFondo_(d) {
  const sinTexto = ((d.images && d.images.backdrops) || []).filter(x => x.file_path && !x.iso_639_1);
  sinTexto.sort((a, b) => ((b.vote_average || 0) - (a.vote_average || 0)) || ((b.vote_count || 0) - (a.vote_count || 0)));
  const ruta = sinTexto.length ? sinTexto[0].file_path : d.backdrop_path;
  return ruta ? DATOS_TMDB.IMG + "w1280" + ruta : "";
}

// Logo del título: en español; en inglés solo si en tu hoja el título es el original
// (así el logo dice lo mismo que el título que ves en la app)
function datosElegirLogo_(d, tituloHoja) {
  const original = datosNorm_(d.original_title || d.original_name || "");
  const mismoTitulo = original && original === datosNorm_(tituloHoja);
  const lista = ((d.images && d.images.logos) || []).filter(x =>
    x.file_path && (x.iso_639_1 === "es" || (mismoTitulo && (x.iso_639_1 === "en" || !x.iso_639_1))));
  if (!lista.length) return "";
  const idioma = x => x.iso_639_1 === "es" ? 0 : x.iso_639_1 === "en" ? 1 : 2;
  const svg = x => /\.svg$/i.test(x.file_path) ? 1 : 0;
  lista.sort((a, b) => (idioma(a) - idioma(b)) || (svg(a) - svg(b)) || ((b.vote_average || 0) - (a.vote_average || 0)));
  // TMDB entrega en PNG cualquier logo SVG si se le cambia la extensión
  return DATOS_TMDB.IMG + "w500" + lista[0].file_path.replace(/\.svg$/i, ".png");
}

// Plataformas de suscripción o gratis en México (sin renta ni compra), sin repetir
function datosDondeVer_(d) {
  const todo = d["watch/providers"] && d["watch/providers"].results && d["watch/providers"].results[DATOS_TMDB.PAIS];
  if (!todo) return { lista: "", link: "" };
  const opciones = [].concat(todo.flatrate || [], todo.free || [], todo.ads || []);
  opciones.sort((a, b) => (a.display_priority || 99) - (b.display_priority || 99));
  const nombres = [];
  opciones.forEach(o => {
    const nombre = datosNombrePlataforma_(o.provider_name);
    if (nombre && nombres.indexOf(nombre) === -1) nombres.push(nombre);
  });
  return { lista: nombres.slice(0, 6).join(", "), link: /^https:\/\//.test(todo.link || "") ? todo.link : "" };
}

// «Max Amazon Channel» → «Max», «Netflix basic with Ads» → «Netflix»
function datosNombrePlataforma_(nombre) {
  return String(nombre || "")
    .replace(/\s+(Amazon|Apple TV|Roku Premium)\s+Channel$/i, "")
    .replace(/\s+(basic|standard)?\s*with ads$/i, "")
    .replace(/^Amazon Prime Video$/i, "Prime Video")
    .trim();
}

// Clasificación de México (A, B, B15, C…); si no hay, la de Estados Unidos
function datosClasificacion_(d, esSerie) {
  const ordenTipo = { 3: 0, 2: 1, 1: 2, 4: 3, 5: 4, 6: 5 };   // cine primero, luego digital, físico y TV
  const dePais = pais => {
    if (esSerie) {
      const r = ((d.content_ratings && d.content_ratings.results) || []).filter(x => x.iso_3166_1 === pais)[0];
      return r ? String(r.rating || "").trim() : "";
    }
    const r = ((d.release_dates && d.release_dates.results) || []).filter(x => x.iso_3166_1 === pais)[0];
    const fechas = ((r && r.release_dates) || []).filter(x => String(x.certification || "").trim());
    fechas.sort((a, b) => (ordenTipo[a.type] === undefined ? 9 : ordenTipo[a.type]) - (ordenTipo[b.type] === undefined ? 9 : ordenTipo[b.type]));
    return fechas.length ? String(fechas[0].certification).trim() : "";
  };
  const mx = dePais(DATOS_TMDB.PAIS).toUpperCase().replace(/^B\s*-?\s*15$/, "B15");
  return mx || dePais("US").toUpperCase();
}

// Busca el número de TMDB de filas «manual»: título exacto y año (±1), una sola coincidencia
function datosBuscarIds_(lista) {
  const ruta = (p, conAnio) => "/search/" + (p.esSerie ? "tv" : "movie") + "?language=es-MX&query=" + encodeURIComponent(p.titulo) +
    (conAnio && p.anio ? "&" + (p.esSerie ? "first_air_date_year" : "year") + "=" + p.anio : "");
  const elegir = (p, json) => {
    const buscado = datosNorm_(p.titulo);
    const iguales = ((json && json.results) || []).filter(x => {
      const nombres = p.esSerie ? [x.name, x.original_name] : [x.title, x.original_title];
      if (!nombres.some(t => datosNorm_(t) === buscado)) return false;
      const anio = Number(String((p.esSerie ? x.first_air_date : x.release_date) || "").slice(0, 4));
      return !p.anio || !anio || Math.abs(anio - p.anio) <= 1;
    });
    return iguales.length === 1 ? iguales[0].id : 0;
  };
  const primera = datosTmdb_(lista.map(p => ruta(p, true)));
  const otraVez = [];
  lista.forEach((p, j) => {
    if (!primera[j].json) { p.error = true; return; }
    p.id = elegir(p, primera[j].json);
    if (!p.id && p.anio) otraVez.push(p);
  });
  if (!otraVez.length) return;
  const segunda = datosTmdb_(otraVez.map(p => ruta(p, false)));
  otraVez.forEach((p, j) => {
    if (!segunda[j].json) { p.error = true; return; }
    p.id = elegir(p, segunda[j].json);
  });
}

/* ---------------------------------------------------------------------
   2. Series
   --------------------------------------------------------------------- */

// Repara las «no encontrada» y revisa (una vez al día) estado, temporadas y próximo capítulo.
// Devuelve lo que necesita datosCapitulos_.
function datosSeries_(libro, fin, reg) {
  const hs = libro.getSheetByName("series");
  if (!hs || hs.getLastRow() < 2) { reg.series = "no hay pestaña «series» con datos"; return null; }
  const enc = datosColumnas_(hs, DATOS_TMDB.COLUMNAS_SERIES, DATOS_TMDB.COLUMNAS_SERIES);
  const datos = hs.getRange(1, 1, hs.getLastRow(), enc.length).getValues();
  const c = nombre => enc.indexOf(nombre);
  if (["titulo", "tmdb_id", "estado_carga", "temporadas"].some(nombre => c(nombre) === -1)) {
    reg.series = "a la pestaña «series» le faltan columnas (titulo, tmdb_id, estado_carga o temporadas)";
    return null;
  }
  const hoy = datosHoy_();
  const texto = (f, nombre) => String(f[c(nombre)] === null || f[c(nombre)] === undefined ? "" : f[c(nombre)]).trim();

  // Búsquedas alternas de la lista de Código.gs («The Office (US)» → «The Office»)
  const alternas = {};
  if (typeof SERIES_CATALOGO !== "undefined") {
    SERIES_CATALOGO.forEach(e => { if (e[2]) alternas[datosNorm_(e[0])] = e[2]; });
  }

  const reparar = [], revisar = [];
  for (let i = 1; i < datos.length; i++) {
    const f = datos[i];
    const titulo = texto(f, "titulo");
    if (!titulo) continue;
    const estado = texto(f, "estado_carga");
    if (/^revisar/i.test(estado)) continue;   // nombre distinto en TMDB: lo decides tú
    const revisada = datosFechaISO_(f[c("revisada")]);
    if (/^\d+$/.test(texto(f, "tmdb_id"))) {
      if (revisada !== hoy) revisar.push({ i: i, titulo: titulo, id: Number(texto(f, "tmdb_id")) });
    } else if (!revisada || datosDias_(revisada, hoy) >= DATOS_TMDB.REINTENTAR_DIAS) {
      reparar.push({ i: i, titulo: titulo, busqueda: alternas[datosNorm_(titulo)] || titulo });
    }
  }

  const detalles = {};
  let reparadas = 0, paraRevisar = 0, sinCoincidencia = 0, revisadas = 0, nuevasTemporadas = 0, errores = 0;

  // a) Series que quedaron «no encontrada»: se vuelven a buscar (si fue un error al conectarse con TMDB, aquí se recuperan)
  for (let k = 0; k < reparar.length && Date.now() < fin; k += 24) {
    const grupo = reparar.slice(k, k + 24);
    const cambios = [];
    const busquedas = datosTmdb_(grupo.map(s => "/search/tv?language=es-MX&query=" + encodeURIComponent(s.busqueda)));
    const elegidas = [];
    grupo.forEach((s, j) => {
      const r = busquedas[j];
      if (!r.json) { errores++; return; }
      const resultados = r.json.results || [];
      if (!resultados.length) {
        sinCoincidencia++;
        cambios.push({ fila: s.i + 1, clave: s.titulo, valores: { tmdb_id: "no encontrado", estado_carga: "no encontrada", revisada: hoy } });
        return;
      }
      const buscado = datosNorm_(s.busqueda);
      const exacta = resultados.filter(x => datosNorm_(x.name) === buscado || datosNorm_(x.original_name) === buscado)[0];
      elegidas.push({ s: s, id: (exacta || resultados[0]).id, exacta: !!exacta });
    });
    const fichas = datosTmdb_(elegidas.map(e => "/tv/" + e.id + "?language=es-MX"));
    elegidas.forEach((e, j) => {
      const d = fichas[j].json;
      if (!d) { errores++; return; }
      const f = datos[e.s.i];
      const v = datosValoresSerie_(d, hoy);
      v.genero = (d.genres || []).map(g => g.name).join(", ");
      v["año"] = String(d.first_air_date || "").slice(0, 4);
      v.tipo = "Serie";
      v.sinopsis = d.overview || "";
      v.portada = d.poster_path ? DATOS_TMDB.IMG + "w500" + d.poster_path : "";
      v.tmdb_id = d.id;
      v.estado_carga = e.exacta ? "serie ok" : "revisar: TMDB dice «" + d.name + "»";
      if (e.exacta) { reparadas++; detalles[d.id] = d; } else paraRevisar++;
      Object.keys(v).forEach(nombre => { if (c(nombre) !== -1) f[c(nombre)] = v[nombre]; });
      cambios.push({ fila: e.s.i + 1, clave: e.s.titulo, valores: datosSoloExistentes_(v, enc) });
    });
    datosEscribir_(hs, enc, cambios, "titulo");
  }

  // b) Revisión diaria: estado, temporadas y próximo capítulo
  for (let k = 0; k < revisar.length && Date.now() < fin; k += 40) {
    const grupo = revisar.slice(k, k + 40);
    const cambios = [];
    const fichas = datosTmdb_(grupo.map(s => "/tv/" + s.id + "?language=es-MX"));
    grupo.forEach((s, j) => {
      const r = fichas[j];
      const f = datos[s.i];
      if (r.codigo === 404) {
        errores++;
        cambios.push({ fila: s.i + 1, clave: s.titulo, valores: { revisada: hoy } });
        return;
      }
      if (!r.json) { errores++; return; }
      const d = r.json;
      detalles[d.id] = d;
      const v = datosValoresSerie_(d, hoy);
      const antes = Number(texto(f, "temporadas")) || 0;
      // Temporada nueva: los capítulos se cargan desde la siguiente (también lo entiende cargarEpisodios)
      if (v.temporadas > antes && antes > 0 && texto(f, "estado_carga") === "episodios ok") {
        v.estado_carga = "temporada " + antes + " de " + v.temporadas;
        nuevasTemporadas++;
      }
      if (!texto(f, "sinopsis") && d.overview) v.sinopsis = d.overview;
      if (!texto(f, "portada") && d.poster_path) v.portada = DATOS_TMDB.IMG + "w500" + d.poster_path;
      Object.keys(v).forEach(nombre => { if (c(nombre) !== -1) f[c(nombre)] = v[nombre]; });
      cambios.push({ fila: s.i + 1, clave: s.titulo, valores: datosSoloExistentes_(v, enc) });
      revisadas++;
    });
    datosEscribir_(hs, enc, cambios, "titulo");
  }

  const partes = [];
  if (reparadas) partes.push(reparadas + " series recuperadas");
  if (paraRevisar) partes.push(paraRevisar + " con nombre distinto en TMDB (dicen «revisar»)");
  if (sinCoincidencia) partes.push(sinCoincidencia + " sin coincidencia");
  if (revisadas) partes.push(revisadas + " revisadas hoy");
  if (nuevasTemporadas) partes.push(nuevasTemporadas + " con temporada nueva");
  if (errores) partes.push(errores + " con error (se reintentan)");
  const faltan = reparar.length + revisar.length - reparadas - paraRevisar - sinCoincidencia - revisadas - errores;
  if (faltan > 0) partes.push("faltan " + faltan + " para la siguiente vuelta");
  reg.series = partes.length ? partes.join(", ") : "todo al día";
  return { hoja: hs, enc: enc, datos: datos, detalles: detalles };
}

// Columnas de estado de una serie a partir de /tv/{id}
function datosValoresSerie_(d, hoy) {
  const prox = d.next_episode_to_air;
  const ultimo = d.last_episode_to_air;
  return {
    temporadas: Number(d.number_of_seasons) || 0,
    episodios_total: Number(d.number_of_episodes) || 0,
    estado_serie: datosEstadoSerie_(d.status),
    proximo_episodio: prox && prox.air_date ? prox.air_date : "",
    proximo_episodio_info: datosInfoCapitulo_(prox),
    ultimo_episodio: ultimo && ultimo.air_date ? ultimo.air_date : "",
    ultimo_episodio_info: datosInfoCapitulo_(ultimo),
    revisada: hoy
  };
}

// «T3 E1 · Nombre» (sin nombres genéricos como «Episodio 1»); la app lo lee así
function datosInfoCapitulo_(e) {
  if (!e || !e.season_number) return "";
  let info = "T" + e.season_number + " E" + e.episode_number;
  const nombre = String(e.name || "").trim();
  if (nombre && !/^(episodio|episode|cap[ií]tulo)\s*\d+$/i.test(nombre)) info += " · " + nombre;
  return info;
}

function datosEstadoSerie_(estado) {
  return DATOS_TMDB.ESTADOS_SERIE[estado] || String(estado || "");
}

// Carga los capítulos que falten (y refresca la temporada en curso de las series en emisión).
// No repite capítulos: compara por tmdb_episodio_id.
function datosCapitulos_(libro, series, fin, reg) {
  const he = libro.getSheetByName("episodios");
  if (!he) { reg.capitulos = "no hay pestaña «episodios» (ejecuta prepararPestanasSeries)"; return; }
  const encS = series.enc, datos = series.datos;
  const c = nombre => encS.indexOf(nombre);
  const texto = (f, nombre) => String(f[c(nombre)] === null || f[c(nombre)] === undefined ? "" : f[c(nombre)]).trim();

  // Temporadas por cargar, en orden; y la temporada en curso de las series en emisión revisadas hoy
  const tareas = [];
  for (let i = 1; i < datos.length; i++) {
    const f = datos[i];
    const id = Number(texto(f, "tmdb_id"));
    const estado = texto(f, "estado_carga");
    if (!id || /^(revisar|no encontrad)/i.test(estado)) continue;
    const titulo = texto(f, "titulo");
    const total = Number(texto(f, "temporadas")) || 0;
    if (estado === "episodios ok") {
      const d = series.detalles[id];
      if (!d || !/^(Returning Series|In Production)$/.test(d.status)) continue;
      const enCurso = {};
      [d.last_episode_to_air, d.next_episode_to_air].forEach(e => { if (e && e.season_number > 0) enCurso[e.season_number] = true; });
      Object.keys(enCurso).forEach(t => tareas.push({ i: i, titulo: titulo, id: id, t: Number(t), total: total, refresco: true }));
    } else {
      const m = estado.match(/temporada (\d+) de/);
      for (let t = m ? Number(m[1]) + 1 : 1; t <= total; t++) tareas.push({ i: i, titulo: titulo, id: id, t: t, total: total });
    }
  }

  if (!tareas.length) { reg.capitulos = "todo al día"; return; }

  // Lo que ya está en «episodios»
  const porId = {};
  const nE = he.getLastRow();
  if (nE > 1) {
    he.getRange(2, 1, nE - 1, 9).getValues().forEach((r, k) => {
      if (r[7]) porId[String(r[7])] = { fila: k + 2, titulo: String(r[4]), estreno: datosFechaISO_(r[5]) || String(r[5]), sinopsis: String(r[6]) };
    });
  } else if (nE === 0) {
    he.getRange(1, 1, 1, 9).setValues([["serie", "tmdb_serie_id", "temporada", "episodio", "titulo", "estreno", "sinopsis", "tmdb_episodio_id", "vista"]]);
  }

  let nuevos = 0, actualizados = 0, completas = 0, temporadas = 0;
  const fallo = {}, ultimaOk = {};
  let k = 0;
  for (; k < tareas.length && Date.now() < fin; k += DATOS_TMDB.LOTE) {
    const lote = tareas.slice(k, k + DATOS_TMDB.LOTE).filter(t => !fallo[t.i]);
    const resp = datosTmdb_(lote.map(t => "/tv/" + t.id + "/season/" + t.t + "?language=es-MX"));
    const filasNuevas = [], cambiosFilas = [];
    lote.forEach((t, j) => {
      if (fallo[t.i]) return;
      const r = resp[j];
      if (r.codigo !== 404) {   // 404: esa temporada no existe en TMDB y se salta
        if (!r.json || !r.json.episodes) { fallo[t.i] = true; return; }
        r.json.episodes.forEach(e => {
          const fila = [t.titulo, t.id, t.t, e.episode_number, e.name || "", e.air_date || "",
            String(e.overview || "").slice(0, 280), e.id, ""];
          const previo = porId[String(e.id)];
          if (!previo) {
            filasNuevas.push(fila);
            porId[String(e.id)] = { fila: 0, titulo: fila[4], estreno: fila[5], sinopsis: fila[6] };
            nuevos++;
          } else if (previo.fila && (previo.titulo !== fila[4] || previo.estreno !== fila[5] || (fila[6] && previo.sinopsis !== fila[6]))) {
            cambiosFilas.push({ fila: previo.fila, valores: [fila[4], fila[5], fila[6] || previo.sinopsis] });
            Object.assign(previo, { titulo: fila[4], estreno: fila[5], sinopsis: fila[6] || previo.sinopsis });
            actualizados++;
          }
        });
      }
      temporadas++;
      if (!t.refresco) ultimaOk[t.i] = t;
    });

    if (filasNuevas.length) {
      const desde = he.getLastRow() + 1;
      const falta = desde + filasNuevas.length - 1 - he.getMaxRows();
      if (falta > 0) he.insertRowsAfter(he.getMaxRows(), falta + 500);
      he.getRange(desde, 6, filasNuevas.length, 1).setNumberFormat("@");   // la fecha queda como 2026-12-06
      he.getRange(desde, 1, filasNuevas.length, 9).setValues(filasNuevas);
      filasNuevas.forEach((fila, j) => { porId[String(fila[7])].fila = desde + j; });
    }
    cambiosFilas.forEach(x => {
      he.getRange(x.fila, 6, 1, 1).setNumberFormat("@");
      he.getRange(x.fila, 5, 1, 3).setValues([x.valores]);
    });

    // Avance de cada serie en «estado_carga» (igual que cargarEpisodios)
    const cambios = [];
    Object.keys(ultimaOk).forEach(i => {
      const t = ultimaOk[i];
      const estado = t.t >= t.total ? "episodios ok" : "temporada " + t.t + " de " + t.total;
      if (estado === "episodios ok") completas++;
      datos[t.i][c("estado_carga")] = estado;
      cambios.push({ fila: t.i + 1, clave: t.titulo, valores: { estado_carga: estado } });
      delete ultimaOk[i];
    });
    datosEscribir_(series.hoja, encS, cambios, "titulo");
  }

  const faltan = tareas.length - Math.min(k, tareas.length);
  reg.capitulos = tareas.length
    ? nuevos + " capítulos nuevos, " + actualizados + " actualizados, " + temporadas + " temporadas revisadas, " +
      completas + " series completas" + (faltan > 0 ? ". Faltan " + faltan + " temporadas para la siguiente vuelta" : "")
    : "todo al día";
}

/* ---------------------------------------------------------------------
   3. Filmografías (pestaña «actores»)
   --------------------------------------------------------------------- */

function datosFilmografias_(libro, fin, reg) {
  const props = PropertiesService.getScriptProperties();
  const hoy = datosHoy_();
  if (props.getProperty("DATOS_TMDB_ACTORES_DIA") === hoy) { reg.actores = "todo al día (revisado hoy)"; return; }
  const hoja = libro.getSheets()[0];
  const enc = datosEncabezados_(hoja);
  const n = hoja.getLastRow() - 1;
  const cInfo = enc.indexOf("actores_info"), cRep = enc.indexOf("reparto"), cTit = enc.indexOf("titulo");
  if (n < 1 || cInfo === -1 || cTit === -1) { reg.actores = "falta la columna actores_info (ejecuta completarActoresInfo)"; return; }
  const info = hoja.getRange(2, cInfo + 1, n, 1).getValues();
  const titulos = hoja.getRange(2, cTit + 1, n, 1).getValues();
  const repartos = cRep === -1 ? null : hoja.getRange(2, cRep + 1, n, 1).getValues();

  // Personas de tu catálogo: cuántos títulos tienen y si son protagonistas (primeros de «reparto»)
  const personas = {};
  info.forEach((r, k) => {
    if (!String(titulos[k][0]).trim()) return;
    let j = null;
    try { j = JSON.parse(String(r[0] || "")); } catch (e) { return; }
    if (!j || typeof j !== "object") return;
    const principales = repartos ? String(repartos[k][0] || "").split(",").map(x => datosNorm_(x)).filter(Boolean).slice(0, 4) : [];
    Object.keys(j).forEach(nombre => {
      const id = Number(j[nombre] && j[nombre].id);
      if (!id) return;
      const p = personas[id] || (personas[id] = { id: id, nombre: nombre, conteo: 0, protagonista: false });
      p.conteo++;
      if (principales.indexOf(datosNorm_(nombre)) !== -1) p.protagonista = true;
    });
  });
  const elegidas = Object.keys(personas).map(id => personas[id])
    .filter(p => p.conteo >= 2 || p.protagonista)
    .sort((a, b) => (b.conteo - a.conteo) || (Number(b.protagonista) - Number(a.protagonista)) || a.nombre.localeCompare(b.nombre))
    .slice(0, DATOS_TMDB.MAX_ACTORES);
  if (!elegidas.length) { reg.actores = "no hay actores con número de TMDB en actores_info"; return; }

  let ha = libro.getSheetByName("actores");
  if (!ha) ha = libro.insertSheet("actores");
  const encA = datosColumnas_(ha, DATOS_TMDB.COLUMNAS_ACTORES, ["filmografia", "actualizado"]);
  if (ha.getFrozenRows() < 1) ha.setFrozenRows(1);
  const cA = nombre => encA.indexOf(nombre);
  const existentes = {};
  const nA = ha.getLastRow();
  if (nA > 1) {
    ha.getRange(2, 1, nA - 1, encA.length).getValues().forEach((r, k) => {
      const id = String(r[cA("tmdb_persona")]).trim();
      if (id) existentes[id] = { fila: k + 2, conteo: Number(r[cA("conteo")]) || 0, actualizado: datosFechaISO_(r[cA("actualizado")]) };
    });
  }

  // Conteos que cambiaron (sin pedir nada a TMDB)
  const cambios = [];
  elegidas.forEach(p => {
    const e = existentes[String(p.id)];
    if (e && e.conteo !== p.conteo) cambios.push({ fila: e.fila, clave: String(p.id), valores: { conteo: p.conteo } });
  });
  datosEscribir_(ha, encA, cambios, "tmdb_persona");

  const pendientes = elegidas.filter(p => {
    const e = existentes[String(p.id)];
    return !e || !e.actualizado || datosDias_(e.actualizado, hoy) >= DATOS_TMDB.FILMOGRAFIA_CADA_DIAS;
  });
  let hechas = 0, errores = 0;
  for (let k = 0; k < pendientes.length && Date.now() < fin; k += 40) {
    const grupo = pendientes.slice(k, k + 40);
    const resp = datosTmdb_(grupo.map(p => "/person/" + p.id + "/combined_credits?language=es-MX"));
    const nuevas = [], cambiosG = [];
    grupo.forEach((p, j) => {
      // 404: TMDB ya no tiene a esa persona; queda sin filmografía y se reintenta en 60 días
      if (!resp[j].json && resp[j].codigo !== 404) { errores++; return; }
      const filmografia = resp[j].json ? datosFilmografia_(resp[j].json) : [];
      const valores = { tmdb_persona: p.id, nombre: p.nombre, conteo: p.conteo, filmografia: JSON.stringify(filmografia), actualizado: hoy };
      const e = existentes[String(p.id)];
      if (e) cambiosG.push({ fila: e.fila, clave: String(p.id), valores: valores });
      else nuevas.push(encA.map(nombre => (nombre in valores ? valores[nombre] : "")));
      hechas++;
    });
    datosEscribir_(ha, encA, cambiosG, "tmdb_persona");
    if (nuevas.length) {
      const desde = ha.getLastRow() + 1;
      const falta = desde + nuevas.length - 1 - ha.getMaxRows();
      if (falta > 0) ha.insertRowsAfter(ha.getMaxRows(), falta + 100);
      ha.getRange(desde, 1, nuevas.length, encA.length).setValues(nuevas);
      nuevas.forEach((fila, j) => { existentes[String(fila[cA("tmdb_persona")])] = { fila: desde + j, conteo: fila[cA("conteo")], actualizado: hoy }; });
    }
  }
  const faltan = pendientes.length - hechas - errores;
  if (faltan <= 0 && !errores) props.setProperty("DATOS_TMDB_ACTORES_DIA", hoy);
  reg.actores = pendientes.length
    ? hechas + " filmografías listas" + (errores ? ", " + errores + " con error" : "") + (faltan > 0 ? ". Faltan " + faltan + " para la siguiente vuelta" : "")
    : "todo al día (" + elegidas.length + " actores)";
}

// Lo más conocido de cada actor (por votos en TMDB), sin apariciones como sí mismo,
// programas de entrevistas, noticias, realities ni participaciones de uno o dos capítulos.
// Formato compacto: i = id, m = «p» película o «s» serie, t = título, a = año, o = título original, p = póster
function datosFilmografia_(cc) {
  const vistos = {};
  const lista = [];
  ((cc && cc.cast) || []).forEach(x => {
    const esSerie = x.media_type === "tv";
    if (!esSerie && x.media_type !== "movie") return;
    if (/\b(self|himself|herself|themselves|narrator)\b|archive footage|uncredited/i.test(String(x.character || ""))) return;
    if (esSerie && (x.genre_ids || []).some(g => g === 10763 || g === 10764 || g === 10767)) return;
    if (esSerie && (Number(x.episode_count) || 0) < 3) return;
    const fecha = String((esSerie ? x.first_air_date : x.release_date) || "");
    if (!fecha) return;
    const clave = (esSerie ? "s" : "p") + x.id;
    if (vistos[clave]) return;
    vistos[clave] = true;
    lista.push({ x: x, esSerie: esSerie, anio: Number(fecha.slice(0, 4)) || 0, votos: Number(x.vote_count) || 0 });
  });
  lista.sort((a, b) => (b.votos - a.votos) || (b.anio - a.anio));
  return lista.slice(0, DATOS_TMDB.TITULOS_POR_ACTOR).map(o => {
    const titulo = String((o.esSerie ? o.x.name : o.x.title) || "");
    const original = String((o.esSerie ? o.x.original_name : o.x.original_title) || "");
    const e = { i: o.x.id, m: o.esSerie ? "s" : "p", t: titulo, a: o.anio };
    if (original && datosNorm_(original) !== datosNorm_(titulo)) e.o = original;
    if (o.x.poster_path) e.p = o.x.poster_path;
    return e;
  });
}

/* ---------------------------------------------------------------------
   Utilidades
   --------------------------------------------------------------------- */

function datosLibro_() {
  return typeof HOJA_ID !== "undefined" ? SpreadsheetApp.openById(HOJA_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

// Evita dos vueltas al mismo tiempo SIN retener el candado del proyecto
// (sumarUso_ del chat lo necesita): solo lo toma un instante para marcar «en curso».
function datosConCandado_(nombre, trabajo) {
  const props = PropertiesService.getScriptProperties();
  const candado = LockService.getScriptLock();
  if (!candado.tryLock(3000)) { Logger.log("El proyecto está ocupado en este momento; la siguiente vuelta lo intenta de nuevo."); return; }
  let libre = false;
  try {
    const desde = Number(props.getProperty("DATOS_TMDB_EN_CURSO") || 0);
    libre = !desde || Date.now() - desde > 7 * 60000;
    if (libre) props.setProperty("DATOS_TMDB_EN_CURSO", String(Date.now()));
  } finally {
    candado.releaseLock();
  }
  if (!libre) { Logger.log("Ya hay otra actualización de datos en curso; esta vuelta no hace nada."); return; }

  const reg = { funcion: nombre, inicio: new Date().toISOString() };
  try {
    trabajo(Date.now() + DATOS_TMDB.LIMITE_MS, reg);
  } catch (e) {
    reg.error = String((e && e.message) || e);
    throw e;
  } finally {
    props.deleteProperty("DATOS_TMDB_EN_CURSO");
    reg.fin = new Date().toISOString();
    props.setProperty("DATOS_TMDB_ULTIMA", JSON.stringify(reg).slice(0, 8000));
    if (reg.principal) Logger.log("Hoja principal: " + reg.principal + ".");
    if (reg.idsEncontrados) Logger.log("Números de TMDB encontrados: " + reg.idsEncontrados.join(" · "));
    if (reg.series) Logger.log("Series: " + reg.series + ".");
    if (reg.actores) Logger.log("Actores: " + reg.actores + ".");
    if (reg.capitulos) Logger.log("Capítulos: " + reg.capitulos + ".");
    if (reg.error) Logger.log("Se detuvo por un error: " + reg.error);
  }
}

// Pedidos a TMDB de varios en varios, con reintentos si TMDB está saturado.
// Devuelve [{codigo, json}] en el mismo orden. Si la llave no sirve (401), se detiene todo.
function datosTmdb_(rutas) {
  if (!rutas.length) return [];
  const token = PropertiesService.getScriptProperties().getProperty("TMDB_TOKEN");
  if (!token) throw new Error("Falta TMDB_TOKEN en Propiedades del script.");
  const pedido = ruta => ({
    url: "https://api.themoviedb.org/3" + ruta,
    headers: { Authorization: "Bearer " + token, accept: "application/json" },
    muteHttpExceptions: true
  });
  const salida = new Array(rutas.length);
  for (let i = 0; i < rutas.length; i += DATOS_TMDB.LOTE) {
    let pendientes = [];
    for (let k = i; k < Math.min(i + DATOS_TMDB.LOTE, rutas.length); k++) pendientes.push(k);
    for (let intento = 0; intento < 3 && pendientes.length; intento++) {
      if (intento) Utilities.sleep(1500 * intento);
      let resp;
      try { resp = UrlFetchApp.fetchAll(pendientes.map(k => pedido(rutas[k]))); }
      catch (e) { resp = pendientes.map(() => null); }
      const otraVez = [];
      resp.forEach((r, j) => {
        const k = pendientes[j];
        const codigo = r ? r.getResponseCode() : 0;
        if (codigo === 401) throw new Error("TMDB rechazó la llave (401). Revisa TMDB_TOKEN en Propiedades del script.");
        if ((codigo === 429 || codigo >= 500 || codigo === 0) && intento < 2) { otraVez.push(k); return; }
        let json = null;
        if (codigo === 200) { try { json = JSON.parse(r.getContentText()); } catch (e) { json = null; } }
        salida[k] = { codigo: codigo, json: json };
      });
      pendientes = otraVez;
    }
    if (i + DATOS_TMDB.LOTE < rutas.length) Utilities.sleep(200);
  }
  return salida;
}

// Encabezados de la fila 1, tal cual (con huecos si los hay)
function datosEncabezados_(hoja) {
  const usadas = hoja.getLastColumn();
  return usadas ? hoja.getRange(1, 1, 1, usadas).getValues()[0].map(h => String(h).trim()) : [];
}

// Agrega al final las columnas que falten (ampliando la hoja si no caben).
// Las de «comoTexto» quedan en formato de texto: fechas como 2026-12-06 y 7.8 con punto.
function datosColumnas_(hoja, nombres, comoTexto) {
  const enc = datosEncabezados_(hoja);
  const faltan = nombres.filter(nombre => enc.indexOf(nombre) === -1);
  if (!faltan.length) return enc;
  const desde = enc.length + 1;
  const necesarias = enc.length + faltan.length;
  // Con 5 columnas de holgura: la app agrega la suya («paleta») sin salirse de la cuadrícula
  if (hoja.getMaxColumns() < necesarias) hoja.insertColumnsAfter(hoja.getMaxColumns(), necesarias + 5 - hoja.getMaxColumns());
  faltan.forEach((nombre, k) => {
    if ((comoTexto || []).indexOf(nombre) !== -1) hoja.getRange(1, desde + k, hoja.getMaxRows(), 1).setNumberFormat("@");
  });
  hoja.getRange(1, desde, 1, faltan.length).setValues([faltan]);
  return enc.concat(faltan);
}

// Escribe cambios [{fila, clave, valores: {columna: valor}}] celda por celda (en bloques de filas seguidas).
// Antes vuelve a leer la columna clave: si alguien movió o insertó filas mientras trabajaba,
// ubica cada fila por su clave; si no la encuentra (o hay dos iguales), no escribe esa fila.
function datosEscribir_(hoja, enc, cambios, columnaClave) {
  if (!cambios.length) return 0;
  const cClave = enc.indexOf(columnaClave);
  const ultima = hoja.getLastRow();
  if (cClave === -1 || ultima < 2) return 0;
  const claves = hoja.getRange(1, cClave + 1, ultima, 1).getValues().map(r => String(r[0]).trim());
  const destinos = [];
  cambios.forEach(x => {
    const clave = String(x.clave).trim();
    let fila = claves[x.fila - 1] === clave ? x.fila : 0;
    if (!fila) {
      const k = claves.indexOf(clave, 1);
      if (k > 0 && claves.indexOf(clave, k + 1) === -1) fila = k + 1;
    }
    if (fila) destinos.push({ fila: fila, valores: x.valores });
  });
  const columnas = {};
  destinos.forEach(d => Object.keys(d.valores).forEach(nombre => { columnas[nombre] = true; }));
  Object.keys(columnas).forEach(nombre => {
    const col = enc.indexOf(nombre) + 1;
    if (!col) return;
    const lista = destinos.filter(d => nombre in d.valores).sort((a, b) => a.fila - b.fila);
    let i = 0;
    while (i < lista.length) {
      let j = i;
      while (j + 1 < lista.length && lista[j + 1].fila === lista[j].fila + 1) j++;
      hoja.getRange(lista[i].fila, col, j - i + 1, 1).setValues(lista.slice(i, j + 1).map(d => [d.valores[nombre]]));
      i = j + 1;
    }
  });
  return destinos.length;
}

function datosSoloExistentes_(valores, enc) {
  const salida = {};
  Object.keys(valores).forEach(nombre => { if (enc.indexOf(nombre) !== -1) salida[nombre] = valores[nombre]; });
  return salida;
}

function datosHoy_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
}

// Fecha de una celda (texto 2026-12-06 o fecha de Sheets) → «2026-12-06»; si no es fecha, ""
function datosFechaISO_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v === null || v === undefined ? "" : v).trim());
  return m ? m[1] : "";
}

function datosDias_(desde, hasta) {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);
}

function datosNorm_(t) {
  return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
