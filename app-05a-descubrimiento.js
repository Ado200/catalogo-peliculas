/* ===== Fase 0 · Módulo «descubrimiento»: etapas de selección, ánimo, mapa, rachas, buzón, modo viaje y estrenos ===== */
/* Migrado de app-05 sin cambiar el comportamiento. Mantiene los mismos nombres globales.
   Se registra en el núcleo (app-00-nucleo.js). Aún sin interruptor en Ajustes. */
/* ---------- Etapa 1: selección inteligente ---------- */
const TEMAS_NOCHE = [
  { dia: "domingo", tema: "Ciencia ficción", genero: "ciencia ficci" },
  { dia: "lunes", tema: "Animación", genero: "animaci" },
  { dia: "martes", tema: "Comedia", genero: "comedia" },
  { dia: "miércoles", tema: "Drama", genero: "drama" },
  { dia: "jueves", tema: "Aventura", genero: "aventura" },
  { dia: "viernes", tema: "Terror o suspenso", genero: "terror|suspenso|thriller" },
  { dia: "sábado", tema: "Romance", genero: "romance" }
];

function pendientesNoVistas() {
  return Nucleo.datos.peliculas().filter(p => (Nucleo.datos.marcas()[p.titulo] || {}).pendiente && !(Nucleo.datos.marcas()[p.titulo] || {}).vista);
}

function generoCoincide(p, patron) {
  return new RegExp(patron, "i").test(String(p.genero || ""));
}

function elegirAlAzar(lista) {
  return lista[Math.floor(Math.random() * lista.length)];
}

/* 1) Noche temática según el día */
function nocheTematica() {
  const hoy = TEMAS_NOCHE[new Date().getDay()];
  const pool = pendientesNoVistas();
  if (!pool.length) {
    avisar("No tienes pendientes sin ver. Agrega algunas para elegir.");
    return;
  }
  const del_tema = pool.filter(p => generoCoincide(p, hoy.genero));
  if (!del_tema.length) {
    avisar("Hoy es noche de " + hoy.tema + ", pero no tienes pendientes de ese género. Te muestro otra.");
    abrirDetalle(elegirAlAzar(pool));
    return;
  }
  avisar("Noche de " + hoy.tema + " (" + hoy.dia + ").");
  abrirDetalle(elegirAlAzar(del_tema));
}

/* 3) Maratón: ahora vive en el Oráculo (app-28, con el plan de app-39) */

/* 8) Modo sorpresa con reglas */
function abrirSorpresa() {
  const generos = [...new Set(Nucleo.datos.peliculas().flatMap(p => String(p.genero || "").split(/[,\/]/).map(x => x.trim()).filter(Boolean)))].sort();
  abrirVentanaSimple("sorpresa", "Sorpresa con reglas",
    '<label class="campo">Duración máxima<select id="sorpDur"><option value="0">Cualquiera</option><option value="90">Hasta 90 min</option><option value="120">Hasta 2 h</option></select></label>' +
    '<label class="campo">Género<select id="sorpGen"><option value="">Cualquiera</option>' +
    generos.map(g => '<option value="' + esc(g) + '">' + esc(g) + '</option>').join("") + '</select></label>' +
    '<label class="campo">Actor (opcional)<input id="sorpAct" type="text" placeholder="Ej. Scarlett Johansson"></label>' +
    '<p id="sorpRes" class="meta"></p>' +
    '<button type="button" class="pildora destacado" id="sorpOtra">🎲 Sorpréndeme</button>');
  const elegir = () => {
    const dur = Number($("sorpDur") ? document.getElementById("sorpDur").value : 0);
    const gen = document.getElementById("sorpGen").value;
    const act = document.getElementById("sorpAct").value.trim().toLowerCase();
    const pool = pendientesNoVistas().filter(p =>
      (!dur || (minutos(p) > 0 && minutos(p) <= dur)) &&
      (!gen || String(p.genero || "").toLowerCase().includes(gen.toLowerCase())) &&
      (!act || String(p.reparto || "").toLowerCase().includes(act)));
    const res = document.getElementById("sorpRes");
    if (!pool.length) {
      const soloGenero = pendientesNoVistas().filter(p => !gen || String(p.genero || "").toLowerCase().includes(gen.toLowerCase())).length;
      res.textContent = soloGenero
        ? "Hay " + soloGenero + " pendiente(s) de ese género, pero ninguna cumple también la duración o el actor. Relaja una regla."
        : "No tienes pendientes de ese género. Elige «Cualquiera» o agrega películas.";
      return;
    }
    const p = elegirAlAzar(pool);
    res.innerHTML = "Te toca: <b>" + esc(p.titulo) + "</b>";
    document.querySelector("#sorpresa [data-cerrar]").click();
    abrirDetalle(p);
  };
  document.getElementById("sorpOtra").addEventListener("click", elegir);
}

