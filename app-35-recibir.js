/* ===== Fase 7 · Módulo «recibir»: agregar desde cualquier app =====
   Con la app instalada en Android aparece en el menú Compartir de otras apps (IMDb, Netflix, YouTube, TMDB…):
   manifest.json › share_target abre ./?comp_titulo=…&comp_texto=…&comp_enlace=…
   También se abre desde Más › «Agregar película o serie», donde se puede escribir o pegar un enlace (sirve en iPhone).
   Busca el título en el catálogo: si está, abre su ficha o la marca pendiente; si no está, la agrega a la hoja
   y Código.gs completa portada y datos. Al agregar emite «catalogo:agregado» ({ titulo, tmdb, tipo }).
   Expone window.Recibir = { abrir, interpretar, coincidencias, cerrar }. ===== */
(function () {
  const PARAMS = ["comp_titulo", "comp_texto", "comp_enlace"];
  const URL_RE = /https?:\/\/[^\s<>"'«»]+/gi;
  const HAY_URL = /https?:\/\//i;
  const E = s => (typeof esc === "function" ? esc(s) : String(s == null ? "" : s));
  const N = s => (typeof norm === "function" ? norm(s) : String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []);
  const tam = (u, t) => String(u || "").replace(/\/t\/p\/(w\d+|original)\//, "/t/p/" + t + "/");
  const limitado = () => typeof datosLimitados === "function" && datosLimitados();

  /* =================== Entender lo que llegó =================== */
  // Sitios y palabras que acompañan al título y no son parte de él
  const RUIDO = new RegExp("^(?:" + [
    "imdb", "netflix", "prime video", "amazon prime video", "amazon", "disney\\+?", "max", "hbo max", "hbo", "apple tv\\+?",
    "youtube", "letterboxd", "tmdb", "the movie database.*", "justwatch", "filmaffinity", "rotten tomatoes", "wikipedia.*",
    "google", "mubi", "crunchyroll", "vix", "paramount\\+?", "star\\+?", "claro video", "pluto tv", "sensacine", "metacritic",
    "tr[aá]iler.*", "trailer.*", "teaser.*", "official.*", "oficial.*", "clip.*", "subtitulad[oa].*", "doblad[oa].*", "en español.*",
    "pel[ií]cula completa.*", "full movie.*", "d[oó]nde ver.*", "where to watch.*", "rese[nñ]a.*", "review.*", "cr[ií]tica.*",
    "pel[ií]cula", "movie", "film", "serie", "serie de tv", "tv series", "tv mini series", "miniserie", "temporada \\d+.*", "season \\d+.*",
    "warner bros.*", "universal pictures.*", "sony pictures.*", "a24", "searchlight.*", "netflix latinoam[eé]rica", "netflix españa"
  ].join("|") + ")$", "i");
  const SITIO = "netflix|prime video|amazon prime video|disney\\+?|max|hbo max|apple tv\\+?|youtube|letterboxd|imdb|mubi|vix|paramount\\+?|star\\+?|crunchyroll|justwatch|filmaffinity";

  function limpiar(linea) {
    let t = String(linea || "").replace(URL_RE, " ").replace(/\s+/g, " ").trim();
    if (!t) return { titulo: "", anio: "" };
    // Lo que va entre comillas suele ser el título: «Dune: Parte dos», "Past Lives", “Roma”
    const citado = /[«“"]([^«»“”"]{2,80})[»”"]/.exec(t);
    if (citado) t = citado[1];
    // «Mira Dune en Netflix», «Watch Past Lives on Prime Video», «Te recomiendo Roma»
    t = t.replace(/^(?:mira|ve|vean|checa|watch|check out|te recomiendo|recomiendo|tienes que ver|hay que ver|recomendaci[oó]n:?|ahora en)\s+/i, "");
    t = t.replace(new RegExp("\\s+(?:en|on|in)\\s+(?:" + SITIO + ")\\b.*$", "i"), "");
    // Pedazos de sitio o de ruido al final: «Dune: Part Two (2024) - IMDb», «Roma | Netflix», «… — The Movie Database (TMDB)»
    let partes = t.split(/\s+[-|—–·•:]\s+|\s+::\s+/);
    while (partes.length > 1 && RUIDO.test(partes[partes.length - 1].replace(/[()[\]]/g, "").trim())) partes.pop();
    while (partes.length > 1 && RUIDO.test(partes[0].replace(/[()[\]]/g, "").trim())) partes.shift();
    t = partes.join(" - ");
    // Año y etiquetas entre paréntesis: «(2024)», «(TV Series 2021–2023)», «(Serie de TV)»
    let anio = "";
    t = t.replace(/\(([^)]*)\)/g, (todo, dentro) => {
      const a = /\b(19\d{2}|20\d{2})\b/.exec(dentro);
      if (a && !anio) anio = a[1];
      return /^\s*(?:19|20)\d{2}\s*$/.test(dentro) || /serie|series|tv|miniserie|pel[ií]cula|movie|film/i.test(dentro) ? " " : todo;
    });
    t = t.replace(/[\s|·•—–-]+$/, "").replace(/^[\s|·•—–-]+/, "").replace(/\s+/g, " ").trim();
    if (RUIDO.test(t)) t = "";
    return { titulo: t.slice(0, 120), anio };
  }

  // Título desde el enlace cuando el texto no ayuda (TMDB, Letterboxd y JustWatch llevan el nombre en la dirección)
  function desdeEnlace(u) {
    try {
      const url = new URL(u);
      const partes = url.pathname.split("/").filter(Boolean);
      let slug = "";
      if (/themoviedb\.org$/.test(url.hostname)) slug = (partes[1] || "").replace(/^\d+-?/, "");
      else if (/letterboxd\.com$/.test(url.hostname) && partes[0] === "film") slug = partes[1] || "";
      else if (/justwatch\.com$/.test(url.hostname)) slug = partes[partes.length - 1] || "";
      return slug ? decodeURIComponent(slug).replace(/-\d{4}$/, "").replace(/[-_]+/g, " ").trim() : "";
    } catch (e) { return ""; }
  }

  // { titulo, texto, enlace } (o un texto pegado) → { titulo, anio, tmdb, enlace, original }
  function interpretar(d) {
    if (typeof d === "string") d = { texto: d };
    d = d || {};
    const todo = [d.titulo, d.texto, d.enlace].filter(Boolean).join("\n");
    const enlaces = todo.match(URL_RE) || [];
    let tmdb = "", tipo = "";
    for (const u of enlaces) {
      const m = /themoviedb\.org\/(movie|tv)\/(\d+)/i.exec(u);
      if (m) { tmdb = m[2]; tipo = m[1].toLowerCase() === "tv" ? "Serie" : "Película"; break; }
    }
    let titulo = "", anio = "";
    for (const fuente of [d.titulo, ...String(d.texto || "").split(/\n+/)]) {
      const r = limpiar(fuente);
      if (r.anio && !anio) anio = r.anio;
      if (r.titulo && r.titulo.length >= 2) { titulo = r.titulo; if (r.anio) anio = r.anio; break; }
    }
    if (!titulo) for (const u of enlaces) { titulo = desdeEnlace(u); if (titulo) break; }
    return { titulo, anio, tmdb, tipo, enlace: enlaces[0] || "", original: titulo };
  }

  /* =================== Buscar en el catálogo =================== */
  const VACIAS = new Set(["the", "a", "an", "el", "la", "los", "las", "lo", "un", "una", "de", "del", "y", "and", "of", "en", "in", "le", "les", "il"]);
  const palabras = s => N(s).replace(/[^a-z0-9ñ ]+/g, " ").split(/\s+/).filter(w => w && !VACIAS.has(w));
  const plano = s => palabras(s).join(" ");
  const parecida = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && Math.abs(a.length - b.length) <= 1 &&
    (typeof distanciaEdicion === "function" ? distanciaEdicion(a, b) <= 1 : false));

  // Las 3 más parecidas, con puntos de 0 a 100 (100 = el mismo título o el mismo número de TMDB)
  function coincidencias(dato) {
    const lista = P();
    if (dato.tmdb) {
      const p = lista.find(x => String(x.tmdb_id || "") === String(dato.tmdb));
      if (p) return [{ p, puntos: 100 }];
    }
    const q = plano(dato.titulo);
    if (!q) return [];
    const qp = q.split(" ");
    return lista.map(p => {
      const t = plano(p.titulo);
      if (!t) return { p, puntos: 0 };
      const mismoAnio = !!dato.anio && String(p["año"] || "") === dato.anio;
      const otroAnio = !!dato.anio && !!p["año"] && !mismoAnio;
      // Mismo nombre: «ya la tienes», salvo que sea de otro año (una nueva versión): entonces solo se ofrece
      if (t === q) return { p, puntos: otroAnio ? 90 : 100 };
      // Palabras en común, con tolerancia a una letra (coeficiente de Dice: 2 × comunes / total)
      const tp = t.split(" ");
      const comunes = qp.filter(w => tp.some(x => parecida(w, x))).length;
      let puntos = 100 * 2 * comunes / (qp.length + tp.length);
      if (mismoAnio) puntos += 8;
      if (otroAnio) puntos -= 10;
      return { p, puntos: Math.min(puntos, 99) };
    }).filter(x => x.puntos >= 45).sort((a, b) => b.puntos - a.puntos).slice(0, 3);
  }

  /* =================== Hoja =================== */
  let hojaEl = null, focoPrevio = null, dato = null, enlaceOriginal = "", temporizador = null, ultimoAgregado = "";

  function hoja() {
    if (hojaEl) return hojaEl;
    hojaEl = document.createElement("div");
    hojaEl.id = "recibirHoja";
    hojaEl.className = "or ag";
    hojaEl.hidden = true;
    hojaEl.innerHTML =
      '<div class="or-fondo" data-ag="cerrar"></div>' +
      '<div class="or-hoja" role="dialog" aria-modal="true" aria-labelledby="recibirTitulo">' +
        '<div class="or-cabeza"><p class="or-marca">Agregar a tu catálogo</p>' +
          '<button type="button" class="or-cerrar" data-ag="cerrar" aria-label="Cerrar">×</button></div>' +
        '<div class="or-cuerpo">' +
          '<h2 class="or-titulo" id="recibirTitulo" tabindex="-1">¿Qué quieres agregar?</h2>' +
          '<p class="or-sub" id="recibirSub">Escribe el nombre o pega un enlace de IMDb, TMDB, Netflix o YouTube.</p>' +
          '<form class="ag-campo" id="recibirForm" autocomplete="off">' +
            '<label for="recibirEntrada">Nombre o enlace</label>' +
            '<div class="ag-fila"><input id="recibirEntrada" type="text" inputmode="search" enterkeyhint="search" placeholder="Por ejemplo: Dune: Parte dos">' +
            '<button type="submit" class="or-secundario">Buscar</button></div>' +
          '</form>' +
          '<div id="recibirResultado" aria-live="polite"></div>' +
          '<p class="ag-origen" id="recibirOrigen" hidden></p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(hojaEl);
    hojaEl.addEventListener("click", alTocar);
    hojaEl.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.stopPropagation(); cerrar(); return; }
      if (e.key !== "Tab") return;
      const f = [...hojaEl.querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]), a[href], [tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    const entrada = hojaEl.querySelector("#recibirEntrada");
    hojaEl.querySelector("#recibirForm").addEventListener("submit", e => { e.preventDefault(); buscar(entrada.value); });
    entrada.addEventListener("input", () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => buscar(entrada.value), 250);
    });
    return hojaEl;
  }

  // Abre la hoja; con datos compartidos, ya trae el título puesto y buscado
  function abrir(compartido) {
    const el = hoja();
    const entrada = el.querySelector("#recibirEntrada");
    ultimoAgregado = "";
    if (compartido) {
      dato = interpretar(compartido);
      enlaceOriginal = dato.enlace;
      entrada.value = dato.titulo;
      // encabezado: quien abre la hoja desde dentro de la app dice de dónde viene (la ficha de un actor, app-37)
      el.querySelector("#recibirTitulo").textContent = compartido.encabezado || "Te compartieron esto";
      el.querySelector("#recibirSub").textContent = dato.titulo ? "Lo busqué en tu catálogo. Puedes corregir el nombre si hace falta." : "No encontré un nombre en lo que llegó. Escríbelo y lo busco.";
    } else {
      dato = { titulo: "", anio: "", tmdb: "", enlace: "", original: "" };
      enlaceOriginal = "";
      entrada.value = "";
      el.querySelector("#recibirTitulo").textContent = "¿Qué quieres agregar?";
      el.querySelector("#recibirSub").textContent = "Escribe el nombre o pega un enlace de IMDb, TMDB, Netflix o YouTube.";
    }
    pintarOrigen();
    pintarResultado();
    if (el.hidden) focoPrevio = document.activeElement;
    el.hidden = false;
    document.body.classList.add("oraculo-abierto");
    requestAnimationFrame(() => el.classList.add("abierto"));
    setTimeout(() => (compartido && dato.titulo ? el.querySelector("#recibirTitulo") : entrada).focus({ preventScroll: true }), 60);
  }

  function cerrar() {
    if (!hojaEl || hojaEl.hidden) return;
    hojaEl.classList.remove("abierto");
    setTimeout(() => {
      hojaEl.hidden = true;
      if (!document.querySelector(".or.abierto")) document.body.classList.remove("oraculo-abierto");
    }, 220);
    if (focoPrevio && focoPrevio.focus && document.contains(focoPrevio)) focoPrevio.focus({ preventScroll: true });
  }

  function buscar(valor) {
    const texto = String(valor || "").trim();
    // Un enlace pegado se convierte en nombre (y guarda el número de TMDB si lo trae)
    if (HAY_URL.test(texto)) {
      const d = interpretar(texto);
      dato = d;
      enlaceOriginal = d.enlace;
      if (d.titulo) hojaEl.querySelector("#recibirEntrada").value = d.titulo;
      pintarOrigen();
    } else {
      // Si cambian el nombre, el número de TMDB que venía en el enlace ya no aplica
      const editado = !dato || texto !== dato.original;
      dato = Object.assign({}, dato || {}, { titulo: texto });
      if (editado) dato.tmdb = "";
    }
    ultimoAgregado = "";
    pintarResultado();
  }

  function pintarOrigen() {
    const o = hojaEl.querySelector("#recibirOrigen");
    if (!enlaceOriginal) { o.hidden = true; o.innerHTML = ""; return; }
    let sitio = "";
    try { sitio = new URL(enlaceOriginal).hostname.replace(/^(www|m)\./, ""); } catch (e) { sitio = ""; }
    o.hidden = !sitio;
    o.innerHTML = sitio ? 'Llegó de <a href="' + E(enlaceOriginal) + '" target="_blank" rel="noopener noreferrer">' + E(sitio) + '</a>' : "";
  }

  function lineaDe(p) {
    const s = typeof estadoDe === "function" ? estadoDe(p) : {};
    const estado = s.vista ? "Vista" + (s.estrellas ? " · " + "★".repeat(s.estrellas) : "") : s.pendiente ? "Pendiente" : s.descartada ? "Descartada" : "";
    return [p["año"], p.tipo, estado].filter(Boolean).join(" · ");
  }

  function tarjeta(x, i) {
    const p = x.p;
    const s = typeof estadoDe === "function" ? estadoDe(p) : {};
    const poster = !limitado() && p.portada ? tam(p.portada, "w185") : "";
    return '<li class="or-tarjeta ag-tarjeta" style="--i:' + i + '">' +
      (poster ? '<img class="or-poster" src="' + E(poster) + '" alt="" loading="lazy" width="80" height="120">'
              : '<span class="or-poster or-sin-poster" aria-hidden="true">' + E(String(p.titulo || "?").charAt(0)) + '</span>') +
      '<div class="or-info">' +
        (x.puntos >= 100 ? '<p class="ag-insignia">Ya está en tu catálogo</p>' : "") +
        '<p class="or-nombre">' + E(p.titulo) + '</p>' +
        '<p class="or-linea">' + E(lineaDe(p)) + '</p>' +
        '<div class="or-tarjeta-acciones">' +
          '<button type="button" class="or-empezar" data-ag="ficha" data-titulo="' + E(p.titulo) + '">Ver ficha</button>' +
          (s.vista ? "" : '<button type="button" class="or-otra" data-ag="pendiente" data-titulo="' + E(p.titulo) + '" aria-pressed="' + (s.pendiente ? "true" : "false") + '">' + (s.pendiente ? "✓ Pendiente" : "Pendiente") + '</button>') +
        '</div>' +
      '</div>' +
    '</li>';
  }

  function pintarResultado() {
    const caja = hojaEl.querySelector("#recibirResultado");
    const titulo = (dato && dato.titulo || "").trim();
    if (ultimoAgregado) {
      caja.innerHTML = '<div class="ag-hecho" role="status"><p class="ag-hecho-titulo">✓ «' + E(ultimoAgregado) + '» quedó en tu hoja</p>' +
        '<p class="ag-nota">En unos minutos se completa sola con portada, sinopsis y tráiler.</p>' +
        '<div class="or-pie"><button type="button" class="or-empezar" data-ag="cerrar">Listo</button>' +
        '<button type="button" class="or-secundario" data-ag="otra">Agregar otra</button></div></div>';
      return;
    }
    if (!titulo) { caja.innerHTML = ""; return; }
    const lista = coincidencias(dato);
    const exacta = lista.some(x => x.puntos >= 100);
    let html = "";
    if (lista.length) {
      html += '<p class="ag-resumen">' + (exacta ? "Ya la tienes:" : lista.length === 1 ? "¿Es esta?" : "¿Es alguna de estas?") + '</p>' +
        '<ul class="or-tarjetas ag-lista">' + lista.map(tarjeta).join("") + '</ul>';
    }
    if (!exacta) {
      const sinConexion = !navigator.onLine || (typeof accessToken !== "undefined" && !accessToken);
      html += '<div class="ag-nuevo">' +
        '<p class="ag-resumen">' + (lista.length ? "¿No es ninguna?" : "No está en tu catálogo.") + '</p>' +
        '<label class="ag-check"><input type="checkbox" id="recibirPendiente" checked> Marcarla como pendiente</label>' +
        '<button type="button" class="or-empezar ag-agregar" data-ag="agregar"' + (sinConexion ? " disabled" : "") + '>Agregar «' + E(titulo) + '» a tu hoja</button>' +
        (sinConexion ? '<p class="ag-nota">Necesitas conexión y haber entrado con tu cuenta para agregar a la hoja.</p>' : "") +
        '<p class="ag-error" id="recibirError" role="alert"></p>' +
      '</div>';
    }
    caja.innerHTML = html;
  }

  /* =================== Acciones =================== */
  function porTitulo(t) { return P().find(p => p.titulo === t); }

  function alTocar(e) {
    const b = e.target.closest("[data-ag]");
    if (!b) return;
    const accion = b.dataset.ag;
    if (accion === "cerrar") { cerrar(); return; }
    if (accion === "otra") {
      ultimoAgregado = "";
      dato = { titulo: "", anio: "", tmdb: "", enlace: "", original: "" };
      enlaceOriginal = "";
      const entrada = hojaEl.querySelector("#recibirEntrada");
      entrada.value = "";
      pintarOrigen();
      pintarResultado();
      entrada.focus();
      return;
    }
    if (accion === "ficha") {
      const p = porTitulo(b.dataset.titulo);
      if (!p) return;
      cerrar();
      if (typeof abrirDetalle === "function") { try { desdeAleatorio = false; } catch (err) {} abrirDetalle(p); }
      return;
    }
    if (accion === "pendiente") {
      const p = porTitulo(b.dataset.titulo);
      if (!p || typeof cambiarEstado !== "function") return;
      const ahora = !estadoDe(p).pendiente;
      cambiarEstado(p.titulo, { pendiente: ahora, vista: false, descartada: false });
      if (typeof pintar === "function") pintar();
      b.setAttribute("aria-pressed", ahora ? "true" : "false");
      b.textContent = ahora ? "✓ Pendiente" : "Pendiente";
      const linea = b.closest(".or-info").querySelector(".or-linea");
      if (linea) linea.textContent = lineaDe(p);
      if (typeof avisar === "function") avisar(ahora ? "«" + p.titulo + "» quedó en Pendientes." : "«" + p.titulo + "» ya no está en Pendientes.");
      return;
    }
    if (accion === "agregar") agregar(b);
  }

  async function agregar(boton) {
    const titulo = (dato && dato.titulo || "").trim();
    const error = hojaEl.querySelector("#recibirError");
    if (!titulo) return;
    if (porTitulo(titulo)) { error.textContent = "Ese título ya está en tu catálogo."; return; }
    const pendiente = !!(hojaEl.querySelector("#recibirPendiente") || {}).checked;
    boton.disabled = true;
    boton.textContent = "Agregando…";
    error.textContent = "";
    try {
      // Con un enlace de TMDB ya se sabe si es serie o película: Código.gs la busca donde es
      const extra = { tipo: dato.tipo || "", "año": dato.anio || "" };
      const fila = await agregarALaHoja(titulo, extra);
      // Aparece de inmediato en la app; la próxima lectura de la hoja trae lo que complete Código.gs
      const o = { _fila: fila || 0 };
      (typeof encabezados !== "undefined" && encabezados.length ? encabezados : ["titulo"]).forEach(n => { o[n] = ""; });
      o.titulo = titulo;
      Object.keys(extra).forEach(n => { if (extra[n] && n in o) o[n] = extra[n]; });
      P().push(o);
      if (typeof construirMapaTitulos === "function") construirMapaTitulos();   // su marca ya va con su clave estable
      if (pendiente && typeof cambiarEstado === "function") cambiarEstado(titulo, { pendiente: true, vista: false, descartada: false });
      if (typeof refrescarTodo === "function") refrescarTodo();
      else if (typeof pintar === "function") pintar();
      ultimoAgregado = titulo;
      if (window.Nucleo) Nucleo.emit("catalogo:agregado", { titulo: titulo, tmdb: dato.tmdb || "", tipo: dato.tipo || "" });
      pintarResultado();
      const listo = hojaEl.querySelector(".ag-hecho .or-empezar");
      if (listo) listo.focus({ preventScroll: true });
    } catch (err) {
      boton.disabled = false;
      boton.textContent = "Agregar «" + titulo + "» a tu hoja";
      const m = /(\d{3})/.exec(err && err.message || "");
      error.textContent = m && m[1] === "403" ? "Tu cuenta no tiene permiso para editar la hoja del catálogo."
        : m && m[1] === "401" ? "Tu sesión venció. Sal y vuelve a entrar para agregar."
        : "No pude agregarla a la hoja. Revisa tu conexión e inténtalo de nuevo.";
    }
  }

  // Escribe el título (y el tipo y el año, si se saben y la hoja tiene esas columnas) en una fila nueva al
  // final de la hoja; devuelve el número de fila
  async function agregarALaHoja(titulo, extra) {
    if (typeof sheetsFetch !== "function") throw new Error("Sin acceso a la hoja");
    const cols = typeof encabezados !== "undefined" && encabezados.length ? encabezados : ["titulo"];
    const valores = Object.assign({}, extra || {}, { titulo: titulo });
    const indices = Object.keys(valores).filter(n => valores[n] && cols.indexOf(n) !== -1 && cols.indexOf(n) < 26).map(n => cols.indexOf(n));
    const i = Math.max(0, cols.indexOf("titulo"));
    const fila = new Array(Math.max(i, ...indices) + 1).fill("");
    Object.keys(valores).forEach(n => { const k = n === "titulo" ? i : cols.indexOf(n); if (k !== -1 && k < 26 && valores[n]) fila[k] = valores[n]; });
    const r = await sheetsFetch("values/A:Z:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", "POST", { values: [fila] });
    const rango = r && r.updates && r.updates.updatedRange || "";
    const m = /(\d+)(?::[A-Z]+\d+)?$/.exec(rango);
    return m ? Number(m[1]) : 0;
  }

  /* =================== Entrada: menú Más y compartir desde otra app =================== */
  const btn = document.getElementById("agregarTitulo");
  if (btn) btn.addEventListener("click", () => {
    if (typeof cerrarPaneles === "function") cerrarPaneles();
    abrir(null);
  });

  const compartido = (() => {
    const q = new URLSearchParams(location.search);
    if (!PARAMS.some(k => q.has(k))) return null;
    const d = { titulo: q.get("comp_titulo") || "", texto: q.get("comp_texto") || "", enlace: q.get("comp_enlace") || "" };
    try {
      const url = new URL(location.href);
      PARAMS.forEach(k => url.searchParams.delete(k));
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (e) {}
    return d;
  })();

  if (compartido) {
    // Mientras no hay sesión, la pantalla de entrada dice qué llegó
    const nombre = interpretar(compartido).titulo;
    const tarjetaLogin = document.querySelector("#login .login-tarjeta");
    const boton = document.getElementById("btnLogin");
    if (tarjetaLogin && boton) {
      const nota = document.createElement("p");
      nota.className = "login-compartido";
      nota.setAttribute("role", "status");
      nota.textContent = nombre ? "Te compartieron «" + nombre + "». Entra y la busco en tu catálogo." : "Te compartieron algo. Entra y lo busco en tu catálogo.";
      boton.insertAdjacentElement("beforebegin", nota);
    }
    cuandoHayCatalogo(() => {                              // espera hasta 15 minutos a que entres
      const nota = document.querySelector(".login-compartido");
      if (nota) nota.remove();
      abrir(compartido);
    });
  }

  window.Recibir = { abrir, interpretar, coincidencias, cerrar };
  if (window.Nucleo) Nucleo.registrar("recibir", { version: "1.1", emite: ["catalogo:agregado"], escucha: [] });
})();
