/* ===== Fase 2 · Módulo «funcion»: Modo Función (la sala) y tema de la película =====
   - «Ver película» (en la ficha, el Oráculo, Tu Hoy o Estela) abre la sala: la pantalla se oscurece,
     la película se pone ahí mismo (columna «link» de la hoja) con la luz del póster alrededor, y abajo
     «Función de las 9:40 p. m. · termina a las 11:47 p. m.» con su avance. La función queda guardada:
     Inicio muestra «En función» y, cuando termina, pregunta si la terminaste. Al marcarla como vista,
     Estela crítica (app-30) pregunta qué te pareció. Si ya la habías visto, se guarda la nueva fecha.
   - Con «×» la sala se vuelve una barra abajo y la película sigue sonando mientras usas la app.
   - Sin enlace en la hoja, la sala muestra el póster y un solo botón: «Dónde verla».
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
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : new Date().toISOString().slice(0, 10));
  // El enlace para verla aquí mismo (columna «link»), el mismo que usaba el reproductor flotante
  const urlDe = p => (p && typeof urlReproducible === "function" ? urlReproducible(p.link) : "");
  const esYoutube = u => /youtube\.com\/embed/.test(u);
  // El nombre del botón que abre la sala, igual en toda la app: «Ver película» si hay enlace, «Seguir» en una
  // serie que vas viendo y «Empezar» si no hay enlace (la función corre y la sala dice dónde verla)
  const etiqueta = (p, seguir) => seguir ? "Seguir" : urlDe(p) ? (serie(p) ? "Ver episodio" : "Ver película") : "Empezar";
  // Sin enlace: la página de TMDB con sus plataformas (columna donde_ver_link) o la búsqueda en JustWatch
  function dondeVer(p) {
    const lista = String(p.donde_ver || p.plataformas || "").split(/[;,]/).map(x => x.trim()).filter(Boolean).slice(0, 3);
    const enlace = String(p.donde_ver_link || "").trim();
    return {
      url: /^https:\/\//.test(enlace) ? enlace : "https://www.justwatch.com/mx/buscar?q=" + encodeURIComponent(p.titulo),
      texto: lista.length ? "Está en " + (lista.length === 1 ? lista[0] : lista.slice(0, -1).join(", ") + " y " + lista[lista.length - 1]) + "." : ""
    };
  }
  const svg = (d, tam, grueso) => '<svg viewBox="0 0 24 24" width="' + (tam || 18) + '" height="' + (tam || 18) + '" fill="none" stroke="currentColor" stroke-width="' + (grueso || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICONOS = {
    play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    listo: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18, 2.4),
    cerrar: svg('<path d="M6 6l12 12M18 6L6 18"/>', 22),
    externo: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 16),
    completa: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 20),
    ajustar: svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>', 16),
    agrandar: svg('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', 20)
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

  // Empieza la función y pone la película. Si esa misma película ya está en función, solo se vuelve a la sala.
  function empezar(p, op) {
    op = op || {};
    let f = actual();
    if (!(f && enCurso(f) && f.titulo === p.titulo && !op.ep)) {
      const ep = op.ep || (serie(p) ? siguienteEp(p) : null);
      const min = op.min || minutosDe(p) || (serie(p) ? 45 : 110);
      const ahora = new Date();
      ahora.setSeconds(0, 0);
      f = { titulo: p.titulo, inicio: ahora.getTime(), fin: ahora.getTime() + min * 60000, min: min, ep: ep };
      if (!ep && !serie(p) && typeof estadoDe === "function" && estadoDe(p).vista) f.otraVez = true;
      guardar(CLAVE, f);
      // Tu Hoy se pone al día (con una función en curso no hay «Sigue tu maratón» ni «¿Terminaste…?»)
      if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }
    }
    terminada = null;
    pintarTarjeta();
    temaPeli();
    const conPelicula = op.pelicula !== false && ponerPelicula(p);
    abrirPantalla();
    // «Ver película» la abre directo en pantalla completa (el toque cuenta como permiso del navegador)
    if (conPelicula && op.completa !== false) pantallaCompleta();
  }

  // «Ver película» desde la ficha o Estela: se cierra la ficha y empieza la función con la película
  function ver(p, op) {
    const modal = document.getElementById("modal");
    const abierta = modal && modal.classList.contains("abierto");
    if (abierta && typeof cerrarDetalle === "function") cerrarDetalle();
    setTimeout(() => empezar(p, op), abierta ? 240 : 0);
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
    } else if (estadoDe(p).vista) {
      // Ya estaba vista: la volviste a ver. Se guarda la fecha de hoy en su historial (una vez por día).
      const m = M()[p.titulo] || {}, hoy = hoyIso();
      const h = Array.isArray(m.historial) ? m.historial : [];
      if (!h.some(e => e && e.a === "vista" && String(e.f).slice(0, 10) === hoy)) {
        Nucleo.datos.marcas()[p.titulo] = Object.assign({}, m, { historial: h.concat({ f: hoy, a: "vista" }).slice(-30) });
        if (typeof programarGuardado === "function") programarGuardado();
      }
    } else {
      cambiarEstado(p.titulo, { vista: true, pendiente: false });
    }
    if (typeof refrescarTodo === "function") refrescarTodo();
  }

  /* =================== La sala: pantalla de la función =================== */
  let raiz = null, hoja = null, pantalla = null, cuerpo = null, barra = null;
  let reloj = 0, focoPrevio = null, terminada = null, video = null, claveCuerpo = "", cierres = 0;
  let ajuste = null, observador = null;   // «Ajustar pantalla» (abajo)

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
          '<button type="button" class="fn-cerrar fn-completa" data-fn="completa" aria-label="Ver la película en pantalla completa" title="Pantalla completa" hidden>' + ICONOS.completa + '</button>' +
          '<button type="button" class="fn-cerrar" data-fn="minimizar" aria-label="Volver a la app; la función sigue" title="Volver a la app">' + ICONOS.cerrar + '</button>' +
        '</div>' +
        // La película va aquí y no se vuelve a crear mientras dura (si se recreara, empezaría de nuevo)
        '<div class="fn-pantalla" id="fnPantalla" hidden></div>' +
        '<div class="fn-cuerpo" id="fnCuerpo"></div>' +
        '<div class="fn-barra-mini" id="fnBarraMini" hidden></div>' +
      '</div>';
    document.body.appendChild(raiz);
    hoja = raiz.querySelector(".fn-hoja");
    pantalla = raiz.querySelector("#fnPantalla");
    cuerpo = raiz.querySelector("#fnCuerpo");
    barra = raiz.querySelector("#fnBarraMini");
    raiz.addEventListener("click", alClic);
    raiz.addEventListener("keydown", e => {
      if (raiz.classList.contains("minimizada")) return;
      if (e.key === "Escape") { e.stopPropagation(); if (ajuste) cerrarAjuste(false); else minimizar(); return; }
      if (e.key !== "Tab") return;
      const f = [...raiz.querySelectorAll("button:not([disabled]), a[href]")].filter(x => x.offsetParent !== null && !barra.contains(x));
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

  /* ---------- La película ---------- */
  function ponerPelicula(p) {
    const url = urlDe(p);
    if (!url) return false;
    crear();
    if (video && video.titulo === p.titulo) return true;
    quitarPelicula();
    // El reproductor flotante de los tráileres se cierra: una sola cosa sonando a la vez
    const flotante = document.getElementById("miniReproductor");
    if (flotante) { flotante.remove(); document.body.classList.remove("con-reproductor"); }
    const src = esYoutube(url) ? url + (url.includes("?") ? "&" : "?") + "autoplay=1" : url;
    pantalla.innerHTML = '<div class="fn-recorte"><iframe src="' + escH(src) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="' + escH(p.titulo) + '"></iframe></div>';
    pantalla.hidden = false;
    video = { titulo: p.titulo, url: url, original: String(p.link || "").trim(), marco: esYoutube(url) ? null : marcoDe(url) };
    aplicarMarco();
    vigilarTamano();
    raiz.classList.add("con-video");
    raiz.querySelector(".fn-completa").hidden = !document.fullscreenEnabled;
    claveCuerpo = "";
    return true;
  }

  function quitarPelicula() {
    if (!video || !pantalla) return;
    ajuste = null;
    raiz.classList.remove("ajustando");
    salirDePantallaCompleta();
    pantalla.innerHTML = "";
    pantalla.hidden = true;
    pantalla.removeAttribute("style");
    pantalla.classList.remove("con-forma");
    video = null;
    raiz.classList.remove("con-video");
    raiz.querySelector(".fn-completa").hidden = true;
    claveCuerpo = "";
  }

  function pantallaCompleta() {
    if (!pantalla || !pantalla.requestFullscreen) return;
    pantalla.requestFullscreen().then(() => {
      try { if (screen.orientation && screen.orientation.lock && matchMedia("(pointer: coarse)").matches) screen.orientation.lock("landscape").catch(() => {}); } catch (e) {}
    }).catch(() => {});
  }
  function salirDePantallaCompleta() {
    try { if (document.fullscreenElement && pantalla && pantalla.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {}); } catch (e) {}
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch (e) {} }
  });

  /* ---------- «Ajustar pantalla»: que se vea solo el reproductor ---------- */
  // Muchas páginas ponen el reproductor entre su barra de arriba y su menú del costado. La app no puede
  // tocar esa página (es de otro sitio: tampoco puede apretar su botón de play), pero sí acercarla y
  // recortarla. Lo que elijas se guarda por sitio y se aplica solo la próxima vez:
  // { v: [ancho, alto] con que se dibuja la página, r: [x, y, ancho, alto] del reproductor en ella }.
  // La página siempre se dibuja del mismo tamaño y se escala para caber: no se reacomoda en cada aparato.
  const sitioDe = url => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  // En el celular la página se acomoda distinto que en la computadora: cada tipo de aparato tiene su ajuste
  const claseAparato = () => Math.min(screen.width || innerWidth, screen.height || innerHeight) < 600 ? "cel" : "compu";
  const claveMarco = url => { const s = sitioDe(url); return s ? s + "|" + claseAparato() : ""; };
  function marcos() {
    const m = M();
    return m.__salaMarcos && typeof m.__salaMarcos === "object" ? m.__salaMarcos : leer("sala_marcos", {});
  }
  function marcoDe(url) {
    const x = marcos()[claveMarco(url)];
    const bien = a => Array.isArray(a) && a.every(n => typeof n === "number" && isFinite(n));
    return x && bien(x.v) && x.v.length === 2 && bien(x.r) && x.r.length === 4 && x.r[2] >= 40 && x.r[3] >= 30 ? x : null;
  }
  function guardarMarco(url, marco) {
    const clave = claveMarco(url);
    if (!clave) return;
    const todos = Object.assign({}, marcos());
    if (marco) todos[clave] = marco; else delete todos[clave];
    guardar("sala_marcos", todos);
    // Con tus marcas viaja a tus otros aparatos (en Drive, como el resto de tus marcas)
    if (window.Nucleo && Nucleo.datos.marcas()) {
      Nucleo.datos.marcas().__salaMarcos = todos;
      if (typeof programarGuardado === "function") programarGuardado();
    }
  }

  const cajaVideo = () => pantalla && pantalla.querySelector(".fn-recorte");

  // Dibuja la página: con ajuste guardado, el reproductor ocupa la pantalla (sin deformarse) y lo demás
  // queda fuera; mientras se ajusta, la página completa con el recuadro encima.
  function aplicarMarco() {
    if (pantalla) pantalla.classList.toggle("con-forma", !!(video && video.marco && !ajuste));
    if (ajuste) { pintarAjuste(); return; }
    const caja = cajaVideo(), ifr = caja && caja.querySelector("iframe");
    if (!ifr || !video) return;
    const m = video.marco;
    if (!m) { ifr.removeAttribute("style"); caja.classList.remove("con-marco"); return; }
    const W = caja.clientWidth, H = caja.clientHeight;
    const [V, A] = m.v, [x, y, w, h] = m.r;
    // La altura que pide el reproductor a este ancho (el CSS la limita a la altura normal de la pantalla)
    if (W) pantalla.style.setProperty("--fn-alto-video", Math.round(W * h / w) + "px");
    ifr.style.width = V + "px"; ifr.style.height = A + "px";
    caja.classList.add("con-marco");
    if (!W || !H) return;   // la sala aún no se ve: se acomoda al aparecer (vigilarTamano)
    const s = Math.min(W / w, H / h);
    ifr.style.transform = "translate(" + ((W - w * s) / 2 - x * s) + "px," + ((H - h * s) / 2 - y * s) + "px) scale(" + s + ")";
    ifr.style.clipPath = "inset(" + y + "px " + Math.max(0, V - x - w) + "px " + Math.max(0, A - y - h) + "px " + x + "px)";
  }

  // Pantalla completa, girar el celular o cambiar el tamaño de la ventana: el reproductor vuelve a caber
  function vigilarTamano() {
    if (observador || typeof ResizeObserver !== "function") return;
    observador = new ResizeObserver(() => { if (video) aplicarMarco(); });
    observador.observe(pantalla);
  }

  // Mientras se ajusta: la página completa, escalada para caber, y encima un recuadro cuyos bordes se
  // arrastran; lo que queda fuera del recuadro se oscurece.
  function vistaAjuste() {
    const caja = cajaVideo(), a = ajuste;
    const W = (caja && caja.clientWidth) || 1, H = (caja && caja.clientHeight) || 1, M = 18;
    const s = Math.max(0.05, Math.min((W - 2 * M) / a.V, (H - 2 * M) / a.A));
    return { s: s, tx: (W - a.V * s) / 2, ty: (H - a.A * s) / 2 };
  }
  function pintarAjuste() {
    const a = ajuste, caja = cajaVideo(), ifr = caja && caja.querySelector("iframe");
    if (!a || !ifr) return;
    const v = vistaAjuste();
    ifr.style.width = a.V + "px"; ifr.style.height = a.A + "px";
    ifr.style.transform = "translate(" + v.tx + "px," + v.ty + "px) scale(" + v.s + ")";
    ifr.style.clipPath = "";
    caja.classList.add("con-marco");
    const m = pantalla.querySelector(".fn-aj-marco");
    if (!m) return;
    const [x, y, w, h] = a.r;
    m.style.left = (v.tx + x * v.s) + "px"; m.style.top = (v.ty + y * v.s) + "px";
    m.style.width = (w * v.s) + "px"; m.style.height = (h * v.s) + "px";
  }
  // Mueve un borde (t, b, l, r), una esquina (tl, tr, bl, br) o el recuadro completo (m), en pixeles de la página
  function moverBorde(borde, dx, dy) {
    const a = ajuste;
    if (!a) return;
    const lim = (n, lo, hi) => Math.max(lo, Math.min(hi, n)), MIN_W = 80, MIN_H = 45;
    let [x, y, w, h] = a.r, x2 = x + w, y2 = y + h;
    if (borde === "m") { x = lim(x + dx, 0, a.V - w); y = lim(y + dy, 0, a.A - h); x2 = x + w; y2 = y + h; }
    else {
      if (/l/.test(borde)) x = lim(x + dx, 0, x2 - MIN_W);
      if (/r/.test(borde)) x2 = lim(x2 + dx, x + MIN_W, a.V);
      if (/t/.test(borde)) y = lim(y + dy, 0, y2 - MIN_H);
      if (/b/.test(borde)) y2 = lim(y2 + dy, y + MIN_H, a.A);
    }
    a.r = [x, y, x2 - x, y2 - y];
    pintarAjuste();
  }

  const BORDES = [
    ["t", "Borde de arriba"], ["b", "Borde de abajo"], ["l", "Borde izquierdo"], ["r", "Borde derecho"],
    ["tl", "Esquina de arriba a la izquierda"], ["tr", "Esquina de arriba a la derecha"],
    ["bl", "Esquina de abajo a la izquierda"], ["br", "Esquina de abajo a la derecha"]
  ];
  function abrirAjuste() {
    const caja = cajaVideo();
    if (!video || !caja || ajuste) return;
    salirDePantallaCompleta();
    const W = caja.clientWidth, H = caja.clientHeight, m = video.marco;
    // Sin ajuste, la página se dibuja un poco más alta que la pantalla: así cabe completo un reproductor grande
    const V = m ? m.v[0] : Math.round(W), A = m ? m.v[1] : Math.max(Math.round(H), Math.round(W * 0.75));
    ajuste = { V: V, A: A, r: m ? m.r.slice() : [0, 0, V, A] };
    const capa = document.createElement("div");
    capa.className = "fn-ajuste";
    capa.innerHTML = '<div class="fn-aj-marco">' +
      '<button type="button" class="fn-aj-mover" data-borde="m" aria-label="Recuadro completo: con las flechas lo mueves"></button>' +
      BORDES.map(([k, t]) => '<button type="button" class="fn-aj-asa fn-aj-' + k + '" data-borde="' + k + '" aria-label="' + t + ': muévelo con las flechas"></button>').join("") +
      '</div>';
    pantalla.appendChild(capa);
    raiz.classList.add("ajustando");
    // Arrastrar con el dedo o el ratón: se mide desde donde empezó (el borde no se despega del dedo)
    let arrastre = null;
    capa.addEventListener("pointerdown", e => {
      const asa = e.target.closest("[data-borde]");
      if (!asa || !ajuste) return;
      e.preventDefault();
      capa.setPointerCapture(e.pointerId);
      arrastre = { id: e.pointerId, borde: asa.dataset.borde, x: e.clientX, y: e.clientY, r: ajuste.r.slice() };
    });
    capa.addEventListener("pointermove", e => {
      if (!arrastre || e.pointerId !== arrastre.id || !ajuste) return;
      const s = vistaAjuste().s;
      ajuste.r = arrastre.r.slice();
      moverBorde(arrastre.borde, (e.clientX - arrastre.x) / s, (e.clientY - arrastre.y) / s);
    });
    const soltar = e => { if (arrastre && e.pointerId === arrastre.id) arrastre = null; };
    capa.addEventListener("pointerup", soltar);
    capa.addEventListener("pointercancel", soltar);
    capa.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); cerrarAjuste(true); return; }
      const asa = e.target.closest("[data-borde]");
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!asa || !d || !ajuste) return;
      e.preventDefault();
      const paso = (e.shiftKey ? 20 : 4) / vistaAjuste().s;
      moverBorde(asa.dataset.borde, d[0] * paso, d[1] * paso);
    });
    claveCuerpo = "";
    pintarPantalla();   // abajo aparece la barra del ajuste: Ver todo · Cancelar · Listo
    pintarAjuste();
    const primero = capa.querySelector('[data-borde="t"]');
    if (primero) primero.focus({ preventScroll: true });
  }

  // Listo: se guarda el recuadro. Si abarca la página completa, el sitio queda sin ajuste.
  function cerrarAjuste(guardarlo) {
    const a = ajuste;
    if (!a) return;
    ajuste = null;
    raiz.classList.remove("ajustando");
    const capa = pantalla.querySelector(".fn-ajuste");
    if (capa) capa.remove();
    if (guardarlo && video) {
      const [x, y, w, h] = a.r;
      const todo = w >= a.V * 0.98 && h >= a.A * 0.98;
      video.marco = todo ? null : { v: [Math.round(a.V), Math.round(a.A)], r: [x, y, w, h].map(n => Math.round(n)) };
      guardarMarco(video.url, video.marco);
      if (typeof avisar === "function") avisar(video.marco ? "Listo: este sitio se verá así cada vez" : "Listo: este sitio se verá completo");
    }
    aplicarMarco();
    claveCuerpo = "";
    pintarPantalla();
    const b = raiz.querySelector('[data-fn="ajustar"]');
    if (b) b.focus({ preventScroll: true });
  }
  function ajusteVerTodo() {
    if (!ajuste) return;
    ajuste.r = [0, 0, ajuste.V, ajuste.A];
    pintarAjuste();
  }

  /* ---------- Lo que se ve debajo de la película ---------- */
  function htmlHerramientas() {
    const yt = esYoutube(video.url);
    if (ajuste) return '<div class="fn-aj-barra" role="group" aria-label="Ajustar pantalla">' +
        '<p class="fn-aj-ayuda">Mueve los bordes hasta que solo quede la película. La app lo recuerda para este sitio.</p>' +
        '<div class="fn-herramientas">' +
          '<button type="button" class="fn-herr" data-fn="ajTodo">Ver todo</button>' +
          '<button type="button" class="fn-herr" data-fn="ajCancelar">Cancelar</button>' +
          '<button type="button" class="fn-herr fn-aj-listo" data-fn="ajListo">' + ICONOS.listo + '<span>Listo</span></button>' +
        '</div></div>';
    return '<div class="fn-herramientas">' +
        (yt ? "" : '<button type="button" class="fn-herr" data-fn="ajustar">' + ICONOS.ajustar + '<span>Ajustar pantalla</span></button>') +
        '<a class="fn-herr" href="' + escH(video.original || video.url) + '" target="_blank" rel="noopener">' + ICONOS.externo + '<span>Abrir aparte</span><span class="sr-solo"> (en otra pestaña)</span></a>' +
      '</div>' +
      (yt ? "" : '<p class="fn-aviso">' + (document.fullscreenEnabled ? "Para volver a la pantalla completa, toca el botón de arriba. " : "") + "¿Se ve en blanco? Usa «Abrir aparte».</p>");
  }

  // Sin la película puesta: un solo botón para verla (o, sin enlace, para saber dónde)
  function htmlVer(p) {
    if (urlDe(p)) return '<div class="fn-pie"><button type="button" class="fn-boton fn-principal" data-fn="ver">' + ICONOS.play + etiqueta(p) + '</button></div>';
    const d = dondeVer(p);
    return '<div class="fn-pie"><a class="fn-boton fn-principal" href="' + escH(d.url) + '" target="_blank" rel="noopener">Dónde verla' + ICONOS.externo + '<span class="sr-solo"> (se abre en otra pestaña)</span></a>' +
      (d.texto ? '<p class="fn-nota">' + escH(d.texto) + '</p>' : "") + '</div>';
  }

  function htmlCuerpo(f, p, corriendo) {
    let html = (video ? htmlHerramientas() : '<div class="fn-poster-marco">' + htmlPoster(p, "fn-poster", "w500") + '</div>') +
      (f.ep ? '<p class="fn-ep">' + escH(epTexto(f.ep)) + '</p>' : "") +
      '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">' + escH(p.titulo) + '</h2>';
    if (corriendo) {
      html +=
        '<p class="fn-horario">Función de las <b>' + escH(hora(f.inicio)) + '</b> · termina a las <b>' + escH(hora(f.fin)) + '</b></p>' +
        '<div class="fn-progreso" role="progressbar" aria-label="Avance de la función" aria-valuemin="0" aria-valuemax="100"><span></span></div>' +
        '<p class="fn-falta"></p>' +
        (video ? "" : '<p class="fn-ritual" hidden></p>' + htmlVer(p)) +
        '<div class="fn-pie' + (video ? " fn-pie-fila" : "") + '">' +
          '<button type="button" class="fn-boton ' + (video ? "fn-principal" : "fn-sec") + '" data-fn="termine">' + ICONOS.listo + (f.ep ? "Terminé el episodio" : "Terminé") + '</button>' +
          '<button type="button" class="fn-texto-boton" data-fn="cancelar">Cancelar función</button>' +
        '</div>';
    } else {
      html +=
        '<p class="fn-horario">La función terminó a las <b>' + escH(hora(f.fin)) + '</b></p>' +
        '<p class="fn-pregunta">' + (f.ep ? "¿Terminaste el episodio?" : "¿La terminaste?") + '</p>' +
        '<div class="fn-pie">' +
          '<button type="button" class="fn-boton fn-principal" data-fn="termine">Sí, la terminé</button>' +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cancelar">' + (f.otraVez ? "No la terminé" : "No, sigue pendiente") + '</button>' +
        '</div>';
    }
    return html;
  }

  // Avance, «Faltan…» y la frase del ritual se actualizan sin volver a pintar (el foco no se pierde)
  function actualizarTiempos(f) {
    const ahora = Date.now();
    const pct = Math.max(0, Math.min(100, Math.round((ahora - f.inicio) / Math.max(1, f.fin - f.inicio) * 100)));
    const falta = (f.fin - ahora) / 60000, paso = (ahora - f.inicio) / 60000;
    const barraAvance = cuerpo.querySelector(".fn-progreso");
    if (barraAvance) {
      barraAvance.setAttribute("aria-valuenow", pct);
      barraAvance.setAttribute("aria-valuetext", pct + " %");
      barraAvance.firstChild.style.width = pct + "%";
    }
    const texto = cuerpo.querySelector(".fn-falta");
    if (texto) texto.textContent = paso < 1 ? "Empieza la función" : "Faltan " + tiempo(falta);
    const ritual = cuerpo.querySelector(".fn-ritual");
    if (ritual) {
      const r = paso < 12 ? "Silencia tu celular, apaga la luz y disfruta la función."
        : pct >= 45 && pct <= 55 ? "Vas a la mitad de la función." : pct >= 85 ? "Ya casi termina." : "";
      if (ritual.textContent !== r) ritual.textContent = r;
      ritual.hidden = !r;
    }
  }

  function pintarBarraMini(f, p) {
    const html =
      '<button type="button" class="fn-bm-abrir" data-fn="agrandar" aria-label="Volver a la función de «' + escH(p.titulo) + '»">' +
        htmlPoster(p, "fn-bm-poster", "w92") +
        '<span class="fn-bm-texto"><span class="fn-bm-marca"><span class="fn-punto" aria-hidden="true"></span>En función</span>' +
          '<b>' + escH(p.titulo) + '</b><span>' + (enCurso(f) ? "Termina a las " : "Terminó a las ") + escH(hora(f.fin)) + '</span></span>' +
        '<span class="fn-bm-icono" aria-hidden="true">' + ICONOS.agrandar + '</span>' +
      '</button>' +
      '<button type="button" class="fn-bm-x" data-fn="quitar" aria-label="Quitar la película; la función sigue">' + ICONOS.cerrar + '</button>';
    if (barra.dataset.html !== html) { barra.innerHTML = html; barra.dataset.html = html; }
  }

  function pintarPantalla() {
    if (!raiz) return;
    if (terminada) { pintarFin(); return; }
    const f = actual();
    if (!f) { cerrarPantalla(); return; }
    const p = buscarPeli(f.titulo);
    if (!p) { guardar(CLAVE, null); cerrarPantalla(); return; }
    if (video && video.titulo !== p.titulo) quitarPelicula();
    const corriendo = enCurso(f);
    const clave = [p.titulo, f.inicio, corriendo, video ? (ajuste ? 3 : video.marco ? 2 : 1) : 0, limitado() ? 1 : 0].join("|");
    if (clave !== claveCuerpo) {
      cuerpo.innerHTML = htmlCuerpo(f, p, corriendo);
      claveCuerpo = clave;
      colorear(raiz, p);
    }
    actualizarTiempos(f);
    pintarBarraMini(f, p);
  }

  // Después de «Terminé»: el cierre de la función y la pregunta de Estela crítica
  function pintarFin() {
    const t = terminada, p = buscarPeli(t.titulo);
    if (!p) { terminada = null; cerrarPantalla(); return; }
    claveCuerpo = "";
    const sig = t.ep ? siguienteEp(p) : null;
    // En un maratón (app-39): al terminar una película, la siguiente
    const mar = !t.ep && window.Maraton ? Maraton.despues(t.titulo) : null;
    let html;
    if (sinEpisodio(t)) {
      html =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">¿Qué episodio de «' + escH(p.titulo) + '» viste?</h2>' +
        '<p class="fn-horario">Márcalo en tu lista de capítulos para saber dónde vas.</p>' +
        '<div class="fn-pie">' +
          (window.seriesApi ? '<button type="button" class="fn-boton fn-principal" data-fn="capitulos">Marcar el episodio</button>' : "") +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Listo</button>' +
        '</div>';
    } else if (t.ep) {
      html =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">Terminaste ' + escH(epTexto(t.ep)) + '</h2>' +
        '<p class="fn-horario">' + escH(p.titulo) + (sig ? " · sigue " + escH(epTexto(sig)) : " · ¡vas al día!") + '</p>' +
        '<div class="fn-pie">' +
          (sig ? '<button type="button" class="fn-boton fn-principal" data-fn="siguiente">Ver el siguiente</button>' : "") +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Listo</button>' +
        '</div>';
    } else if (mar && mar.siguiente) {
      const pausa = mar.pausa ? (mar.pausa.tipo === "descanso" ? "descanso de " : mar.pausa.tipo === "cena" ? "pausa para cenar de " : "pausa para comer de ") + mar.pausa.min + "\u00a0min" : "";
      html =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">Sigue «' + escH(mar.siguiente.titulo) + '»</h2>' +
        '<p class="fn-horario">«' + escH(p.titulo) + '» quedó en tus vistas. Película ' + mar.pos + ' de ' + mar.total + ' del maratón' + (pausa ? '; antes, ' + escH(pausa) : "") + '.</p>' +
        '<div class="fn-pie">' +
          '<button type="button" class="fn-boton fn-principal" data-fn="maratonSiguiente">Ver la siguiente</button>' +
          // «Más tarde»: para la pausa; Tu Hoy guarda «Sigue tu maratón» hasta que vuelvas
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Más tarde</button>' +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="maratonTerminar">Terminar aquí</button>' +
        '</div>';
    } else if (t.otraVez && Number((M()[p.titulo] || {}).estrellas) > 0) {
      html =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">Volviste a ver «' + escH(p.titulo) + '»</h2>' +
        '<p class="fn-horario">' + (mar && mar.completo ? "¡Maratón completo: " + mar.total + " películas! " : "") + 'La fecha de hoy quedó en tu diario.</p>' +
        '<div class="fn-pie"><button type="button" class="fn-boton fn-principal" data-fn="cerrarFin">Listo</button></div>';
    } else {
      html =
        '<p class="fn-fin" aria-hidden="true">Fin</p>' +
        '<h2 class="fn-titulo" id="fnTitulo" tabindex="-1">¿Qué te pareció «' + escH(p.titulo) + '»?</h2>' +
        '<p class="fn-horario">' + (mar && mar.completo ? "¡Maratón completo: " + mar.total + " películas! " : "") + 'Quedó en tus vistas. Estela te ayuda a escribir tu reseña.</p>' +
        '<div class="fn-pie">' +
          '<button type="button" class="fn-boton fn-principal" data-fn="contar">Contar ahora</button>' +
          '<button type="button" class="fn-boton fn-sec fn-ancho" data-fn="cerrarFin">Mañana</button>' +
        '</div>';
    }
    cuerpo.innerHTML = html;
    colorear(raiz, p);
  }

  /* ---------- Abrir, hacer pequeña y cerrar la sala ---------- */
  function ponerDialogo(si) {
    if (si) {
      hoja.setAttribute("role", "dialog");
      hoja.setAttribute("aria-modal", "true");
      hoja.setAttribute("aria-labelledby", "fnTitulo");
      hoja.removeAttribute("aria-label");
    } else {
      hoja.setAttribute("role", "region");
      hoja.removeAttribute("aria-modal");
      hoja.removeAttribute("aria-labelledby");
      hoja.setAttribute("aria-label", "Película en función");
    }
  }

  function abrirPantalla() {
    crear();
    const chica = raiz.classList.contains("minimizada");
    if (raiz.hidden) focoPrevio = document.activeElement;
    if (chica) agrandar(false);
    pintarPantalla();
    if (!actual() && !terminada) return;
    raiz.hidden = false;
    document.body.classList.add("funcion-abierta");
    requestAnimationFrame(() => raiz.classList.add("abierto"));
    clearInterval(reloj);
    reloj = setInterval(() => { if (!document.hidden && !terminada) pintarPantalla(); }, 15000);
    setTimeout(() => { const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true }); }, 60);
  }

  function volverFoco() {
    const tarjeta = document.querySelector("#enFuncion .ef-tarjeta");
    const destino = focoPrevio && document.contains(focoPrevio) && focoPrevio.offsetParent !== null ? focoPrevio : tarjeta;
    if (destino && destino.focus) destino.focus({ preventScroll: true });
  }

  // «×» con la película puesta: la sala se vuelve una barra abajo y la película sigue sonando.
  // La película no se mueve ni cambia de tamaño (la página se recargaría o se reacomodaría): solo se aparta.
  function minimizar() {
    if (!raiz || raiz.hidden) return;
    if (!video || terminada || !actual()) { cerrarPantalla(); return; }
    if (ajuste) cerrarAjuste(false);
    salirDePantallaCompleta();
    const r = pantalla.getBoundingClientRect();
    pantalla.style.width = r.width + "px";
    pantalla.style.height = r.height + "px";
    raiz.classList.add("minimizada");
    ponerDialogo(false);
    barra.hidden = false;
    colocarBarra();
    document.body.classList.remove("funcion-abierta");
    document.body.classList.add("funcion-minimizada");
    volverFoco();
  }

  // Si la píldora de Estela queda debajo de la barra, la barra sube un poco para no taparla.
  // Los avisos de la app (toast) salen encima de la barra.
  function colocarBarra() {
    if (!raiz || !raiz.classList.contains("minimizada")) return;
    raiz.style.bottom = "";
    const pildora = document.getElementById("estelaMini");
    if (pildora && getComputedStyle(pildora).display !== "none") {
      const pi = pildora.getBoundingClientRect(), ba = raiz.getBoundingClientRect();
      if (pi.height && pi.left < ba.right && pi.right > ba.left && pi.top < ba.bottom && pi.bottom > ba.top) {
        raiz.style.bottom = Math.round(innerHeight - pi.top + 8) + "px";
      }
    }
    document.body.style.setProperty("--fn-sobre-barra", Math.round(innerHeight - raiz.getBoundingClientRect().top + 10) + "px");
  }
  window.addEventListener("resize", colocarBarra);

  function agrandar(enfocar) {
    if (!raiz) return;
    raiz.classList.remove("minimizada");
    raiz.style.bottom = "";
    pantalla.style.width = "";
    pantalla.style.height = "";
    ponerDialogo(true);
    barra.hidden = true;
    document.body.classList.remove("funcion-minimizada");
    document.body.classList.add("funcion-abierta");
    if (enfocar !== false) setTimeout(() => { const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true }); }, 60);
  }

  function cerrarPantalla() {
    clearInterval(reloj);
    if (!raiz || raiz.hidden) return;
    const chica = raiz.classList.contains("minimizada");
    quitarPelicula();
    raiz.classList.remove("abierto", "minimizada");
    raiz.style.bottom = "";
    ponerDialogo(true);
    barra.hidden = true;
    document.body.classList.remove("funcion-minimizada");
    const n = ++cierres;
    // Desde la barra de abajo se cierra sin desvanecer la sala completa
    if (chica) { raiz.hidden = true; document.body.classList.remove("funcion-abierta"); return; }
    setTimeout(() => {
      if (n !== cierres || raiz.classList.contains("abierto")) return;
      raiz.hidden = true;
      document.body.classList.remove("funcion-abierta");
    }, 260);
    volverFoco();
  }

  // Al cerrar la última película de un maratón (app-39), el maratón termina
  function maratonCompleto() { if (window.Maraton) Maraton.revisar(); }

  function alClic(e) {
    const b = e.target.closest("[data-fn]");
    if (!b) return;
    const f = actual(), accion = b.dataset.fn;
    if (accion === "minimizar") { if (terminada) { terminada = null; cerrarPantalla(); maratonCompleto(); return; } minimizar(); return; }
    if (accion === "agrandar") { agrandar(); return; }
    if (accion === "quitar") { cerrarPantalla(); return; }
    if (accion === "ver") {
      const p = f && buscarPeli(f.titulo);
      if (p && ponerPelicula(p)) { pintarPantalla(); const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true }); pantallaCompleta(); }
      return;
    }
    if (accion === "completa") { pantallaCompleta(); return; }
    if (accion === "ajustar") { abrirAjuste(); return; }
    if (accion === "ajTodo") { ajusteVerTodo(); return; }
    if (accion === "ajCancelar") { cerrarAjuste(false); return; }
    if (accion === "ajListo") { cerrarAjuste(true); return; }
    if (accion === "termine" && f) {
      quitarPelicula();
      marcarVista(f);
      if (!f.ep && window.Maraton) Maraton.terminada(f.titulo);
      guardar(CLAVE, null);
      // Tu Hoy se pone al día detrás: sin el «¿Terminaste…?» y, en un maratón, con «Sigue tu maratón»
      if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }
      terminada = { titulo: f.titulo, ep: f.ep, otraVez: !!f.otraVez };
      pintarTarjeta(); temaPeli();
      pintarFin();
      const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true });
      return;
    }
    if (accion === "cancelar") {
      guardar(CLAVE, null);
      pintarTarjeta(); temaPeli();
      if (typeof avisar === "function" && f) avisar(f.otraVez ? "Función cancelada" : "Función cancelada: «" + f.titulo + "» sigue en tus pendientes");
      cerrarPantalla();
      return;
    }
    if (accion === "contar") {
      const t = terminada; terminada = null;
      cerrarPantalla();
      maratonCompleto();
      if (t && window.EstelaCritica) setTimeout(() => EstelaCritica.abrir(t.titulo), 280);
      return;
    }
    if (accion === "siguiente") {
      const p = terminada && buscarPeli(terminada.titulo);
      terminada = null;
      if (p) empezar(p);
      return;
    }
    if (accion === "maratonSiguiente") {
      const mar = terminada && window.Maraton ? Maraton.despues(terminada.titulo) : null;
      terminada = null;
      if (mar && mar.siguiente) empezar(mar.siguiente);
      return;
    }
    if (accion === "maratonTerminar") {
      if (window.Maraton) Maraton.terminar();
      if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }
      pintarFin();
      const t = raiz.querySelector(".fn-titulo"); if (t) t.focus({ preventScroll: true });
      return;
    }
    if (accion === "capitulos") {
      const t = terminada; terminada = null;
      cerrarPantalla();
      if (t && window.seriesApi) setTimeout(() => seriesApi.abrir(t.titulo), 280);
      return;
    }
    if (accion === "cerrarFin") { terminada = null; cerrarPantalla(); maratonCompleto(); }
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
    // La función ya terminó: si la película seguía puesta (en la barra de abajo), se quita
    if (raiz && !raiz.hidden) cerrarPantalla();
    const calificada = Number((M()[f.titulo] || {}).estrellas) > 0;
    if (si && sinEpisodio(f)) {
      if (window.seriesApi) setTimeout(() => seriesApi.abrir(f.titulo), 120);
    } else if (si) {
      marcarVista(f);
      if (!f.ep && window.EstelaCritica && !(f.otraVez && calificada)) setTimeout(() => EstelaCritica.abrir(f.titulo), 120);
      else if (typeof avisar === "function") avisar(f.otraVez ? "Quedó en tu diario: la volviste a ver" : "Marcado como visto");
    } else if (typeof avisar === "function") avisar(f.otraVez ? "Listo" : "«" + f.titulo + "» sigue en tus pendientes");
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

  window.ModoFuncion = { empezar, ver, puedeVer: p => !!urlDe(p), etiqueta, abrir: abrirPantalla, actual, avisos, responder, temaPeli };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("funcion", { version: "2.0", emite: [], escucha: ["marcas:cambiadas", "tuhoy:propuesta", "tema:cambiado"] });
})();