/* ---------- Etapa 2a: votación en pareja (en un mismo dispositivo) ---------- */
function leerVotos() {
  try { return JSON.parse(localStorage.getItem("votos_pareja") || "{}"); } catch (e) { return {}; }
}
function guardarVotos(v) {
  try { localStorage.setItem("votos_pareja", JSON.stringify(v)); } catch (e) {}
}

function abrirVotacionPareja() {
  const votos = leerVotos();
  let quien = "1";
  const candidatas = () => pendientesNoVistas().filter(p => !(votos[p.titulo] && votos[p.titulo][quien]));

  function pintarVotacion() {
    const cola = candidatas();
    const caja = document.querySelector("#votacionPareja .ventana-larga");
    const coincidencias = pendientesNoVistas().filter(p => votos[p.titulo] && votos[p.titulo]["1"] === 1 && votos[p.titulo]["2"] === 1);
    let html = '<p class="meta">Votando: <b>Persona ' + quien + '</b> · pendientes por votar: ' + cola.length + '</p>';
    if (cola.length) {
      const p = cola[0];
      html += '<div class="voto-tarjeta"><b>' + esc(p.titulo) + '</b><div class="meta">' +
        esc(p.genero || "") + (p.duracion ? " · " + esc(p.duracion) : "") + '</div>' +
        '<div class="voto-botones"><button type="button" class="pildora" data-voto="-1">👎 No</button>' +
        '<button type="button" class="pildora destacado" data-voto="1">👍 Sí</button></div></div>';
    } else {
      html += '<p class="meta">Ya votó esta persona por todas.</p>';
    }
    html += '<button type="button" class="pildora" id="cambiarPersona">Cambiar a Persona ' + (quien === "1" ? "2" : "1") + '</button>';
    html += '<h4>Coinciden los dos (' + coincidencias.length + ')</h4><ul>' +
      coincidencias.map(p => '<li>' + esc(p.titulo) + '</li>').join("") + '</ul>';
    caja.querySelector(".voto-cuerpo").innerHTML = html;
    caja.querySelectorAll("[data-voto]").forEach(b => b.addEventListener("click", () => {
      const t = cola[0].titulo;
      votos[t] = Object.assign({}, votos[t] || {}, { [quien]: Number(b.dataset.voto) });
      guardarVotos(votos);
      pintarVotacion();
    }));
    document.getElementById("cambiarPersona").addEventListener("click", () => {
      quien = quien === "1" ? "2" : "1";
      pintarVotacion();
    });
  }

  abrirVentanaSimple("votacionPareja", "Votación en pareja",
    '<div class="voto-cuerpo"></div>' +
    '<p class="meta">Se guarda en este navegador. Es para votar en un mismo dispositivo, turnándose.</p>' +
    '<button type="button" class="pildora" id="reiniciarVotos">Empezar de cero</button>');
  document.getElementById("reiniciarVotos").addEventListener("click", () => {
    guardarVotos({});
    Object.keys(votos).forEach(k => delete votos[k]);
    pintarVotacion();
  });
  pintarVotacion();
}

/* ---------- Etapa 2b: filtro por ánimo (ordena el catálogo) ---------- */
const ANIMOS = [
  { id: "tranquilo", texto: "😌 Tranquilo", generos: "animaci|documental|romance" },
  { id: "emocionado", texto: "🔥 Emocionado", generos: "acci|aventura|ciencia ficci|thriller" },
  { id: "reir", texto: "😂 Quiero reír", generos: "comedia" },
  { id: "melancolico", texto: "🌧 Melancólico", generos: "drama" },
  { id: "pensar", texto: "🧠 Para pensar", generos: "misterio|documental|historia|ciencia ficci" }
];

function animoActual() {
  try { return localStorage.getItem("animo") || ""; } catch (e) { return ""; }
}

function abrirAnimo() {
  const actual = animoActual();
  abrirVentanaSimple("animoVentana", "¿Cómo te sientes hoy?",
    ANIMOS.map(a => '<button type="button" class="pildora animo-op' + (a.id === actual ? ' destacado' : '') +
      '" data-animo="' + a.id + '">' + esc(a.texto) + '</button>').join(" ") +
    '<p class="meta">El catálogo pondrá primero las que van con ese ánimo, según el tono de cada una (su historia, no solo su género).</p>' +
    '<button type="button" class="pildora" data-animo="">Quitar ánimo</button>');
  document.querySelectorAll("#animoVentana [data-animo]").forEach(b => b.addEventListener("click", () => {
    try { localStorage.setItem("animo", b.dataset.animo); } catch (e) {}
    document.querySelector("#animoVentana [data-cerrar]").click();
    pintar();
    const a = ANIMOS.find(x => x.id === b.dataset.animo);
    avisar(a ? "Catálogo en modo " + a.texto + "." : "Ánimo quitado.");
  }));
}

