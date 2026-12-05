/* ===== Fase 2 · Módulo «funcion»: Modo Función y tema de la película =====
   - Modo Función: al tocar «Empezar», la pantalla se oscurece y muestra «Función de las 9:40 p. m. ·
     termina a las 11:47 p. m.», con la luz del póster alrededor. La función queda guardada: Inicio
     muestra «En función» y, cuando termina, pregunta si la terminaste. Al marcarla como vista,
     Estela crítica (app-30) pregunta qué te pareció.
   - Tema de la película: la app toma el color del póster de lo que vas a ver (la función en curso o
     la propuesta de Tu Hoy): un brillo suave arriba y el color de la pestaña activa. Se apaga en Ajustes.
   Estilos en estilos-funcion.css. ===== */
(function () {
  const CLAVE = "funcion_activa";
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []) || [];
  const M = () => (window.Nucleo ? Nucleo.datos.marcas() : {}) || {};
  const escH = s => (typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const hora = ms => new Date(ms).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  const limitado = () => typeof datosLimitados === "function" && datosLimitados();
  const imagen = (url, tam) => String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, "$1" + tam + "/");
  const buscarPeli = t => P().find(p => p.titulo === t) || null;
  const serie = p => typeof esSerie === "function" ? esSerie(p) : false;

  function minutosDe(p) {
    const s = String((p && p.duracion) || "");
    const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*min/i);
    if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    const n = s.match(/^\s*(\d+)\s*$/);
    return n ? Number(n[1]) : 0;
  }
  function tiempo(min) {
    min = Math.max(0, Math.round(min));
    const h = Math.floor(min / 60), m = min % 60;
    return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
  }
  const epTexto = ep => ep ? "T" + ep.temporada + " · E" + ep.episodio + (ep.titulo ? " «" + ep.titulo + "»" : "") : "";
  const siguienteEp = p => {
    if (!window.seriesApi || !serie(p)) return null;
    if (seriesApi.asegurar) seriesApi.asegurar();
    const s = (seriesApi.lista() || []).find(x => x.titulo === p.titulo);
    const pr = s ? seriesApi.progreso(s) : null;
    return pr && pr.siguiente ? { temporada: pr.siguiente.temporada, episodio: pr.siguiente.episodio, titulo: pr.siguiente.titulo || "" } : null;
  };

  /* ---------- Colores del póster ---------- */
  const NEUTRA = [[118, 128, 150], [86, 96, 118], [46, 52, 66]];
  function paletaDe(p, alListo) {
    const hoja = typeof paletaDeTexto === "function" && typeof NOMBRE_PALETA !== "undefined" ? paletaDeTexto(p[NOMBRE_PALETA]) : [];
    if (hoja.length) { alListo(hoja, true); return; }
    alListo(NEUTRA, false);
    if (!p.portada || limitado() || typeof paletaDePoster !== "function") return;
    paletaDePoster(p.portada).then(c => { if (c && c.length) alListo(c, true); }).catch(() => {});
  }
  const CP = () => window.ColorPoster;
  // Luz de sala: mismo tono, sin pasar de una luminosidad media (el texto blanco encima sigue legible)
  function luz(rgb) {
    const c = CP();
    if (!c) return rgb;
    const [h, s, l] = c.aHsl(rgb);
    return c.deHsl(h, Math.min(1, s * 1.1 + .08), Math.min(.42, Math.max(.24, l)));
  }

  /* =================== Estado de la función =================== */
  function actual() {
    const f = leer(CLAVE, null);
    if (!f || !f.titulo || !f.fin) return null;
    if (Date.now() > f.fin + 36 * 3600e3) { guardar(CLAVE, null); return null; }   // ya pasó día y medio: se olvida
    return f;
  }
  const enCurso = f => !!f && Date.now() < f.fin;

  function empezar(p, op) {
    op = op || {};
    const ep = op.ep || (serie(p) ? siguienteEp(p) : null);
    const min = op.min || minutosDe(p) || (serie(p) ? 45 : 110);
    const ahora = new Date();
    ahora.setSeconds(0, 0);
    const f = { titulo: p.titulo, inicio: ahora.getTime(), fin: ahora.getTime() + min * 60000, min: min, ep: ep };
    guardar(CLAVE, f);
    terminada = null;
    pintarTarjeta();
    temaPeli();
    abrirPantalla();
  }

  // Termina la función: marca la película (o el episodio) como vista.
  // Una serie sin capítulos cargados no se marca entera: se abre su lista para marcar el episodio.
  const sinEpisodio = f => { const p = buscarPeli(f.titulo); return !!p && serie(p) && !f.ep; };
  function marcarVista(f) {
    const p = buscarPeli(f.titulo);
    if (!p) return;
    if (!f.ep && serie(p)) return;
    if (f.ep) {
      const caps = Object.assign({}, (M()[p.titulo] || {}).capitulos || {});
      caps[f.ep.temporada + "x" + f.ep.episodio] = true;
      cambiarEstado(p.titulo, { capitulos: caps });
    } else {
      cambiarEstado(p.titulo, { vista: true, pendiente: false });
    }
    if (typeof refrescarTodo === "function") refrescarTodo();
  }

  /* =================== Pantalla de la función =================== */
  let raiz = null, cuerpo = null, reloj = 0, focoPrevio = null, terminada = null;

  function crear() {
    if (raiz) return;
    raiz = document.createElement("div");
    raiz.id = "funcion";
    raiz.className = "fn";
    raiz.hidden = true;
    raiz.innerHTML =
      '<div class="fn-luz" aria-hidden="true"><span class="fn-luz-1"></span><span class="fn-luz-2"></span><span class="fn-luz-3"></span></div>' +
      '<div class="fn-hoja" role="dialog" aria-modal="true" aria-labelledby="fnTitulo">' +
        '<div class="fn-cabeza">' +
          '<p class="fn-marca"><span class="fn-punto" aria-hidden="true"></span>Modo Función</p>' +
          '<button type="button" class="fn-cerrar" data-fn="minimizar" aria-label="Volver a la app; la función sigue">' +
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
        '</div>' +
        '<div class="fn-cuerpo" id="fnCuerpo"></div>' +
      '</div>';
    document.body.appendChild(raiz);
    cuerpo = raiz.querySelector("#fnCuerpo");
    raiz.addEventListener("click", alClic);
    raiz.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.stopPropagation(); cerrarPantalla(); return; }
      if (e.key !== "Tab") return;
      const f = [...raiz.querySelectorAll("button:not([disabled]), a[href]")].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }

  function colorear(el, p) {
    paletaDe(p, (pal, real) => {
      const base = pal.concat(pal, pal).slice(0, 3).map(luz);
      base.forEach((c, i) => el.style.setProperty("--fn-" + (i + 1), c.join(",")));
      const c = CP();
      const acento = c ? c.conContraste(c.masVivo(pal), [12, 10, 18], 4.8) : [201, 193, 255];
      el.style.setProperty("--fn-acento", acento.join(","));
      el.classList.toggle("fn-sin-color", !real);
    });
  }

  function htmlPoster(p, clase, ancho) {
    return !limitado() && p.portada
      ? '<img class="' + clase + '" src="' + escH(imagen(p.portada, ancho)) + '" alt="" decoding="async">'
      : '<span class="' + clase + ' fn-sin-poster" aria-hidden="true">' + escH(p.titulo.charAt(0)) + '</span>';
  }

  function pintarPantalla() {
    const f = actual();
    if (terminada) { pintarFin(); return; }
    if (!f) { cerrarPantalla(); return; }
    const p = buscarPeli(f.titulo);
    if (!p) { guardar(CLAVE, null); cerrarPantalla(); return; }
    const ahora = Date.now();
    const total = Math.max(1, f.fin - f.inicio);
    const pct = Math.max(0, Math.min(100, Math.round((ahora - f.inicio) / total * 100)));
    const falta = (f.fin - ahora) / 60000, paso = (ahora - f.inicio) / 60000;
    const justwatch = "https://www.justwatch.com/mx/buscar?q=" + encodeURIComponent(p.titulo);
    let html =
      '<div class="fn-poster-marco">' + htmlPoster(p, "fn-poster", "w500") + '</div>' +
      (f.ep ? '<p class="fn-ep">' + escH(epTexto(f.ep)) + '</p>' : "") +
      '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">' + escH(p.titulo) + '</h2>';
    if (ahora < f.fin) {
      const ritual = paso < 12 ? "Silencia tu celular, apaga la luz y disfruta la función."
        : pct >= 45 && pct <= 55 ? "Vas a la mitad de la función."
        : pct >= 85 ? "Ya casi termina." : "";
      html +=
        '<p class="fn-horario">Función de las <b>' + escH(hora(f.inicio)) + '</b> · termina a las <b>' + escH(hora(f.fin)) + '</b></p>' +
        '<div class="fn-progreso" role="progressbar" aria-label="Avance de la función" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-valuetext="' + pct + ' %"><span style="width:' + pct + '%"></span></div>' +
        '<p class="fn-falta">' + (paso < 1 ? "Empieza la función" : "Faltan " + escH(tiempo(falta))) + '</p>' +
        (ritual ? '<p class="fn-ritual">' + ritual + '</p>' : "") +
        '<div class="fn-acciones">' +
          '<a class="fn-boton fn-sec" href="' + escH(justwatch) + '" target="_blank" rel="noopener">Dónde verla' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>' +
            '<span class="sr-solo"> (se abre en otra pestaña)</span></a>' +
          '<button type="button" class="fn-boton fn-sec" data-fn="ficha">Ver ficha</button>' +
        '</div>' +
        '<div class="fn-pie">' +
          '<button type="button" class="fn-boton fn-principal" data-fn="termine">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' +
            (f.ep ? "Terminé el episodio" : "Terminé") + '</button>' +
          '<button type="button" class="fn-texto-boton" data-fn="cancelar">Cancelar función</button>' +
        '</div>';
    } else {
      html +=
        '<p class="fn-horario">La función terminó a las <b>' + escH(hora(f.fin)) + '</b></p>' +
        '<p class="fn-pregunta">' + (f.ep ? "¿Terminaste el episodio?" : "¿La terminaste?") + '</p>' +
        '<div class="fn-pie">' +
          '<button type="button" class="fn-boton fn-principal" data-fn="termine">Sí, la terminé</button>' +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cancelar">No, sigue pendiente</button>' +
        '</div>';
    }
    if (cuerpo.dataset.html !== html) { cuerpo.innerHTML = html; cuerpo.dataset.html = html; }
    colorear(raiz, p);
  }

  // Después de «Terminé»: el cierre de la función y la pregunta de Estela crítica
  function pintarFin() {
    const t = terminada, p = buscarPeli(t.titulo);
    if (!p) { terminada = null; cerrarPantalla(); return; }
    const sig = t.ep ? siguienteEp(p) : null;
    if (sinEpisodio(t)) {
      cuerpo.innerHTML =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">¿Qué episodio de «' + escH(p.titulo) + '» viste?</h2>' +
        '<p class="fn-horario">Márcalo en tu lista de capítulos para saber dónde vas.</p>' +
        '<div class="fn-pie">' +
          (window.seriesApi ? '<button type="button" class="fn-boton fn-principal" data-fn="capitulos">Marcar el episodio</button>' : "") +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Listo</button>' +
        '</div>';
      cuerpo.dataset.html = "";
      colorear(raiz, p);
      return;
    }
    const html =
      '<p class="fn-fin" aria-hidden="true">Fin</p>' +
      '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">' + (t.ep ? "Terminaste " + escH(epTexto(t.ep)) : "¿Qué te pareció «" + escH(p.titulo) + "»?") + '</h2>' +
      '<p class="fn-horario">' + (t.ep ? escH(p.titulo) + (sig ? " · sigue " + escH(epTexto(sig)) : " · ¡vas al día!") : "Quedó en tus vistas. Estela te ayuda a escribir tu reseña.") + '</p>' +
      '<div class="fn-pie">' +
        (t.ep
          ? (sig ? '<button type="button" class="fn-boton fn-principal" data-fn="siguiente">Empezar el siguiente</button>' : "") +
            '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Listo</button>'
          : '<button type="button" class="fn-boton fn-principal" data-fn="contar">Contar ahora</button>' +
            '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Mañana</button>') +
      '</div>';
    cuerpo.innerHTML = html;
    cuerpo.dataset.html = "";
    colorear(raiz, p);
  }

  function abrirPantalla() {
    crear();
    if (raiz.hidden) focoPrevio = document.activeElement;
    pintarPantalla();
    if (!actual() && !terminada) return;
    raiz.hidden = false;
    document.body.classList.add("funcion-abierta");
    requestAnimationFrame(() => raiz.classList.add("abierto"));
    clearInterval(reloj);
    reloj = setInterval(() => { if (!document.hidden && !terminada) pintarPantalla(); }, 15000);
    setTimeout(() => { const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true }); }, 60);
  }

  function cerrarPantalla() {
    clearInterval(reloj);
    if (!raiz || raiz.hidden) return;
    raiz.classList.remove("abierto");
    setTimeout(() => { raiz.hidden = true; document.body.classList.remove("funcion-abierta"); }, 260);
    const tarjeta = document.querySelector("#enFuncion .ef-tarjeta");
    const destino = focoPrevio && document.contains(focoPrevio) && focoPrevio.offsetParent !== null ? focoPrevio : tarjeta;
    if (destino && destino.focus) destino.focus({ preventScroll: true });
  }

  function alClic(e) {
    const b = e.target.closest("[data-fn]");
    if (!b) return;
    const f = actual(), accion = b.dataset.fn;
    if (accion === "minimizar") { if (terminada) terminada = null; cerrarPantalla(); return; }
    if (accion === "ficha") {
      const p = f && buscarPeli(f.titulo);
      cerrarPantalla();
      if (p) setTimeout(() => { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); }, 280);
      return;
    }
    if (accion === "termine" && f) {
      marcarVista(f);
      guardar(CLAVE, null);
      terminada = { titulo: f.titulo, ep: f.ep };
      pintarTarjeta(); temaPeli();
      pintarFin();
      const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true });
      return;
    }
    if (accion === "cancelar") {
      guardar(CLAVE, null);
      pintarTarjeta(); temaPeli();
      if (typeof avisar === "function" && f) avisar("Función cancelada: «" + f.titulo + "» sigue en tus pendientes");
      cerrarPantalla();
      return;
    }
    if (accion === "contar") {
      const t = terminada; terminada = null;
      cerrarPantalla();
      if (t && window.EstelaCritica) setTimeout(() => EstelaCritica.abrir(t.titulo), 280);
      return;
    }
    if (accion === "siguiente") {
      const p = terminada && buscarPeli(terminada.titulo);
      terminada = null;
      if (p) empezar(p);
      return;
    }
    if (accion === "capitulos") {
      const t = terminada; terminada = null;
      cerrarPantalla();
      if (t && window.seriesApi) setTimeout(() => seriesApi.abrir(t.titulo), 280);
      return;
    }
    if (accion === "cerrarFin") { terminada = null; cerrarPantalla(); }
  }

  /* =================== «En función» en Inicio =================== */
  function pintarTarjeta() {
    const inicio = document.getElementById("inicioBloques");
    if (!inicio) return;
    let sec = document.getElementById("enFuncion");
    const f = actual();
    const p = f && enCurso(f) ? buscarPeli(f.titulo) : null;
    document.body.classList.toggle("con-funcion", !!p);
    if (!p) { if (sec) { sec.hidden = true; sec.innerHTML = ""; sec.dataset.html = ""; } return; }
    if (!sec) {
      sec = document.createElement("section");
      sec.id = "enFuncion";
      sec.className = "en-funcion solo-catalogo";
      sec.dataset.zona = "inicio";
      sec.setAttribute("aria-label", "Función en curso");
      const decision = document.getElementById("decision");
      inicio.insertBefore(sec, decision || inicio.firstChild);
      sec.addEventListener("click", ev => { if (ev.target.closest("[data-ef]")) abrirPantalla(); });
    }
    const pct = Math.max(0, Math.min(100, Math.round((Date.now() - f.inicio) / Math.max(1, f.fin - f.inicio) * 100)));
    const html =
      '<button type="button" class="ef-tarjeta" data-ef="abrir">' +
        htmlPoster(p, "ef-poster", "w185") +
        '<span class="ef-texto">' +
          '<span class="ef-marca"><span class="fn-punto" aria-hidden="true"></span>En función</span>' +
          '<span class="ef-titulo">' + escH(p.titulo) + (f.ep ? ' <span class="ef-ep">' + escH(epTexto(f.ep)) + '</span>' : "") + '</span>' +
          '<span class="ef-dato">Termina a las ' + escH(hora(f.fin)) + ' · faltan ' + escH(tiempo((f.fin - Date.now()) / 60000)) + '</span>' +
        '</span>' +
        '<span class="ef-volver" aria-hidden="true">Volver</span>' +
        '<span class="ef-barra" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
      '</button>';
    sec.hidden = false;
    if (sec.dataset.html !== html) { sec.innerHTML = html; sec.dataset.html = html; }
    colorear(sec, p);
  }

  /* ---------- Avisos para la bandeja de Tu Hoy (app-27) ---------- */
  function avisos() {
    pintarTarjeta();   // Tu Hoy pinta la bandeja: la tarjeta «En función» se pone al día al mismo tiempo
    const f = actual();
    if (!f || enCurso(f)) return [];
    const ayer = new Date(f.inicio).toDateString() !== new Date().toDateString();
    const nombre = f.ep ? "el episodio " + epTexto(f.ep).replace(/ «.*»$/, "") + " de «" + f.titulo + "»"
      : sinEpisodio(f) ? "el episodio de «" + f.titulo + "»" : "«" + f.titulo + "»";
    const cuando = (ayer ? "Ayer empezó tu función a las " : "Tu función empezó a las ") + hora(f.inicio);
    return [{
      id: "funcion:" + f.titulo + "|" + f.inicio, tipo: "funcion", prioridad: 95, funcion: true, titulo: f.titulo,
      html: "<b>¿Terminaste " + escH(nombre) + "?</b> " + escH(/\.$/.test(cuando) ? cuando : cuando + "."),
      accion: "Sí"
    }];
  }
  // Respuesta desde la bandeja: «Sí» marca como vista y pregunta qué te pareció; quitar el aviso es «no»
  function responder(si) {
    const f = actual();
    if (!f) return;
    guardar(CLAVE, null);
    if (si && sinEpisodio(f)) {
      if (window.seriesApi) setTimeout(() => seriesApi.abrir(f.titulo), 120);
    } else if (si) {
      marcarVista(f);
      if (!f.ep && window.EstelaCritica) setTimeout(() => EstelaCritica.abrir(f.titulo), 120);
      else if (typeof avisar === "function") avisar("Marcado como visto");
    } else if (typeof avisar === "function") avisar("«" + f.titulo + "» sigue en tus pendientes");
    pintarTarjeta(); temaPeli();
  }

  /* =================== Tema de la película =================== */
  const temaActivo = () => { try { return localStorage.getItem("tema_pelicula") !== "no"; } catch (e) { return true; } };
  let temaTitulo = "";
  function temaPeli() {
    const body = document.body;
    const f = actual();
    let p = f && enCurso(f) ? buscarPeli(f.titulo) : null;
    if (!p && window.TuHoy && TuHoy.actual) { const x = TuHoy.actual(); p = x && x.p; }
    if (!temaActivo() || !p || body.classList.contains("contraste-alto")) {
      body.classList.remove("tema-peli");
      temaTitulo = "";
      return;
    }
    temaTitulo = p.titulo;
    paletaDe(p, (pal, real) => {
      if (temaTitulo !== p.titulo) return;
      if (!real) { body.classList.remove("tema-peli"); return; }
      const c = CP();
      if (!c) return;
      const oscuro = body.classList.contains("oscuro");
      const acento = c.masVivo(pal);
      const fondoNav = oscuro ? [28, 28, 30] : [255, 255, 255];
      const st = body.style;
      // Brillo del fondo: el tono del póster con color suficiente para notarse, sin aclarar de más
      const brillo = rgb => { const [h, s2, l] = c.aHsl(rgb); return c.deHsl(h, Math.max(.5, Math.min(1, s2 * 1.15)), Math.min(.6, Math.max(.45, l))); };
      const orden = [acento].concat(pal.filter(x => x !== acento));
      st.setProperty("--peli-1", brillo(orden[0]).join(","));
      st.setProperty("--peli-2", brillo(orden[1] || orden[0]).join(","));
      st.setProperty("--peli-texto", "rgb(" + c.conContraste(acento, fondoNav, 4.6).join(",") + ")");
      body.classList.add("tema-peli");
    });
  }

  /* =================== Conexiones =================== */
  // «Empezar función» en la ficha (app-26) y cualquier botón con data-funcion
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-funcion]");
    if (!b) return;
    const p = buscarPeli(b.dataset.funcion);
    if (!p) return;
    e.preventDefault();
    const modal = document.getElementById("modal");
    const abierta = modal && modal.classList.contains("abierto");
    if (abierta && typeof cerrarDetalle === "function") cerrarDetalle();
    setTimeout(() => empezar(p), abierta ? 240 : 0);
  });

  // El ajuste «Tema de la película» (panel de opciones)
  (function ajuste() {
    const chk = document.getElementById("temaPeliOn");
    if (!chk) return;
    chk.checked = temaActivo();
    chk.addEventListener("change", () => {
      try { localStorage.setItem("tema_pelicula", chk.checked ? "si" : "no"); } catch (e) {}
      temaPeli();
    });
  })();

  function refrescar() { pintarTarjeta(); temaPeli(); if (raiz && !raiz.hidden && !terminada) pintarPantalla(); }
  if (window.Nucleo && Nucleo.on) {
    Nucleo.on("marcas:cambiadas", refrescar);
    Nucleo.on("tuhoy:propuesta", () => temaPeli());
    Nucleo.on("tema:cambiado", () => temaPeli());
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refrescar(); });
  // Al pasar la hora de término, la tarjeta se va y la bandeja pregunta
  let estabaEnCurso = enCurso(actual());
  setInterval(() => {
    if (document.hidden) return;
    pintarTarjeta();
    const ahora = enCurso(actual());
    if (ahora !== estabaEnCurso) { estabaEnCurso = ahora; temaPeli(); if (window.TuHoy && TuHoy.pintar) TuHoy.pintar(); }
  }, 60000);
  // El tema claro/oscuro cambia la clase del body: el color de la pestaña se recalcula
  let temaOscuro = document.body.classList.contains("oscuro");
  new MutationObserver(() => {
    const oscuro = document.body.classList.contains("oscuro");
    if (oscuro !== temaOscuro) { temaOscuro = oscuro; temaPeli(); }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  setTimeout(refrescar, 0);

  window.ModoFuncion = { empezar, abrir: abrirPantalla, actual, avisos, responder, temaPeli };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("funcion", { version: "1.0", emite: [], escucha: ["marcas:cambiadas", "tuhoy:propuesta", "tema:cambiado"] });
})();