// Qué tan bien va un título con el ánimo: por su tono (app-38) o, sin él, por su género
function encajeAnimo(p, a) {
  if (window.Tono) return Tono.encaje(p, a.id);
  return new RegExp(a.generos, "i").test(String(p.genero || "")) ? 1 : 0;
}

// Primero las que van con el ánimo (la que mejor encaja arriba); después las demás, en su orden
function ordenarPorAnimo(lista) {
  const a = ANIMOS.find(x => x.id === animoActual());
  if (!a) return lista;
  const con = lista.map((p, i) => ({ p, i, e: encajeAnimo(p, a) }));
  const van = con.filter(x => x.e >= .5).sort((x, y) => y.e - x.e || x.i - y.i);
  return van.concat(con.filter(x => x.e < .5)).map(x => x.p);
}

/* ---------- Etapa 2c: el ánimo cambia el color de las tarjetas ---------- */
const ANIMO_COLOR = { tranquilo: "#30b0c7", emocionado: "#ff6b35", reir: "#ffcc00", melancolico: "#5e5ce6", pensar: "#34c759" };

function marcarAnimo() {
  const lis = document.getElementById("lista");
  if (!lis) return;
  const a = ANIMOS.find(x => x.id === animoActual());
  lis.classList.toggle("animo-activo", !!a);
  if (!a) return;
  lis.style.setProperty("--animo", ANIMO_COLOR[a.id]);
  lis.querySelectorAll("[data-i]").forEach(el => {
    const p = visibles[Number(el.dataset.i)];
    el.classList.toggle("animo-match", !!p && encajeAnimo(p, a) >= .5);
  });
}

/* ---------- Países: el mismo país escrito de muchas formas ---------- */
// La columna «pais» llega en español («Estados Unidos»), en inglés, como la da TMDB («United States of America»),
// o como código («US»). codigoPais() da su código ISO de dos letras (el del mapa) y normPais() su nombre en español:
// el que da el navegador (Intl.DisplayNames), salvo los países que ya no existen, que conservan el suyo.
// Sin Intl.DisplayNames (navegadores muy viejos) se usa la lista corta PAIS_ALIAS, como antes.
const PAIS_ALIAS = {
  "United States of America": "Estados Unidos", "United States": "Estados Unidos", "USA": "Estados Unidos", "EE. UU.": "Estados Unidos",
  "Mexico": "México", "Spain": "España", "France": "Francia", "Italy": "Italia", "Japan": "Japón",
  "South Korea": "Corea del Sur", "Korea": "Corea del Sur", "Germany": "Alemania", "United Kingdom": "Reino Unido",
  "Brazil": "Brasil", "Canada": "Canadá", "Iran": "Irán", "Russia": "Rusia", "Sweden": "Suecia"
};
// Otros nombres que el navegador no conoce: abreviaturas, partes de un país y los nombres propios de TMDB
const PAISES_OTROS = [
  ["US", "EE. UU.", "EEUU", "EUA", "USA", "United States of America", "Estados Unidos de América"],
  ["GB", "UK", "Inglaterra", "Escocia", "Gales", "Irlanda del Norte", "Gran Bretaña", "England", "Scotland", "Wales", "Northern Ireland", "Great Britain"],
  ["KR", "Corea", "Korea", "Republic of Korea"], ["KP", "North Korea"], ["RU", "Russian Federation"],
  ["CZ", "República Checa", "Czech Republic"], ["NL", "Holanda", "Holland"], ["MM", "Birmania", "Burma"],
  ["SZ", "Suazilandia", "Swaziland"], ["MK", "Macedonia"], ["CI", "Costa de Marfil", "Ivory Coast", "Cote D'Ivoire"],
  ["TR", "Turkey"], ["VN", "Viet Nam"], ["SY", "Syrian Arab Republic"], ["LY", "Libyan Arab Jamahiriya"],
  ["PS", "Palestinian Territory", "Territorios Palestinos"], ["LA", "Lao People's Democratic Republic"],
  ["HK", "Hong Kong SAR China"], ["MO", "Macau"], ["BA", "Bosnia and Herzegovina"], ["TT", "Trinidad and Tobago"],
  ["CG", "Congo"], ["CD", "Zaire", "RD Congo", "Democratic Republic of the Congo"], ["VA", "Vaticano", "Vatican", "Holy See"],
  // Como se dicen en España (el índice usa los nombres de México y de inglés)
  ["SA", "Arabia Saudí"], ["SZ", "Esuatini"], ["TL", "Timor-Leste", "East Timor"], ["GG", "Guernesey"]
];
// Países que ya no existen: se muestran con su nombre y en el mapa se pintan en el de hoy
const PAISES_DE_ANTES = [
  ["RU", "Unión Soviética", "Soviet Union", "URSS", "USSR"],
  ["CZ", "Checoslovaquia", "Czechoslovakia"],
  ["RS", "Yugoslavia"],
  ["RS", "Serbia y Montenegro", "Serbia and Montenegro"],
  ["DE", "Alemania Occidental", "West Germany", "RFA"],
  ["DE", "Alemania Oriental", "East Germany", "German Democratic Republic", "RDA"]
];
// Los códigos ISO de los países de hoy (y Kosovo), de dos en dos: el índice solo pregunta por estos.
// (El navegador también nombra la Unión Europea, la Unión Soviética, las Canarias…: esos no son países del mapa)
const CODIGOS_PAIS = "ADAEAFAGAIALAMAOAQARASATAUAWAXAZBABBBDBEBFBGBHBIBJBLBMBNBOBQBRBSBTBVBWBYBZCACCCDCFCGCHCICKCLCMCNCOCRCUCVCWCXCYCZDEDJDKDMDODZECEEEGEHERESETFIFJFKFMFOFRGAGBGDGEGFGGGHGIGLGMGNGPGQGRGSGTGUGWGYHKHMHNHRHTHUIDIEILIMINIOIQIRISITJEJMJOJPKEKGKHKIKMKNKPKRKWKYKZLALBLCLILKLRLSLTLULVLYMAMCMDMEMFMGMHMKMLMMMNMOMPMQMRMSMTMUMVMWMXMYMZNANCNENFNGNINLNONPNRNUNZOMPAPEPFPGPHPKPLPMPNPRPSPTPWPYQARERORSRURWSASBSCSDSESGSHSISJSKSLSMSNSOSRSSSTSVSXSYSZTCTDTFTGTHTJTKTLTMTNTOTRTTTVTWTZUAUGUMUSUYUZVAVCVEVGVIVNVUWFWSXKXKYEYTZAZMZW";
const NOMBRE_PAIS = { CI: "Costa de Marfil", MM: "Myanmar" };
let paisIndice = null, paisNombres = null, paisCodigos = null;
const paisMemo = new Map();

function clavePais(t) {
  return String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
// Se arma la primera vez que hace falta (unos milisegundos): nombre sin acentos → { c: código, nombre si es de antes }
function indicePaises() {
  if (paisIndice) return paisIndice;
  const i = new Map();
  const poner = (texto, valor) => { const k = clavePais(texto); if (k && !i.has(k)) i.set(k, valor); };
  PAISES_DE_ANTES.forEach(([c, nombre, ...otros]) => [nombre, ...otros].forEach(t => poner(t, { c, nombre })));
  PAISES_OTROS.forEach(([c, ...otros]) => otros.forEach(t => poner(t, { c })));
  paisCodigos = new Set(CODIGOS_PAIS.match(/../g));
  try {
    paisNombres = new Intl.DisplayNames(["es-MX"], { type: "region", fallback: "none" });
    const ingles = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    paisCodigos.forEach(c => [paisNombres.of(c), ingles.of(c)].forEach(t => { if (t) poner(t, { c }); }));
  } catch (e) { paisNombres = null; }
  return (paisIndice = i);
}
// { c: "US", nombre: "Estados Unidos" }, o null si no se reconoce
function paisInfo(texto) {
  const t = String(texto || "").trim();
  if (!t) return null;
  if (paisMemo.has(t)) return paisMemo.get(t);
  const i = indicePaises();
  const r = paisCodigos.has(t) ? { c: t } : i.get(clavePais(t));
  const nombre = r ? (r.nombre || (paisNombres ? nombrePais(r.c) : "")) : "";
  const out = nombre ? { c: r.c, nombre } : null;
  paisMemo.set(t, out);
  return out;
}
function nombrePais(c) {
  indicePaises();
  return NOMBRE_PAIS[c] || (paisNombres && paisNombres.of(c)) || c;
}
function codigoPais(texto) {
  const r = paisInfo(texto);
  return r ? r.c : "";
}
function normPais(c) {
  const x = String(c || "").trim();
  const r = paisInfo(x);
  return r ? r.nombre : (PAIS_ALIAS[x] || x);
}
function paisesDe(p) {
  return [...new Set(String(p.pais || "").split(/[,\/]/).map(x => normPais(x)).filter(Boolean))];
}

/* ---------- Etapa 3a: mapa de viaje cinematográfico ---------- */
// «Mapa de viaje»: el mapa del mundo (app-40) con tus países pintados y, debajo, la lista de países.
// inicial: el código de un país para abrir con él elegido (lo usa el Pasaporte al tocar un país).
function abrirMapaViaje(inicial) {
  const marcas = Nucleo.datos.marcas();
  // Por nombre (lo que se ve en la lista); cada nombre sabe su código para el mapa
  const grupos = {};
  Nucleo.datos.peliculas().forEach(p => {
    const vista = !!(marcas[p.titulo] || {}).vista;
    paisesDe(p).forEach(nombre => {
      const g = grupos[nombre] = grupos[nombre] || { nombre, c: codigoPais(nombre), total: 0, vistas: 0, films: [] };
      g.total++;
      if (vista) g.vistas++;
      g.films.push(p);
    });
  });
  const nombres = Object.keys(grupos).sort((x, y) => x.localeCompare(y, "es"));
  const visitados = nombres.filter(c => grupos[c].vistas > 0).length;
  const sugerido = nombres.filter(c => grupos[c].vistas === 0).sort((x, y) => grupos[y].total - grupos[x].total)[0];
  // Por código, para pintar el mapa (la Unión Soviética y Rusia caen en el mismo país; una película cuenta una vez)
  const porCodigo = {};
  nombres.forEach(n => {
    const g = grupos[n];
    if (!g.c) return;
    const x = porCodigo[g.c] = porCodigo[g.c] || { films: new Set(), grupos: [] };
    g.films.forEach(p => x.films.add(p));
    x.grupos.push(g);
  });
  Object.values(porCodigo).forEach(x => {
    x.total = x.films.size;
    x.vistas = [...x.films].filter(p => (marcas[p.titulo] || {}).vista).length;
  });
  const estados = {};
  Object.keys(porCodigo).forEach(c => { estados[c] = porCodigo[c].vistas ? "visto" : "catalogo"; });
  const plural = (n, una, varias) => n + " " + (n === 1 ? una : varias);
  const etiquetaChip = g => g.nombre + ": " + plural(g.total, "película", "películas") + (g.vistas ? ", " + plural(g.vistas, "vista", "vistas") : ", ninguna vista");

  abrirVentanaSimple("mapaViaje", "Mapa de viaje",
    '<p class="meta">Has visto películas de ' + visitados + ' de ' + plural(nombres.length, "país", "países") + ' de tu catálogo.</p>' +
    '<div data-mm-viaje></div>' +
    '<p class="meta mm-ayuda">Toca un país del mapa o de la lista para ver sus películas.</p>' +
    '<div class="paises-grid">' + nombres.map(n => {
      const g = grupos[n];
      return '<button type="button" class="pais-chip' + (g.vistas ? ' visto' : '') + (g.c ? '' : ' sin-mapa') + '" data-pais="' + esc(n) + '" aria-pressed="false" aria-label="' + esc(etiquetaChip(g)) + '">' +
        '<i class="mm-muestra" aria-hidden="true"></i>' + esc(n) + ' · ' + g.total + '</button>';
    }).join("") + '</div>' +
    (sugerido ? '<p class="pais-sugerencia">Te sugiero <b>' + esc(sugerido) + '</b>, donde aún no has visto ninguna.</p>' : '') +
    '<div id="paisDetalle" aria-live="polite"></div>');
  const ventana = document.getElementById("mapaViaje");
  const cajaVentana = ventana.querySelector(".ayuda-caja");
  if (cajaVentana) cajaVentana.classList.add("mm-ventana");

  const detalle = document.getElementById("paisDetalle");
  const pintarDetalle = (titulo, films) => {
    detalle.innerHTML = '<h4>' + esc(titulo) + ' (' + films.length + ')</h4>' +
      films.map(p => {
        const o = marcas[p.titulo] || {};
        const estado = o.vista ? "✓ vista" : o.pendiente ? "⏳ pendiente" : "sin ver";
        return '<button type="button" class="explorar-item" data-titulo="' + esc(p.titulo) + '"><b>' + esc(p.titulo) +
          '</b><span class="meta">' + esc(p["año"] || "") + ' · ' + estado + '</span></button>';
      }).join("");
  };
  const marcarChips = c => ventana.querySelectorAll(".pais-chip").forEach(b => b.setAttribute("aria-pressed", String(!!c && grupos[b.dataset.pais] && grupos[b.dataset.pais].c === c)));
  // Un país del mapa: todas sus películas (si llegó con dos nombres, las de los dos)
  const elegirCodigo = (c, desdeMapa) => {
    marcarChips(c);
    const x = porCodigo[c];
    if (!x) {
      detalle.innerHTML = '<h4>' + esc(nombrePais(c)) + '</h4><p class="meta mm-nada">Aún no tienes películas de aquí en tu catálogo.</p>';
    } else {
      pintarDetalle(x.grupos.map(g => g.nombre).join(" y "), [...x.films]);
    }
    if (desdeMapa && detalle.scrollIntoView) detalle.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const mapa = window.MapaMundo ? MapaMundo.dibujar(ventana.querySelector("[data-mm-viaje]"), {
    estados,
    regiones: true,
    leyenda: [["visto", "Viste algo de ahí"], ["catalogo", "Tienes algo por ver"], ["", "Sin películas"]],
    etiqueta: "Mapa del mundo: viste películas de " + plural(visitados, "país", "países") + "; " +
      plural(nombres.length - visitados, "país tiene", "países tienen") + " películas por ver en tu catálogo.",
    info: c => {
      const x = porCodigo[c];
      if (!x) return "Sin películas en tu catálogo";
      return plural(x.total, "película", "películas") + (x.vistas ? " · " + plural(x.vistas, "vista", "vistas") : " · ninguna vista");
    },
    alTocar: c => elegirCodigo(c, true),
    sinMapa: "La lista de abajo tiene todos tus países.",
    seleccion: inicial || ""
  }) : null;
  if (inicial) elegirCodigo(inicial, false);

  ventana.addEventListener("click", e => {
    const pais = e.target.closest("[data-pais]");
    const peli = e.target.closest("[data-titulo]");
    if (peli) {
      const p = Nucleo.datos.peliculas().find(x => x.titulo === peli.dataset.titulo);
      ventana.remove();
      if (p) abrirDetalle(p);
      return;
    }
    if (!pais) return;
    const g = grupos[pais.dataset.pais];
    if (!g) return;
    ventana.querySelectorAll(".pais-chip").forEach(b => b.setAttribute("aria-pressed", String(b === pais)));
    pintarDetalle(g.nombre, g.films);
    if (mapa) mapa.seleccionar(g.c, { mover: true });
  });
}

/* ---------- Etapa 3b: rachas de gustos ---------- */
function detectarRachas() {
  const avisos = [];
  const vistas = Nucleo.datos.peliculas().map(p => ({ p, o: Nucleo.datos.marcas()[p.titulo] || {} }))
    .filter(x => x.o.vista && x.o.estrellas)
    .map(x => ({ p: x.p, o: x.o, f: fechaVistaDe(x.o) }))
    .sort((a, b) => a.f.localeCompare(b.f));

  const dir = {};
  vistas.forEach(v => { if (v.o.estrellas >= 4 && v.p.director) dir[v.p.director] = (dir[v.p.director] || 0) + 1; });
  Object.entries(dir).filter(x => x[1] >= 3).forEach(([d, n]) =>
    avisos.push("Te gusta mucho " + d + ": " + n + " películas suyas con 4 o 5★."));

  if (vistas.length >= 16) {
    const topGenero = arr => {
      const c = {};
      arr.forEach(v => String(v.p.genero || "").split(/[,\/]/).map(x => x.trim()).filter(Boolean)
        .forEach(g => c[g] = (c[g] || 0) + 1));
      const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
      return e ? e[0] : "";
    };
    const antes = topGenero(vistas.slice(-16, -8)), ahora = topGenero(vistas.slice(-8));
    if (antes && ahora && antes !== ahora)
      avisos.push("Últimamente te inclinas por " + ahora + " (antes era " + antes + ").");
  }
  return avisos;
}

/* ---------- Etapa 3c: buzón de cartas a tu yo futuro ---------- */
function fechaMasMeses(iso, meses) {
  const d = new Date(iso + "T12:00:00");
  d.setMonth(d.getMonth() + meses);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function cartasListas() {
  const hoy = hoyLocalISO();
  return Nucleo.datos.peliculas().filter(p => {
    const c = (Nucleo.datos.marcas()[p.titulo] || {}).carta;
    return c && !c.leida && fechaMasMeses(c.fecha, c.meses) <= hoy;
  });
}

function abrirBuzon() {
  const listas = cartasListas();
  const vistas = Nucleo.datos.peliculas().filter(p => (Nucleo.datos.marcas()[p.titulo] || {}).vista && !(Nucleo.datos.marcas()[p.titulo] || {}).carta);
  const cartaHtml = p => {
    const c = Nucleo.datos.marcas()[p.titulo].carta;
    return '<div class="carta-caja"><b>' + esc(p.titulo) + '</b> <span class="meta">escrita ' + esc(fechaRelativa(c.fecha) || c.fecha) + '</span>' +
      '<p>' + esc(c.texto) + '</p></div>';
  };
  const cuerpo =
    (listas.length
      ? '<h4>Cartas que ya puedes leer (' + listas.length + ')</h4>' + listas.map(cartaHtml).join("") +
        '<button type="button" class="pildora" id="marcarLeidas">Marcar como leídas</button>'
      : '<p class="meta">No hay cartas listas para leer.</p>') +
    '<h4>Escribir una carta</h4>' +
    (vistas.length
      ? '<label class="campo">Película vista<select id="cartaPeli">' +
        vistas.map(p => '<option>' + esc(p.titulo) + '</option>').join("") + '</select></label>' +
        '<label class="campo">Tu mensaje<textarea id="cartaTexto" rows="4" placeholder="¿Qué sentiste hoy? ¿Qué quieres recordar?"></textarea></label>' +
        '<label class="campo">Leer en<select id="cartaMeses"><option value="6">6 meses</option><option value="12">1 año</option></select></label>' +
        (window.Juntos && Juntos.puedeAvisar() ? '<label class="campo campo-check"><input type="checkbox" id="cartaAviso" checked> Avísame ese día con una notificación</label>' : '') +
        '<button type="button" class="pildora destacado" id="guardarCarta">Guardar carta</button>'
      : '<p class="meta">Marca una película como vista para escribirle una carta.</p>') +
    (window.Juntos ? '<div class="buzon-amigo"><p class="meta">¿Prefieres que le llegue a alguien más, junto con la película? Se abre el día que elijas.</p>' +
      '<button type="button" class="pildora" id="cartaAmigo">Carta a un amigo</button></div>' : '');
  abrirVentanaSimple("buzon", "Buzón de cartas", cuerpo);

  const amigo = document.getElementById("cartaAmigo");
  if (amigo) amigo.addEventListener("click", () => {
    const elegida = document.getElementById("cartaPeli");
    const t = elegida ? elegida.value : "";
    document.querySelector("#buzon [data-cerrar]").click();
    Juntos.cartaAmigo(t);
  });

  const marcarLeidas = document.getElementById("marcarLeidas");
  if (marcarLeidas) marcarLeidas.addEventListener("click", () => {
    listas.forEach(p => { Nucleo.datos.marcas()[p.titulo] = Object.assign({}, Nucleo.datos.marcas()[p.titulo], { carta: Object.assign({}, Nucleo.datos.marcas()[p.titulo].carta, { leida: true }) }); });
    programarGuardado();
    document.querySelector("#buzon [data-cerrar]").click();
    pintar();
    avisar("Cartas marcadas como leídas.");
  });

  const guardar = document.getElementById("guardarCarta");
  if (guardar) guardar.addEventListener("click", () => {
    const titulo = document.getElementById("cartaPeli").value;
    const texto = document.getElementById("cartaTexto").value.trim();
    if (!texto) { avisar("Escribe algo en la carta antes de guardarla."); return; }
    const meses = Number(document.getElementById("cartaMeses").value);
    const plazo = document.getElementById("cartaMeses").selectedOptions[0].text;     // antes de cerrar la ventana
    const conAviso = !!(document.getElementById("cartaAviso") || {}).checked;
    Nucleo.datos.marcas()[titulo] = Object.assign({}, Nucleo.datos.marcas()[titulo], {
      carta: { texto, fecha: hoyLocalISO(), meses, leida: false }
    });
    programarGuardado();
    document.querySelector("#buzon [data-cerrar]").click();
    avisar("Carta guardada. Se abrirá dentro de " + plazo + ".");
    // Fase 5: aviso de verdad ese día, aunque la app esté cerrada (servidor «Juntos»; el texto no sale del teléfono)
    if (conAviso && window.Juntos) {
      Juntos.avisoCarta(titulo, fechaMasMeses(hoyLocalISO(), meses), meses)
        .then(() => avisar("Carta guardada. Ese día te llegará una notificación."))
        .catch(e => avisar(e.message + " La carta sí quedó guardada."));
    }
  });
}

/* ---------- Extras de Actividad: rachas y cartas listas ---------- */
function renderExtrasActividad() {
  const sec = $("retoMes");
  const avisos = detectarRachas();
  let html = avisos.map(a => '<p class="meta racha">· ' + esc(a) + '</p>').join("");
  const listas = cartasListas().length;
  if (listas) html += '<button type="button" class="pildora destacado" id="abrirBuzonBtn">📬 Tienes ' + listas + ' carta(s) lista(s)</button>';
  html += renderAlertasEstreno();
  sec.insertAdjacentHTML("beforeend", html);
  const b = document.getElementById("abrirBuzonBtn");
  if (b) b.addEventListener("click", abrirBuzon);
}

/* ---------- Etapa 4a: modo viaje (lista de pendientes guardada para usar sin internet) ---------- */
function prepararViaje() {
  const lista = pendientesNoVistas().map(p => ({
    titulo: p.titulo, genero: p.genero || "", duracion: p.duracion || "",
    año: p["año"] || "", sinopsis: String(p.sinopsis || "").slice(0, 300)
  }));
  if (!lista.length) {
    avisar("No tienes pendientes para llevar. Marca algunas como «Pendiente» primero.");
    return;
  }
  try {
    localStorage.setItem("paquete_viaje", JSON.stringify({ fecha: hoyLocalISO(), lista: lista }));
  } catch (e) {
    avisar("No pude guardar la lista de viaje en este navegador.");
    return;
  }
  avisar("Lista de viaje guardada: " + lista.length + " películas. Funciona sin internet.");
  abrirModoViaje();
}

function abrirModoViaje() {
  let paq = null;
  try { paq = JSON.parse(localStorage.getItem("paquete_viaje") || "null"); } catch (e) {}
  if (!paq || !paq.lista) {
    abrirVentanaSimple("modoViaje", "Modo viaje",
      '<p class="meta">Aún no tienes una lista de viaje. Usa «Preparar viaje» cuando tengas internet.</p>');
    return;
  }
  const pendientes = paq.lista.filter(x => !((Nucleo.datos.marcas()[x.titulo] || {}).vista));
  const cuerpo = '<p class="meta">Preparada ' + esc(fechaRelativa(paq.fecha) || paq.fecha) + ' · ' + pendientes.length + ' por ver</p>' +
    (pendientes.length
      ? pendientes.map(x => '<div class="viaje-fila"><div><b>' + esc(x.titulo) + '</b>' +
          '<div class="meta">' + esc([x.genero, x.duracion, x["año"]].filter(Boolean).join(" · ")) + '</div></div>' +
          '<button type="button" class="pildora" data-vista="' + esc(x.titulo) + '">✓ Vista</button></div>').join("")
      : '<p class="meta">Ya viste todo lo de tu lista. ¡Buen viaje!</p>');
  abrirVentanaSimple("modoViaje", "Modo viaje", cuerpo);
  document.querySelectorAll("#modoViaje [data-vista]").forEach(b => b.addEventListener("click", () => {
    cambiarEstado(b.dataset.vista, { vista: true });
    avisar("Marcada como vista. Se sincronizará cuando vuelva la conexión.");
    document.querySelector("#modoViaje [data-cerrar]").click();
    abrirModoViaje();
  }));
}

/* ---------- Etapa 4b: alertas de estreno (columna «estreno» con fecha AAAA-MM-DD en la hoja) ---------- */
function sumarDiasEt(iso, dias) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + dias);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function alertasDeEstreno() {
  const hoy = hoyLocalISO();
  const limite = sumarDiasEt(hoy, 30);
  const fechaOk = f => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ""));
  const reciente = sumarDiasEt(hoy, -14);   // «Ya se estrenó» solo avisa de lo que salió en las últimas 2 semanas
  const todas = pendientesNoVistas().filter(p => fechaOk(p.estreno));
  return {
    hoy: todas.filter(p => p.estreno >= reciente && p.estreno <= hoy).sort((a, b) => b.estreno.localeCompare(a.estreno)),
    proximas: todas.filter(p => p.estreno > hoy && p.estreno <= limite).sort((a, b) => a.estreno.localeCompare(b.estreno))
  };
}

function renderAlertasEstreno() {
  const { hoy, proximas } = alertasDeEstreno();
  if (!hoy.length && !proximas.length) return "";
  const salio = p => p.estreno === hoyLocalISO()
    ? '<p>🎬 <b>' + esc(p.titulo) + '</b> se estrena hoy y la tienes pendiente</p>'
    : '<p>🎬 <b>' + esc(p.titulo) + '</b> se estrenó ' + esc(fechaRelativa(p.estreno)) + ' y la tienes pendiente</p>';
  return '<div class="alertas-estreno">' +
    hoy.slice(0, 3).map(salio).join("") +
    proximas.slice(0, 3).map(p => '<p>📅 <b>' + esc(p.titulo) + '</b> se estrena ' + esc(fechaRelativa(p.estreno)) + '</p>').join("") +
    '</div>';
}

if (window.Nucleo) {
  Nucleo.registrar("descubrimiento", { version: "1.0", emite: [], escucha: [] });
}
