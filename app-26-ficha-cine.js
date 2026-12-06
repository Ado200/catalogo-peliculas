/* ===== Ficha de cine · módulo app-26 =====
   La ficha de cada título: portada de cine con los colores del póster, acciones claras y todo lo
   tuyo con esa película en un solo lugar.

   Cómo se conecta con el resto:
   - abrirDetalleBase (app-03e) llama a FichaCine.abrir(p). Si algo falla aquí, se usa la ficha clásica.
   - Conserva lo que otros módulos esperan: «#detalle h2» con el título exacto, #notaTexto, #btnVerPelicula,
     #btnCompartir, #btnEnlace, #btnBorrarNota, #otraSugerencia y los botones con data-accion / data-clave,
     data-actor y data-siguiente (los atiende app-04g).
   - Cuando cambia una marca, refrescarTodo vuelve a llamar a abrirDetalle con la misma película: aquí solo
     se repintan las partes que dependen de tus marcas (sin animar otra vez, sin mover el scroll y sin
     cortar el tráiler).

   Columnas opcionales de la hoja (las puede llenar Código.gs desde TMDB). Si faltan, hay respaldo:
     fondo · logo · donde_ver · donde_ver_link · calificacion_tmdb · clasificacion · banda_sonora
===== */
(function () {
  const modal = document.getElementById("modal");
  const det = document.getElementById("detalle");
  if (!modal || !det) return;
  const ventana = modal.querySelector(".ventana");

  const estado = { p: null, lista: null, direccion: "", nuevoBoleto: false, colores: null };
  let timerAmbiente = null, timerFin = null, timerEntrada = null;
  let compactaAntes = false;

  const marcasDe = t => Nucleo.datos.marcas()[t] || {};
  const reducido = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const ahorro = () => typeof datosLimitados === "function" && datosLimitados();
  const normT = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  /* ---------- Columnas opcionales (acepta varios nombres) ---------- */
  function campo(p, ...nombres) {
    for (const n of nombres) {
      const v = String(p[n] ?? "").trim();
      if (v && v !== "-") return v;
    }
    return "";
  }

  /* ---------- Imágenes de TMDB en varios tamaños (srcset y desenfoque progresivo) ---------- */
  const RE_TMDB = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.+)$/;
  const tmdbTam = (url, tam) => { const m = RE_TMDB.exec(String(url || "")); return m ? m[1] + tam + m[3] : String(url || ""); };
  const esTmdb = url => RE_TMDB.test(String(url || ""));
  const srcset = (url, tams) => esTmdb(url) ? tams.map(t => tmdbTam(url, "w" + t) + " " + t + "w").join(", ") : "";

  /* ---------- Íconos (misma familia que la barra de la app: trazo 1.8, esquinas redondas) ---------- */
  const TRAZOS = {
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    compartir: '<path d="M12 3.5v11M7.8 7.7 12 3.5l4.2 4.2"/><path d="M5.5 12v6.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V12"/>',
    cine: '<rect x="3.5" y="9.5" width="17" height="10.5" rx="2"/><path d="M3.6 9.5 4.6 5.3l15-2 .6 4.3z"/><path d="M8.7 4.7l2.1 3.7M13.7 4l2.1 3.7"/>',
    reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    rayo: '<path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z"/>',
    hoja: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>',
    enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    historia: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M12 8.4l1.1 2.3 2.5.3-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.3z"/>',
    boleto: '<path d="M3.5 9V6.8a1.3 1.3 0 0 1 1.3-1.3h14.4a1.3 1.3 0 0 1 1.3 1.3V9a3 3 0 0 0 0 6v2.2a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3V15a3 3 0 0 0 0-6z"/><path d="M14.5 6v2.2M14.5 10.9v2.2M14.5 15.8V18"/>',
    pasaporte: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10.5" r="3.2"/><path d="M8.8 10.5h6.4M12 7.3c1 .9 1.4 2 1.4 3.2s-.4 2.3-1.4 3.2c-1-.9-1.4-2-1.4-3.2s.4-2.3 1.4-3.2zM9 17h6"/>',
    musica: '<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    carta: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    corazon: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    pendiente: '<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5c0 4.4 8 5.3 8 8.5s-8 4.1-8 8.5M16 3.5c0 4.4-8 5.3-8 8.5s8 4.1 8 8.5"/>',
    izq: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    der: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    tele: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8M12 17v3.5"/>',
    pausa: '<path d="M9 6.5v11M15 6.5v11"/>',
    personas: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.6 14.6c2.6-.3 4.3 1 4.9 3.9"/>',
    calendario: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    externo: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    dado: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>',
    capitulos: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17M8 4.5V9M16 4.5V9"/><path d="M10.5 12.3v4.4l3.8-2.2z"/>'
  };
  const icono = (n, tam) => '<svg class="fc-ico" viewBox="0 0 24 24" width="' + (tam || 20) + '" height="' + (tam || 20) +
    '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (TRAZOS[n] || "") + '</svg>';

  /* ---------- Colores del póster con contraste revisado (WCAG AA) ---------- */
  function luminancia(rgb) {
    const c = rgb.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  function contraste(a, b) {
    const la = luminancia(a), lb = luminancia(b);
    return (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05);
  }
  function aHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  }
  function deHsl(h, s, l) {
    if (!s) return [l, l, l].map(v => Math.round(v * 255));
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
  }
  // Aclara u oscurece el color (mismo tono) hasta llegar al contraste pedido contra el fondo
  function conContraste(rgb, fondo, minimo) {
    let [h, s, l] = aHsl(rgb);
    const aclarar = luminancia(fondo) < .4;
    let c = rgb;
    for (let i = 0; i < 50 && contraste(c, fondo) < minimo; i++) {
      l = aclarar ? Math.min(1, l + .02) : Math.max(0, l - .02);
      c = deHsl(h, s, l);
    }
    return c;
  }
  const mezcla = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
  // El color más vivo de la paleta (evita grises, casi negros y casi blancos)
  function masVivo(pal) {
    let mejor = pal[0], puntos = -1;
    pal.forEach(c => {
      const [, s, l] = aHsl(c);
      const p = s * (1 - Math.abs(l - .5) * 1.3);
      if (p > puntos) { puntos = p; mejor = c; }
    });
    return mejor;
  }
  const PALETA_NEUTRA = [[118, 128, 150], [86, 96, 118], [46, 52, 66]];
  // Los mismos cálculos de color para el Modo Función y el tema de la película (app-31)
  window.ColorPoster = { luminancia, contraste, conContraste, masVivo, mezcla, aHsl, deHsl };

  function ponerColores(pal) {
    const base = pal && pal.length ? pal.concat(pal, pal).slice(0, 3) : PALETA_NEUTRA;
    estado.colores = base;
    const oscuro = document.body.classList.contains("oscuro");
    const acento = masVivo(base);
    const fondo = oscuro ? mezcla([17, 17, 20], acento, .1) : mezcla([255, 255, 255], acento, .055);
    const boton = conContraste(acento, [255, 255, 255], 4.6);
    const texto = conContraste(acento, fondo, 4.8);
    const st = modal.style;
    st.setProperty("--fc-1", base[0].join(","));
    st.setProperty("--fc-2", base[1].join(","));
    st.setProperty("--fc-3", base[2].join(","));
    st.setProperty("--fc-acento", acento.join(","));
    st.setProperty("--fc-fondo", fondo.join(","));
    st.setProperty("--fc-boton", "rgb(" + boton.join(",") + ")");
    st.setProperty("--fc-texto", "rgb(" + texto.join(",") + ")");
    st.setProperty("--fc-suave", "rgba(" + acento.join(",") + "," + (oscuro ? .2 : .11) + ")");
    st.setProperty("--fc-suave-2", "rgba(" + acento.join(",") + "," + (oscuro ? .32 : .2) + ")");
  }

  function aplicarColores(p) {
    const hoja = typeof paletaDeTexto === "function" ? paletaDeTexto(p[NOMBRE_PALETA]) : [];
    if (hoja.length) { ponerColores(hoja); return; }
    ponerColores(null);
    if (!p.portada || ahorro() || typeof paletaDePoster !== "function") return;
    paletaDePoster(p.portada).then(c => {
      if (estado.p === p && c && c.length) ponerColores(c);
    }).catch(() => {});
  }

  /* ---------- Datos que se calculan ---------- */
  function horaFin(min) {
    return new Date(Date.now() + min * 60000).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  }

  function hash(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  function contextoNavegacion(p) {
    const vis = typeof visibles !== "undefined" && Array.isArray(visibles) ? visibles : [];
    return vis.includes(p) ? vis.slice() : Nucleo.datos.peliculas().slice();
  }

  // «Si te gustó esto…»: saga, director, reparto, temas y géneros en común (solo de tu catálogo)
  function similares(p) {
    const gen = new Set(generosDe(p)), dirs = new Set(directoresDe(p)), rep = new Set(nombresReparto(p)), tem = new Set(temasDe(p));
    const saga = p.saga && p.saga !== "-" ? p.saga : "";
    const ordenP = Number(p.saga_orden) || 0;
    const lista = Nucleo.datos.peliculas().filter(x => x !== p && !marcasDe(x.titulo).descartada).map(x => {
      let s = 0;
      const razones = [];
      if (saga && x.saga === saga) {
        const o = Number(x.saga_orden) || 0;
        s += o === ordenP + 1 ? 12 : 6;
        razones.push(o === ordenP + 1 ? "Sigue en la saga" : "De la saga");
      }
      if (directoresDe(x).some(d => dirs.has(d))) { s += 4; razones.push("Mismo director"); }
      const actores = nombresReparto(x).filter(a => rep.has(a));
      if (actores.length) { s += 1.6 * actores.length; razones.push(actores.length === 1 ? "Con " + actores[0] : actores.length + " actores en común"); }
      const temas = temasDe(x).filter(t => tem.has(t));
      if (temas.length) { s += 1.5 * temas.length; razones.push(temas[0]); }
      const generos = generosDe(x).filter(g => gen.has(g));
      s += generos.length * 1.1;
      if (!razones.length && generos.length) razones.push(generos.slice(0, 2).join(" · "));
      if (estadoDe(x).vista) s -= 1.5;
      return { x, s, razon: razones[0] || "" };
    });
    return lista.filter(o => o.s >= 2.2).sort((a, b) => b.s - a.s).slice(0, 10);
  }

  // Número de boleto: el orden en que viste cada película (por fecha)
  function datosBoleto(p) {
    const m = marcasDe(p.titulo);
    const vistas = Nucleo.datos.peliculas().filter(x => estadoDe(x).vista)
      .map(x => ({ t: x.titulo, f: fechaVistaDe(marcasDe(x.titulo)) || "0000-00-00" }))
      .sort((a, b) => a.f.localeCompare(b.f) || a.t.localeCompare(b.t, "es"));
    const h = hash(p.titulo);
    return {
      numero: Math.max(1, vistas.findIndex(v => v.t === p.titulo) + 1),
      total: vistas.length,
      fecha: fechaVistaDe(m),
      fila: "ABCDEFGHJKLMN"[h % 13],
      asiento: 1 + ((h >>> 5) % 22),
      sala: 1 + ((h >>> 11) % 8),
      estrellas: m.estrellas || 0,
      con: m.vistaCon || ""
    };
  }

  /* ---------- Partes de la ficha ---------- */
  function htmlPortada(p) {
    const fondo = ahorro() ? "" : campo(p, "fondo", "backdrop", "fondo_url");
    const logo = ahorro() ? "" : campo(p, "logo", "logo_url");
    const poster = p.portada && !ahorro() ? p.portada : "";
    const imgFondo = fondo
      ? '<img class="fc-img-fondo" src="' + esc(tmdbTam(fondo, "w780")) + '"' +
          (esTmdb(fondo) ? ' srcset="' + esc(srcset(fondo, [780, 1280])) + '" sizes="(min-width: 900px) 760px, 100vw"' : '') +
          ' alt="" decoding="async" fetchpriority="high">'
      : (poster ? '<img class="fc-img-fondo" src="' + esc(tmdbTam(poster, "w342")) + '" alt="" decoding="async">' : '');
    const posterHtml = '<div class="fc-poster-caja fc-anim" style="--fc-i:1">' +
      (poster && esTmdb(poster) ? '<img class="fc-poster-mini" src="' + esc(tmdbTam(poster, "w92")) + '" alt="" aria-hidden="true">' : '') +
      (poster ? '<img class="portada fc-poster" src="' + esc(tmdbTam(poster, "w342")) + '"' +
        (esTmdb(poster) ? ' srcset="' + esc(srcset(poster, [185, 342, 500, 780])) + '" sizes="(min-width: 900px) 156px, 116px"' : '') +
        ' alt="Póster de ' + esc(p.titulo) + '" decoding="async" fetchpriority="high">'
        : '<span class="fc-poster-vacio" aria-hidden="true">' + esc(inicialesDe(p.titulo || "?")) + '</span>') +
      '</div>';
    const min = minutos(p);
    const meta = [esSerie(p) ? "Serie" : "Película", p["año"], esSerie(p) ? (min ? "episodios de " + duracionTexto(min) : "") : duracionTexto(min), paisesDe(p).join(", ")]
      .filter(Boolean).join(" · ");
    const dirs = directoresDe(p);
    const director = dirs.length
      ? '<p class="fc-director">' + (esSerie(p) ? "Creada por " : "De ") +
          dirs.slice(0, 2).map(d => '<button type="button" class="fc-enlace" data-actor="' + esc(d) + '">' + esc(d) + '</button>').join(" y ") + '</p>'
      : "";
    return '<header class="fc-portada ' + (fondo ? "con-fondo" : "sin-fondo") + '">' +
      '<div class="fc-fondo" aria-hidden="true">' + imgFondo + '<div class="fc-ambiente"></div></div>' +
      '<div class="fc-velo" aria-hidden="true"></div>' +
      '<button type="button" class="fc-nav fc-nav-ant" data-fc="anterior" aria-label="Título anterior">' + icono("izq", 22) + '</button>' +
      '<button type="button" class="fc-nav fc-nav-sig" data-fc="siguiente" aria-label="Título siguiente">' + icono("der", 22) + '</button>' +
      '<button type="button" class="fc-ambiente-off" data-fc="ambiente-off" aria-label="Quitar el tráiler de ambiente" hidden>' + icono("pausa", 16) + '<span>Ambiente</span></button>' +
      '<div class="fc-cabeza">' + posterHtml +
        '<div class="fc-titulos fc-anim" style="--fc-i:2">' +
          (logo ? '<img class="fc-logo" data-src="' + esc(tmdbTam(logo, "w500")) + '" alt="" decoding="async">' : '') +
          '<h2 id="fcTitulo" class="' + (String(p.titulo).length > 34 ? "largo" : String(p.titulo).length > 20 ? "medio" : "") + '">' + esc(p.titulo) + '</h2>' +
          '<p class="fc-meta">' + esc(meta) + '</p>' + director +
        '</div>' +
      '</div>' +
      htmlChips(p) +
    '</header>';
  }

  function htmlChips(p) {
    const chips = [];
    const voto = Number(String(campo(p, "calificacion_tmdb", "tmdb_calificacion", "voto_tmdb", "tmdb_voto")).replace(",", "."));
    if (voto > 0) chips.push('<span class="fc-chip fc-chip-voto" title="Calificación del público en TMDB"><i aria-hidden="true">★</i>' + voto.toFixed(1) + '<small>TMDB</small></span>');
    const clas = campo(p, "clasificacion", "certificacion");
    if (clas) chips.push('<span class="fc-chip" title="Clasificación por edad">' + esc(clas) + '</span>');
    if (fechaValida(String(p.estreno || "")) && p.estreno > hoyLocalISO()) chips.push('<span class="fc-chip fc-chip-estreno">Se estrena ' + esc(fechaRelativa(p.estreno)) + '</span>');
    if (p.saga && p.saga !== "-") {
      const total = Nucleo.datos.peliculas().filter(x => x.saga === p.saga).length;
      chips.push('<span class="fc-chip">Saga ' + esc(p.saga) + (Number(p.saga_orden) && total > 1 ? ' · ' + Number(p.saga_orden) + ' de ' + total : '') + '</span>');
    }
    generosDe(p).slice(0, 3).forEach(g => chips.push('<span class="fc-chip fc-chip-genero">' + esc(g) + '</span>'));
    return chips.length ? '<div class="fc-chips fc-anim" style="--fc-i:3">' + chips.join("") + '</div>' : "";
  }

  function htmlAcciones(p) {
    const es = String(p.trailer_es || "").trim(), en = String(p.trailer_en || "").trim();
    const hayTrailer = (es && es !== "sin tráiler") || (en && en !== "sin tráiler");
    const principal = p.link || hayTrailer
      ? '<button type="button" class="boton fc-ver" id="btnVerPelicula" data-es="' + esc(es) + '" data-en="' + esc(en) + '" data-titulo="' + esc(p.titulo) + '" data-link="' + esc(p.link || "") + '">' +
          icono("play", 18) + '<span>' + (p.link ? "Ver " + (esSerie(p) ? "serie" : "película") : "Ver tráiler") + '</span></button>'
      : '<button type="button" class="boton fc-ver" data-fc="donde">' + icono("tele", 18) + '<span>Dónde verla</span></button>';
    return '<div class="fc-acciones fc-anim" style="--fc-i:4">' + principal +
      (hayTrailer ? '<button type="button" class="fc-redondo" data-fc="cine" aria-label="Modo cine: tráiler en pantalla grande" title="Modo cine">' + icono("cine") + '</button>' : '') +
      '<button type="button" class="fc-redondo" id="btnCompartir" aria-label="Compartir" title="Compartir">' + icono("compartir") + '</button>' +
      (desdeAleatorio ? '<button type="button" class="fc-redondo" id="otraSugerencia" aria-label="Otra sugerencia al azar" title="Otra sugerencia">' + icono("dado") + '</button>' : '') +
    '</div>';
  }

  // Línea «para decidir» (lleva la clase dato-decidir para que app-10 no agregue su caja)
  function htmlDecidir(p) {
    const partes = [];
    const min = minutos(p);
    if (min) {
      partes.push(esSerie(p)
        ? icono("reloj", 16) + 'Un episodio terminaría a las <b class="fc-fin" data-min="' + min + '">' + esc(horaFin(min)) + '</b>'
        : icono("reloj", 16) + 'Si empiezas ahora, termina a las <b class="fc-fin" data-min="' + min + '">' + esc(horaFin(min)) + '</b>');
    }
    // Modo Función (app-31): la pantalla de sala con la hora de término
    if (min && window.ModoFuncion && (esSerie(p) || !estadoDe(p).vista)) {
      partes.push('<button type="button" class="fc-funcion" data-funcion="' + esc(p.titulo) + '">' +
        '<svg class="fc-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>' +
        (esSerie(p) ? "Empezar episodio" : "Empezar función") + '</button>');
    }
    // Coincidencia con tus gustos (app-29), solo en lo que aún no ves
    const fr = !estadoDe(p).vista && window.Cerebro ? Cerebro.frase(p) : null;
    if (fr && fr.pct >= 55) partes.push(icono("corazon", 16) + '<b class="fc-afinidad">' + fr.pct + ' % para ti</b>' + (fr.texto ? '<span class="fc-afinidad-razon">: ' + esc(fr.texto) + '</span>' : ''));
    const tono = typeof intensidadMaraton === "function" ? intensidadMaraton(p) : 2;
    if (tono === 1) partes.push(icono("hoja", 16) + "Ligera, para relajarte");
    if (tono === 3) partes.push(icono("rayo", 16) + "Intensa: mejor con tiempo");
    return '<p class="fc-decidir dato-decidir fc-anim" style="--fc-i:5"' + (partes.length ? '' : ' hidden') + '>' +
      partes.map(x => '<span>' + x + '</span>').join("") + '</p>';
  }

  function htmlSinopsis(p) {
    if (!String(p.sinopsis || "").trim()) return "";
    return '<section class="fc-sec fc-sinopsis fc-anim" style="--fc-i:6" aria-label="Sinopsis">' +
      '<p class="sinopsis">' + esc(p.sinopsis) + '</p>' +
      '<button type="button" class="fc-leer" data-fc="leer" aria-expanded="false" hidden>Leer más</button></section>';
  }

  // Dónde verla: columna donde_ver (TMDB/JustWatch). Sin ella, búsqueda en JustWatch México.
  const PROVEEDORES = [
    [/netflix/i, "#e50914", "N"], [/prime|amazon/i, "#00a8e1", "P"], [/disney/i, "#113ccf", "D+"], [/^max$|hbo/i, "#002be7", "M"],
    [/apple/i, "#111111", ""], [/mubi/i, "#001a4d", "M"], [/vix/i, "#ff5a00", "V"], [/paramount/i, "#0064ff", "P+"],
    [/crunchyroll/i, "#f47521", "C"], [/claro/i, "#da291c", "C"], [/mercado/i, "#2d3277", "M"], [/pluto/i, "#000000", "P"],
    [/youtube/i, "#ff0000", "▶"], [/star/i, "#c2185b", "S"]
  ];
  function htmlDonde(p) {
    const lista = campo(p, "donde_ver", "plataformas", "proveedores").split(/[;,]/).map(x => x.trim()).filter(Boolean);
    const enlace = campo(p, "donde_ver_link");
    const buscar = "https://www.justwatch.com/mx/buscar?q=" + encodeURIComponent(p.titulo);
    const destino = /^https:\/\//.test(enlace) ? enlace : buscar;
    const chips = lista.length
      ? lista.slice(0, 8).map(n => {
          const pr = PROVEEDORES.find(x => x[0].test(n)) || [null, "rgb(var(--fc-acento))", n.charAt(0).toUpperCase()];
          return '<a class="fc-proveedor" href="' + esc(destino) + '" target="_blank" rel="noopener">' +
            '<span class="fc-prov-marca" style="background:' + pr[1] + '" aria-hidden="true">' + esc(pr[2]) + '</span>' + esc(n) + '</a>';
        }).join("")
      : '<a class="fc-proveedor fc-prov-buscar" href="' + esc(buscar) + '" target="_blank" rel="noopener">' + icono("tele", 18) +
          'Buscar dónde verla en México' + icono("externo", 15) + '</a>';
    // Sin id en la sección: las «section[id]» de la app se vuelven plegables (app-02h)
    return '<section class="fc-sec fc-donde fc-anim" style="--fc-i:7" aria-labelledby="fcDondeT">' +
      '<h3 id="fcDondeT">Dónde verla</h3><div class="fc-proveedores">' + chips + '</div>' +
      '<p class="fc-fuente">' + (lista.length ? "Disponibilidad en México. Fuente: JustWatch." : "Abre JustWatch con la búsqueda lista.") + '</p></section>';
  }

  function htmlReparto(p) {
    const personas = [];
    directoresDe(p).slice(0, 2).forEach(d => personas.push({ n: d, rol: esSerie(p) ? "Creación" : "Dirección" }));
    nombresReparto(p).slice(0, 14).forEach(a => { if (!personas.some(x => x.n === a)) personas.push({ n: a, rol: "" }); });
    if (!personas.length) return "";
    const tarjetas = personas.map(x => {
      const foto = !ahorro() && fotosActores[x.n] ? fotosActores[x.n] : "";
      return '<button type="button" class="fc-persona" data-actor="' + esc(x.n) + '" aria-label="' + esc(x.n + (x.rol ? ", " + x.rol.toLowerCase() : "")) + '">' +
        '<span class="fc-foto">' + (foto ? '<img src="' + esc(tmdbTam(foto, "w185")) + '" alt="" loading="lazy" decoding="async">' : esc(inicialesDe(x.n))) + '</span>' +
        '<span class="fc-nombre">' + esc(x.n) + '</span>' + (x.rol ? '<span class="fc-rol">' + esc(x.rol) + '</span>' : '') + '</button>';
    }).join("");
    return '<section class="fc-sec fc-reparto fc-anim" style="--fc-i:8" aria-labelledby="fcRepartoT"><h3 id="fcRepartoT">Reparto</h3>' +
      '<div class="fc-carrusel">' + tarjetas + '</div></section>';
  }

  function htmlTrailer(p) {
    const es = String(p.trailer_es || "").trim(), en = String(p.trailer_en || "").trim();
    if ((!es || es === "sin tráiler") && (!en || en === "sin tráiler")) return "";
    return '<section class="fc-sec fc-trailer fc-anim" style="--fc-i:9" aria-labelledby="fcTrailerT">' +
      '<div class="fc-h"><h3 id="fcTrailerT">Tráiler</h3><button type="button" class="fc-mini-boton" data-fc="cine">' + icono("cine", 16) + 'Modo cine</button></div>' +
      bloqueTrailer(p) + '</section>';
  }

  function anilloSerie(p) {
    if (!esSerie(p) || !window.seriesApi) return "";
    let s = null;
    try {
      if (seriesApi.asegurar) seriesApi.asegurar();
      s = (seriesApi.lista() || []).find(x => normT(x.titulo) === normT(p.titulo));
    } catch (e) { return ""; }
    if (!s) return "";
    const pr = seriesApi.progreso(s);
    if (!pr || !pr.total) return "";
    const pct = Math.round(pr.vistos / pr.total * 100);
    const C = 2 * Math.PI * 25;
    return '<div class="fc-serie">' +
      '<svg viewBox="0 0 60 60" width="64" height="64" aria-hidden="true"><circle cx="30" cy="30" r="25" class="fc-anillo-fondo"/>' +
        '<circle cx="30" cy="30" r="25" class="fc-anillo" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct / 100)).toFixed(1) + '"/>' +
        '<text x="30" y="34.5" text-anchor="middle">' + pct + '%</text></svg>' +
      '<div><b>' + pr.vistos + ' de ' + pr.total + ' episodios</b>' +
        '<span>' + (pr.siguiente ? 'Sigue: T' + esc(pr.siguiente.temporada) + ' · E' + esc(pr.siguiente.episodio) + (pr.siguiente.titulo ? ' «' + esc(pr.siguiente.titulo) + '»' : '') : '¡Vas al día!') + '</span>' +
        '<button type="button" class="fc-mini-boton" data-fc="capitulos">' + icono("capitulos", 16) + 'Ver capítulos</button></div></div>';
  }

  function htmlProgreso(p, m) {
    if (esSerie(p) || m.vista || m.descartada) return "";
    const total = minutos(p);
    const actual = Number(m.progresoMin || 0);
    const pct = total && actual ? Math.min(100, Math.round(actual / total * 100)) : 0;
    return '<div class="fc-progreso">' +
      (actual ? '<p class="fc-prog-texto">Te quedaste en el minuto <b>' + actual + '</b>' + (total ? ' de ' + total + ' · faltan ' + esc(duracionTexto(Math.max(0, total - actual))) : '') + '</p>' +
        '<div class="fc-prog-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Avance"><span style="width:' + pct + '%"></span></div>' : '') +
      '<label class="fc-prog-campo"><span>' + (actual ? "Actualizar minuto" : "¿Te quedaste a la mitad? Guarda el minuto") + '</span>' +
        '<span class="fc-prog-fila"><input type="number" inputmode="numeric" min="0"' + (total ? ' max="' + total + '"' : '') + ' value="' + (actual || "") + '" placeholder="min" data-fc-minuto aria-label="Minuto en el que te quedaste">' +
        '<button type="button" class="fc-mini-boton" data-fc="progreso">Guardar</button></span></label></div>';
  }

  const TEXTO_ACCION = {
    pendiente: "La agregaste a pendientes", vista: "La viste", descartada: "La descartaste", "sin calificación": "Le quitaste la calificación"
  };
  function eventosHistoria(p, m) {
    const ev = [];
    (m.historial || []).forEach(h => {
      if (!h || !h.f) return;
      const cal = /^calificada (\d)/.exec(h.a || "");
      ev.push({ f: String(h.f).slice(0, 10), t: cal ? "Le diste " + "★".repeat(Number(cal[1])) : (TEXTO_ACCION[h.a] || h.a), tipo: cal ? "estrella" : h.a });
    });
    if (!(m.historial || []).some(h => h && h.a === "vista") && m.vista && fechaVistaDe(m)) ev.push({ f: fechaVistaDe(m), t: "La viste", tipo: "vista" });
    if (!(m.historial || []).some(h => h && h.a === "pendiente") && m.pendienteDesde) ev.push({ f: m.pendienteDesde, t: "La agregaste a pendientes", tipo: "pendiente" });
    if (m.conAlguienDesde) ev.push({ f: m.conAlguienDesde, t: "Planeaste verla " + (m.conQuien ? "con " + m.conQuien : "con alguien"), tipo: "plan" });
    if (m.notaFecha && m.nota) ev.push({ f: m.notaFecha, t: "Escribiste tu nota", tipo: "nota" });
    (m.preguntas || []).forEach(q => { if (q && q.f) ev.push({ f: String(q.f).slice(0, 10), t: "Respondiste «" + q.p + "»", tipo: "pregunta" }); });
    if (m.carta && m.carta.fecha) ev.push({ f: m.carta.fecha, t: "Te escribiste una carta", tipo: "carta" });
    return ev.filter(e => fechaValida(e.f)).sort((a, b) => b.f.localeCompare(a.f));
  }

  function htmlTu(p) {
    const m = marcasDe(p.titulo);
    const s = estadoDe(p);
    const k = esc(p.titulo);
    let frase;
    if (m.descartada) frase = "La descartaste " + (m.descartadaDesde ? esc(fechaRelativa(m.descartadaDesde)) : "") + ".";
    else if (s.vista) {
      const f = fechaVistaDe(m);
      frase = (f ? "La viste " + esc(fechaRelativa(f)) : "Ya la viste") + (m.vistaCon ? " con " + esc(m.vistaCon) : "") + ".";
    } else if (s.pendiente) {
      const d = diasPendiente(p);
      frase = "Está en tus pendientes " + (d === null ? "" : d === 0 ? "desde hoy" : "desde hace " + d + (d === 1 ? " día" : " días")) + ".";
    } else frase = "Aún no está en tus listas.";

    const plan = !s.vista && !m.descartada
      ? '<div class="fc-plan">' +
          '<button type="button" class="fc-mini-boton' + (s.conAlguien ? ' activo' : '') + '" data-accion="conAlguien" data-clave="' + k + '" aria-pressed="' + s.conAlguien + '">' +
            icono("personas", 16) + (s.conAlguien ? "Con " + esc(m.conQuien || "alguien") : "Verla con alguien") + '</button>' +
          (s.conAlguien ? '<button type="button" class="fc-mini-boton' + (m.conFecha ? ' activo' : '') + '" data-accion="conFecha" data-clave="' + k + '">' +
            icono("calendario", 16) + (m.conFecha ? esc(fechaRelativa(m.conFecha) || m.conFecha) : "Poner fecha") + '</button>' : '') +
        '</div>'
      : "";
    const eventos = eventosHistoria(p, m);
    const linea = eventos.length
      ? '<ol class="fc-linea">' + eventos.slice(0, 6).map(e =>
          '<li data-tipo="' + esc(e.tipo) + '"><span>' + esc(e.t) + '</span><time datetime="' + esc(e.f) + '">' + esc(fechaCorta(e.f)) + '</time></li>').join("") + '</ol>' +
        (eventos.length > 6 ? '<details class="fc-mas-linea"><summary>Ver toda tu historia (' + eventos.length + ')</summary><ol class="fc-linea">' +
          eventos.slice(6).map(e => '<li data-tipo="' + esc(e.tipo) + '"><span>' + esc(e.t) + '</span><time datetime="' + esc(e.f) + '">' + esc(fechaCorta(e.f)) + '</time></li>').join("") + '</ol></details>' : '')
      : '<p class="fc-vacio">Tu historia con este título empieza cuando lo marques como pendiente o visto.</p>';
    const boleto = s.vista
      ? '<button type="button" class="fc-boleto-mini" data-fc="boleto">' + icono("boleto", 18) + '<span>Tu boleto · Función nº ' + datosBoleto(p).numero + '</span>' + icono("der", 16) + '</button>'
      : "";
    return '<section class="fc-sec fc-tu fc-anim" style="--fc-i:10" data-fc-dinamica="tu" aria-labelledby="fcTuT">' +
      '<h3 id="fcTuT">Tu historia</h3>' +
      (m.descartada ? '<div class="fc-descartada"><span>' + frase + '</span><button type="button" class="fc-mini-boton" data-accion="restaurar" data-clave="' + k + '">↩ Restaurar</button></div>'
        : '<p class="fc-frase">' + frase + '</p>') +
      plan + anilloSerie(p) + htmlProgreso(p, m) + boleto + linea +
      (typeof preguntasFichaHtml === "function" ? preguntasFichaHtml(p) : "") +
    '</section>';
  }

  function htmlNota(p) {
    const nota = marcasDe(p.titulo).nota || "";
    return '<section class="fc-sec fc-nota nota-bloque fc-anim" style="--fc-i:11" data-fc-dinamica="nota">' +
      '<h3><label for="notaTexto">Tu nota</label></h3>' +
      '<textarea id="notaTexto" rows="3" placeholder="¿Qué te pareció? Usa #etiquetas para encontrarla después.">' + esc(nota) + '</textarea>' +
      '<div id="etiquetasFicha" class="etiquetas-fila">' + etiquetasFichaHtml(nota) + '</div>' +
      (nota ? '<div class="nota-acciones"><button type="button" id="btnBorrarNota">Borrar nota</button></div>' : '') +
    '</section>';
  }

  function htmlSimilares(p) {
    const lista = similares(p);
    if (!lista.length) return '<div data-fc-dinamica="similares" hidden></div>';
    const titulo = estadoDe(p).vista ? "Si te gustó esta…" : "Parecidas en tu catálogo";
    return '<section class="fc-sec fc-similares fc-anim" style="--fc-i:12" data-fc-dinamica="similares" aria-labelledby="fcSimT">' +
      '<h3 id="fcSimT">' + titulo + '</h3><div class="fc-carrusel">' +
      lista.map(o => {
        const x = o.x, sx = estadoDe(x);
        const img = x.portada && !ahorro()
          ? '<img src="' + esc(tmdbTam(x.portada, "w185")) + '"' + (esTmdb(x.portada) ? ' srcset="' + esc(srcset(x.portada, [185, 342])) + '" sizes="112px"' : '') + ' alt="" loading="lazy" decoding="async">'
          : '<span>' + esc(inicialesDe(x.titulo)) + '</span>';
        return '<button type="button" class="fc-mini" data-siguiente="' + esc(x.titulo) + '">' +
          '<span class="fc-mini-poster">' + img + (sx.vista ? '<em class="fc-insignia" aria-label="Vista">' + icono("check", 14) + '</em>' : sx.pendiente ? '<em class="fc-insignia pend" aria-label="Pendiente">' + icono("pendiente", 13) + '</em>' : '') + '</span>' +
          '<span class="fc-mini-titulo">' + esc(x.titulo) + '</span>' + (o.razon ? '<small>' + esc(o.razon) + '</small>' : '') + '</button>';
      }).join("") + '</div></section>';
  }

  function htmlCuriosidades(p) {
    const html = typeof curiosidadesFichaHtml === "function" ? curiosidadesFichaHtml(p) : "";
    return html ? '<section class="fc-sec fc-curiosidades fc-anim" style="--fc-i:13">' + html + '</section>' : "";
  }

  function htmlTecnica(p) {
    const filas = [];
    const fila = (t, v) => { if (v) filas.push('<dt>' + t + '</dt><dd>' + v + '</dd>'); };
    fila("Título", esc(p.titulo));
    fila("Tipo", esc(p.tipo || ""));
    fila("Año", esc(p["año"] || ""));
    if (fechaValida(String(p.estreno || ""))) fila("Estreno", esc(fechaLarga(p.estreno)));
    fila(esSerie(p) ? "Episodio" : "Duración", esc(duracionTexto(minutos(p)) || p.duracion || ""));
    fila("País", esc(paisesDe(p).join(", ")));
    fila("Género", esc(generosDe(p).join(", ")));
    fila(esSerie(p) ? "Creación" : "Dirección", esc(directoresDe(p).join(", ")));
    fila("Reparto", esc(nombresReparto(p).join(", ")));
    const temas = typeof pastillasHtml === "function" ? pastillasHtml(p) : "";
    if (temas) fila("Temas", '<span class="pastillas">' + temas + '</span>');
    fila("Clasificación", esc(campo(p, "clasificacion", "certificacion")));
    const id = String(p.tmdb_id || "").trim();
    if (/^\d+$/.test(id)) fila("TMDB", '<a href="https://www.themoviedb.org/' + (esSerie(p) ? "tv" : "movie") + '/' + id + '?language=es-MX" target="_blank" rel="noopener">Ver en TMDB ' + icono("externo", 14) + '</a>');
    return '<details class="fc-tecnica fc-anim" style="--fc-i:14"><summary>Ficha técnica</summary><dl>' + filas.join("") + '</dl></details>';
  }

  function htmlMas(p) {
    const s = estadoDe(p);
    const sonora = campo(p, "banda_sonora", "soundtrack");
    const urlSonora = /^https:\/\//.test(sonora) ? sonora : "https://open.spotify.com/search/" + encodeURIComponent(p.titulo + " soundtrack");
    const b = (attrs, ic, texto) => '<button type="button" ' + attrs + '>' + icono(ic, 19) + '<span>' + texto + '</span></button>';
    return '<section class="fc-sec fc-mas fc-anim" style="--fc-i:15" data-fc-dinamica="mas" aria-label="Más opciones">' +
      b('id="btnEnlace"', "enlace", "Copiar enlace") +
      b('data-fc="historia"', "historia", "Historia para Instagram") +
      (s.vista ? b('data-fc="boleto"', "boleto", "Tu boleto") : "") +
      (s.vista ? b('data-critica="' + esc(p.titulo) + '"', "carta", "Reseña con Estela") : "") +
      b('data-fc="pasaporte"', "pasaporte", "Pasaporte de cine") +
      '<a href="' + esc(urlSonora) + '" target="_blank" rel="noopener">' + icono("musica", 19) + '<span>Banda sonora</span></a>' +
      b('data-fc="carta"', "carta", "Escribir carta") +
      b('data-fc="votar"', "corazon", "Votar en pareja") +
    '</section>';
  }

  function htmlBarra(p) {
    const s = estadoDe(p);
    const k = esc(p.titulo);
    let estrellas = "";
    for (let n = 1; n <= 5; n++) {
      estrellas += '<button type="button" class="fc-estrella' + (n <= s.estrellas ? ' on' : '') + '" data-accion="estrella" data-clave="' + k + '" data-n="' + n + '" aria-pressed="' + (n <= s.estrellas) + '" aria-label="Calificar con ' + n + (n === 1 ? ' estrella' : ' estrellas') + '">★</button>';
    }
    return '<div class="fc-barra" data-fc-dinamica="barra" role="group" aria-label="Tu estado con este título">' +
      '<div class="fc-seg">' +
        '<button type="button" class="fc-estado" data-accion="pendiente" data-clave="' + k + '" aria-pressed="' + s.pendiente + '">' + icono("pendiente", 17) + '<span>Pendiente</span></button>' +
        '<button type="button" class="fc-estado" data-accion="vista" data-clave="' + k + '" aria-pressed="' + s.vista + '">' + icono("check", 17) + '<span>Vista</span></button>' +
      '</div>' +
      '<div class="fc-estrellas" role="group" aria-label="Tu calificación: ' + (s.estrellas ? s.estrellas + ' de 5' : 'sin calificar') + '">' + estrellas + '</div>' +
    '</div>';
  }

  function htmlTop(p) {
    const mini = p.portada && !ahorro() ? '<img src="' + esc(tmdbTam(p.portada, "w92")) + '" alt="">' : '';
    return '<div class="fc-top" aria-hidden="true">' + mini + '<strong>' + esc(p.titulo) + '</strong></div>';
  }

  function htmlFicha(p) {
    return '<div class="fc" data-titulo="' + esc(p.titulo) + '">' +
      htmlTop(p) + htmlPortada(p) + htmlAcciones(p) + htmlDecidir(p) + htmlSinopsis(p) + htmlDonde(p) +
      htmlReparto(p) + htmlTrailer(p) + htmlTu(p) + htmlNota(p) + htmlSimilares(p) + htmlCuriosidades(p) +
      htmlTecnica(p) + htmlMas(p) + htmlBarra(p) +
      '<p class="fc-anuncio" aria-live="polite"></p>' +
    '</div>';
  }

  /* ---------- Después de pintar ---------- */
  function cuandoCargue(img, fn) {
    if (!img) return;
    if (img.complete && img.naturalWidth) fn();
    else img.addEventListener("load", fn, { once: true });
  }

  function prepararImagenes() {
    det.querySelectorAll(".fc-poster, .fc-img-fondo").forEach(img => cuandoCargue(img, () => img.classList.add("cargada")));
    probarLogo();
    // Póster de respaldo si el de TMDB falla
    const fondoImg = det.querySelector(".fc-img-fondo");
    if (fondoImg) fondoImg.addEventListener("error", () => fondoImg.remove(), { once: true });
  }

  // El logo del título solo se usa si se lee bien sobre el fondo de la ficha
  // (un logo negro desaparecería en modo oscuro): se mide su color promedio contra el fondo.
  function probarLogo() {
    const logo = det.querySelector(".fc-logo");
    const fc = det.querySelector(".fc");
    if (!logo || !fc || !logo.dataset.src) return;
    fc.classList.remove("con-logo");
    const p = estado.p;
    const url = logo.dataset.src;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (estado.p !== p || !logo.isConnected) return;
      let ok = false;
      try {
        const w = 64, h = Math.max(1, Math.round(64 * img.naturalHeight / Math.max(1, img.naturalWidth)));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
        const fondo = document.body.classList.contains("oscuro") ? [22, 22, 26] : [255, 255, 255];
        ok = n > 0 && contraste([r / n, g / n, b / n], fondo) >= 3;
      } catch (e) { ok = false; }
      if (!ok) return;
      if (logo.src !== img.src) logo.src = img.src;
      fc.classList.add("con-logo");
    };
    img.src = esTmdb(url) ? "https://tmdb-proxy.240300696.workers.dev/?url=" + encodeURIComponent(url) : url;
  }

  function prepararSinopsis() {
    const sec = det.querySelector(".fc-sinopsis");
    if (!sec) return;
    sec.classList.add("recortada");
    const p = sec.querySelector("p"), b = sec.querySelector(".fc-leer");
    requestAnimationFrame(() => { if (p.scrollHeight > p.clientHeight + 2) b.hidden = false; else sec.classList.remove("recortada"); });
  }

  function ajustarNota() {
    const t = document.getElementById("notaTexto");
    if (!t) return;
    const ajustar = () => { t.style.height = "auto"; t.style.height = Math.min(320, Math.max(84, t.scrollHeight + 2)) + "px"; };
    ajustar();
    t.addEventListener("input", ajustar);
  }

  function actualizarHoraFin() {
    det.querySelectorAll(".fc-fin[data-min]").forEach(b => { b.textContent = horaFin(Number(b.dataset.min)); });
  }

  function anunciar(texto) {
    const a = det.querySelector(".fc-anuncio");
    if (a) { a.textContent = ""; setTimeout(() => { a.textContent = texto; }, 30); }
  }

  /* ---------- Tráiler de ambiente: el video sin sonido detrás de la portada ---------- */
  function codigoTrailer(p) {
    const es = String(p.trailer_es || "").trim(), en = String(p.trailer_en || "").trim();
    const ok = c => c && c !== "sin tráiler" && /^[\w-]{6,}$/.test(c);
    return ok(es) ? es : ok(en) ? en : "";
  }
  function ambientePermitido() {
    try { if (localStorage.getItem("ficha_ambiente") === "no") return false; } catch (e) {}
    return !ahorro() && !reducido() && navigator.onLine !== false;
  }
  function detenerAmbiente() {
    clearTimeout(timerAmbiente);
    window.removeEventListener("message", alMensajeYoutube);
    modal.classList.remove("fc-con-ambiente");
    const caja = det.querySelector(".fc-ambiente");
    if (caja) caja.innerHTML = "";
    const off = det.querySelector(".fc-ambiente-off");
    if (off) off.hidden = true;
  }
  function alMensajeYoutube(e) {
    let host = "";
    try { host = new URL(e.origin).hostname; } catch (er) { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
    let d = e.data;
    try { d = typeof d === "string" ? JSON.parse(d) : d; } catch (er) { return; }
    const info = d && d.info;
    if (info && info.playerState === 1 && !modal.classList.contains("fc-con-ambiente")) {
      modal.classList.add("fc-con-ambiente");
      const off = det.querySelector(".fc-ambiente-off");
      if (off) off.hidden = false;
    }
  }
  function comandoAmbiente(func) {
    const ifr = det.querySelector(".fc-ambiente iframe");
    if (ifr && ifr.contentWindow) ifr.contentWindow.postMessage(JSON.stringify({ event: "command", func: func, args: "" }), "*");
  }
  function iniciarAmbiente(p) {
    detenerAmbiente();
    const codigo = codigoTrailer(p);
    if (!codigo || !ambientePermitido()) return;
    timerAmbiente = setTimeout(() => {
      if (estado.p !== p || !modal.classList.contains("abierto")) return;
      const caja = det.querySelector(".fc-ambiente");
      if (!caja || caja.firstChild) return;
      const r = caja.getBoundingClientRect();
      const w = Math.max(r.width, r.height * 16 / 9) * 1.12, h = w * 9 / 16;
      caja.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(codigo) +
        '?autoplay=1&mute=1&controls=0&loop=1&playlist=' + encodeURIComponent(codigo) +
        '&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&start=6&enablejsapi=1&origin=' + encodeURIComponent(location.origin) +
        '" title="" tabindex="-1" aria-hidden="true" allow="autoplay; encrypted-media" style="width:' + Math.round(w) + 'px;height:' + Math.round(h) + 'px"></iframe>';
      const ifr = caja.querySelector("iframe");
      window.addEventListener("message", alMensajeYoutube);
      ifr.addEventListener("load", () => {
        const escuchar = () => { try { ifr.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (e) {} };
        escuchar();
        setTimeout(escuchar, 600);
      }, { once: true });
      // Si en 9 segundos no empezó (el navegador bloqueó la reproducción), se quita sin dejar rastro
      setTimeout(() => { if (estado.p === p && !modal.classList.contains("fc-con-ambiente")) detenerAmbiente(); }, 9000);
    }, 2600);
  }

  /* ---------- Modo cine: el tráiler en grande, con la luz del póster alrededor ---------- */
  function abrirModoCine(p) {
    const codigo = codigoTrailer(p);
    if (!codigo) { avisar("Este título no tiene tráiler para el modo cine."); return; }
    detenerAmbiente();
    cerrarModoCine();
    const capa = document.createElement("div");
    capa.className = "fc-cine";
    capa.setAttribute("role", "dialog");
    capa.setAttribute("aria-modal", "true");
    capa.setAttribute("aria-label", "Modo cine: " + p.titulo);
    const c = estado.colores || PALETA_NEUTRA;
    capa.style.setProperty("--fc-1", c[0].join(","));
    capa.style.setProperty("--fc-2", c[1].join(","));
    capa.style.setProperty("--fc-3", c[2].join(","));
    capa.innerHTML = '<div class="fc-cine-luz" aria-hidden="true"></div>' +
      '<div class="fc-cine-pantalla"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(codigo) +
        '?autoplay=1&rel=0&modestbranding=1&cc_load_policy=1&cc_lang_pref=es&hl=es&playsinline=1" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen title="Tráiler de ' + esc(p.titulo) + '"></iframe></div>' +
      '<p class="fc-cine-titulo">' + esc(p.titulo) + '</p>' +
      '<button type="button" class="fc-cine-x" aria-label="Salir del modo cine">×</button>';
    capa.addEventListener("click", e => { if (e.target === capa || e.target.closest(".fc-cine-x")) cerrarModoCine(); });
    document.body.appendChild(capa);
    capa.querySelector(".fc-cine-x").focus({ preventScroll: true });
    vibrar(10);
    try {
      if (capa.requestFullscreen && window.matchMedia("(pointer: coarse)").matches) {
        capa.requestFullscreen().then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
        }).catch(() => {});
      }
    } catch (e) {}
  }
  function cerrarModoCine() {
    const capa = document.querySelector(".fc-cine");
    if (!capa) return false;
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
    capa.remove();
    const b = det.querySelector('[data-fc="cine"]');
    if (b) b.focus({ preventScroll: true });
    return true;
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch (e) {} }
  });

  /* ---------- Sensaciones: vibración y claqueta (opcional) ---------- */
  function vibrar(patron) {
    if (reducido() || !navigator.vibrate) return;
    try { navigator.vibrate(patron); } catch (e) {}
  }
  let audioCtx = null;
  function sonarClaqueta() {
    try { if (localStorage.getItem("sonido_claqueta") !== "si") return; } catch (e) { return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = audioCtx || new AC();
      const ctx = audioCtx;
      const golpe = (t, vol, frec) => {
        const n = Math.floor(ctx.sampleRate * .06);
        const buf = ctx.createBuffer(1, n, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 7);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filtro = ctx.createBiquadFilter();
        filtro.type = "bandpass"; filtro.frequency.value = frec; filtro.Q.value = .8;
        const g = ctx.createGain();
        g.gain.value = vol;
        src.connect(filtro).connect(g).connect(ctx.destination);
        src.start(ctx.currentTime + t);
      };
      golpe(0, .35, 3200);
      golpe(.12, .9, 2100);
    } catch (e) {}
  }

  /* ---------- Imágenes para compartir (historia de Instagram y boleto) ---------- */
  function imagenCors(url) {
    return new Promise(res => {
      if (!url || ahorro()) { res(null); return; }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = "https://tmdb-proxy.240300696.workers.dev/?url=" + encodeURIComponent(tmdbTam(url, "w780"));
      setTimeout(() => res(null), 8000);
    });
  }
  function caminoRedondo(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function partirTexto(ctx, texto, ancho, maxLineas) {
    const palabras = String(texto).split(/\s+/);
    const lineas = [];
    let linea = "";
    palabras.forEach(w => {
      const prueba = linea ? linea + " " + w : w;
      if (ctx.measureText(prueba).width > ancho && linea) { lineas.push(linea); linea = w; } else linea = prueba;
    });
    if (linea) lineas.push(linea);
    if (lineas.length > maxLineas) {
      const cortadas = lineas.slice(0, maxLineas);
      let ultima = cortadas[maxLineas - 1];
      while (ctx.measureText(ultima + "…").width > ancho && ultima.length) ultima = ultima.slice(0, -1);
      cortadas[maxLineas - 1] = ultima.replace(/[\s,.;:]+$/, "") + "…";
      return cortadas;
    }
    return lineas;
  }
  const rgb = c => "rgb(" + c.join(",") + ")";
  const FUENTE = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

  async function lienzoHistoria(p) {
    const W = 1080, H = 1920;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const [c1, c2, c3] = estado.colores || PALETA_NEUTRA;
    const g = ctx.createLinearGradient(0, 0, W * .4, H);
    g.addColorStop(0, rgb(mezcla(c1, [0, 0, 0], .15)));
    g.addColorStop(.55, rgb(mezcla(c2, [0, 0, 0], .5)));
    g.addColorStop(1, rgb(mezcla(c3, [0, 0, 0], .8)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const img = await imagenCors(p.portada);
    if (img) {
      ctx.save();
      ctx.globalAlpha = .5;
      if ("filter" in ctx) ctx.filter = "blur(60px) saturate(1.4)";
      ctx.drawImage(img, -240, -160, W + 480, (W + 480) * 1.5);
      ctx.restore();
      ctx.fillStyle = "rgba(0,0,0,.32)";
      ctx.fillRect(0, 0, W, H);
    }
    // Más oscuro abajo, donde va el texto: se lee con cualquier póster
    const velo = ctx.createLinearGradient(0, H * .5, 0, H);
    velo.addColorStop(0, "rgba(0,0,0,0)");
    velo.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = velo;
    ctx.fillRect(0, 0, W, H);
    const pw = 600, ph = 900, px = (W - pw) / 2, py = 200;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 70; ctx.shadowOffsetY = 28;
    caminoRedondo(ctx, px, py, pw, ph, 34);
    ctx.fillStyle = rgb(mezcla(c1, [0, 0, 0], .3));
    ctx.fill();
    ctx.restore();
    if (img) {
      ctx.save();
      caminoRedondo(ctx, px, py, pw, ph, 34);
      ctx.clip();
      ctx.drawImage(img, px, py, pw, ph);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.font = "800 120px " + FUENTE;
      ctx.textAlign = "center";
      ctx.fillText(inicialesDe(p.titulo), W / 2, py + ph / 2 + 40);
    }
    const m = marcasDe(p.titulo);
    let y = py + ph + 120;
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,.5)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#fff";
    ctx.font = "800 70px " + FUENTE;
    partirTexto(ctx, p.titulo, 920, 2).forEach(l => { ctx.fillText(l, W / 2, y); y += 82; });
    ctx.font = "500 36px " + FUENTE;
    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.fillText([p["año"], directoresDe(p)[0]].filter(Boolean).join(" · "), W / 2, y + 2);
    y += 92;
    const est = m.estrellas || 0;
    if (est) {
      ctx.font = "64px " + FUENTE;
      const paso = 78, x0 = W / 2 - paso * 2;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i < est ? "#ffcc00" : "rgba(255,255,255,.28)";
        ctx.fillText("★", x0 + i * paso, y);
      }
      y += 80;
    }
    const f = fechaVistaDe(m);
    ctx.font = "600 36px " + FUENTE;
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(f ? "La vi el " + fechaLarga(f) : (estadoDe(p).pendiente ? "En mi lista para ver" : "Te la recomiendo"), W / 2, y);
    y += 70;
    if (m.nota) {
      ctx.font = "italic 500 38px " + FUENTE;
      ctx.fillStyle = "rgba(255,255,255,.92)";
      partirTexto(ctx, "“" + String(m.nota).replace(/#\S+/g, "").trim() + "”", 880, 3).forEach(l => { ctx.fillText(l, W / 2, y); y += 52; });
    }
    ctx.font = "600 30px " + FUENTE;
    ctx.fillStyle = "rgba(255,255,255,.6)";
    ctx.fillText("🎬  Mi catálogo de películas", W / 2, H - 110);
    return cv;
  }

  async function lienzoBoleto(p) {
    const b = datosBoleto(p);
    const W = 1200, H = 520, talon = 300;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const [c1, c2, c3] = estado.colores || PALETA_NEUTRA;
    caminoRedondo(ctx, 0, 0, W, H, 36);
    ctx.save();
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, rgb(mezcla(c1, [0, 0, 0], .58)));
    g.addColorStop(.6, rgb(mezcla(c2, [0, 0, 0], .64)));
    g.addColorStop(1, rgb(mezcla(c3, [0, 0, 0], .72)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const img = await imagenCors(p.portada);
    if (img) {
      ctx.save();
      caminoRedondo(ctx, 44, 60, 266, 400, 22);
      ctx.clip();
      ctx.drawImage(img, 44, 60, 266, 400);
      ctx.restore();
    }
    const x = img ? 350 : 56;
    ctx.fillStyle = "rgba(255,255,255,.7)";
    ctx.font = "700 24px " + FUENTE;
    ctx.fillText("ADMITE UNO · FUNCIÓN Nº " + String(b.numero).padStart(3, "0"), x, 96);
    ctx.fillStyle = "#fff";
    ctx.font = "800 54px " + FUENTE;
    let y = 168;
    partirTexto(ctx, p.titulo, W - talon - x - 40, 2).forEach(l => { ctx.fillText(l, x, y); y += 62; });
    ctx.font = "500 28px " + FUENTE;
    ctx.fillStyle = "rgba(255,255,255,.78)";
    ctx.fillText([p["año"], directoresDe(p)[0]].filter(Boolean).join(" · "), x, y + 6);
    ctx.font = "600 30px " + FUENTE;
    ctx.fillStyle = "#fff";
    ctx.fillText((b.fecha ? fechaLarga(b.fecha) : "Fecha sin registrar") + (b.con ? " · con " + b.con : ""), x, 420);
    if (b.estrellas) {
      ctx.font = "40px " + FUENTE;
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i < b.estrellas ? "#ffcc00" : "rgba(255,255,255,.3)"; ctx.fillText("★", x + i * 46, 372); }
    }
    // Talón
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(W - talon, 30); ctx.lineTo(W - talon, H - 30); ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.7)";
    ctx.font = "700 22px " + FUENTE;
    ctx.fillText("SALA", W - talon / 2, 130);
    ctx.fillText("FILA · ASIENTO", W - talon / 2, 260);
    ctx.fillStyle = "#fff";
    ctx.font = "800 64px " + FUENTE;
    ctx.fillText(String(b.sala), W - talon / 2, 200);
    ctx.fillText(b.fila + " · " + b.asiento, W - talon / 2, 330);
    ctx.font = "700 26px " + FUENTE;
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.fillText("Nº " + String(b.numero).padStart(3, "0"), W - talon / 2, 430);
    ctx.restore();
    // Muescas del corte
    ctx.globalCompositeOperation = "destination-out";
    [[W - talon, 0], [W - talon, H]].forEach(([cx, cy]) => { ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalCompositeOperation = "source-over";
    return cv;
  }

  async function compartirLienzo(cv, nombre, titulo) {
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    if (!blob) { avisar("No pude crear la imagen."); return; }
    try {
      const archivo = new File([blob], nombre, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: titulo });
        return;
      }
    } catch (e) { if (e && e.name === "AbortError") return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    avisar("Imagen guardada en tus descargas.");
  }

  const nombreArchivo = (p, sufijo) => (slugDe(p) || "pelicula") + "-" + sufijo + ".png";

  async function mostrarHistoria(p) {
    abrirVentanaSimple("fcHistoria", "Historia para Instagram", '<p class="meta">Preparando tu imagen…</p>');
    const cv = await lienzoHistoria(p);
    const v = document.getElementById("fcHistoria");
    if (!v) return;
    v.querySelector(".ayuda-caja").innerHTML =
      '<button type="button" class="dlg-x" data-cerrar aria-label="Cerrar">×</button><h3>Historia para Instagram</h3>' +
      '<img class="fc-vista-previa" src="' + cv.toDataURL("image/png") + '" alt="Vista previa de la historia de ' + esc(p.titulo) + '">' +
      '<div class="fc-dialogo-acciones"><button type="button" class="pildora destacado" data-fc-guardar>Compartir o guardar</button></div>';
    v.querySelector("[data-fc-guardar]").addEventListener("click", () => compartirLienzo(cv, nombreArchivo(p, "historia"), p.titulo));
  }

  function htmlBoleto(p) {
    const b = datosBoleto(p);
    const c = estado.colores || PALETA_NEUTRA;
    return '<div class="fc-boleto" style="--b1:' + c[0].join(",") + ';--b2:' + c[1].join(",") + ';--b3:' + c[2].join(",") + '">' +
      '<div class="fc-boleto-cuerpo">' +
        (p.portada && !ahorro() ? '<img src="' + esc(tmdbTam(p.portada, "w185")) + '" alt="">' : '') +
        '<div><small>Admite uno · Función nº ' + String(b.numero).padStart(3, "0") + '</small>' +
        '<strong>' + esc(p.titulo) + '</strong>' +
        '<span>' + esc([p["año"], directoresDe(p)[0]].filter(Boolean).join(" · ")) + '</span>' +
        (b.estrellas ? '<span class="fc-boleto-est" aria-label="' + b.estrellas + ' de 5 estrellas">' + "★".repeat(b.estrellas) + '<i>' + "★".repeat(5 - b.estrellas) + '</i></span>' : '') +
        '<em>' + esc(b.fecha ? fechaLarga(b.fecha) : "Fecha sin registrar") + (b.con ? " · con " + esc(b.con) : "") + '</em></div>' +
      '</div>' +
      '<div class="fc-boleto-talon">' +
        '<div><small>Sala</small><b>' + b.sala + '</b></div>' +
        '<div><small>Fila · asiento</small><b>' + b.fila + ' · ' + b.asiento + '</b></div>' +
        '<div><small>Función</small><b>' + String(b.numero).padStart(3, "0") + '</b></div></div>' +
    '</div>';
  }

  function mostrarBoleto(p) {
    abrirVentanaSimple("fcBoletoVentana", "Tu boleto",
      htmlBoleto(p) +
      '<p class="meta fc-boleto-nota">Cada película que marcas como vista suma un boleto a tu pasaporte de cine.</p>' +
      '<div class="fc-dialogo-acciones"><button type="button" class="pildora destacado" data-fc-guardar>Guardar imagen</button>' +
      '<button type="button" class="pildora" data-fc-pasaporte>Ver pasaporte</button></div>');
    const v = document.getElementById("fcBoletoVentana");
    if (!v) return;
    v.querySelector("[data-fc-guardar]").addEventListener("click", async () => compartirLienzo(await lienzoBoleto(p), nombreArchivo(p, "boleto"), p.titulo));
    v.querySelector("[data-fc-pasaporte]").addEventListener("click", () => { v.remove(); abrirPasaporte(); });
  }

  /* ---------- Pasaporte de cine: tus boletos y los países que visitaste con el cine ---------- */
  function abrirPasaporte() {
    const vistas = Nucleo.datos.peliculas().filter(x => estadoDe(x).vista)
      .map(x => ({ p: x, f: fechaVistaDe(marcasDe(x.titulo)) }))
      .sort((a, b) => (b.f || "").localeCompare(a.f || ""));
    if (!vistas.length) {
      abrirVentanaSimple("fcPasaporte", "Pasaporte de cine", '<p class="meta">Tu pasaporte se llena con un boleto por cada película que marques como vista.</p>');
      return;
    }
    const paises = new Map();
    vistas.forEach(v => paisesDe(v.p).forEach(c => paises.set(c, (paises.get(c) || 0) + 1)));
    const minutosTotal = vistas.reduce((s, v) => s + (esSerie(v.p) ? 0 : minutos(v.p)), 0);
    const sellos = [...paises.entries()].sort((a, b) => b[1] - a[1]).map(([c, n], i) =>
      '<span class="fc-sello" style="--giro:' + ((hash(c) % 15) - 7) + 'deg;--tono:' + (hash(c) % 360) + '">' + esc(c) + '<small>' + n + (n === 1 ? ' función' : ' funciones') + '</small></span>').join("");
    const boletos = vistas.slice(0, 60).map((v, i) =>
      '<button type="button" class="fc-talon" data-fc-abrir="' + esc(v.p.titulo) + '">' +
        '<b>Nº ' + String(vistas.length - i).padStart(3, "0") + '</b><span>' + esc(v.p.titulo) + '</span><small>' + esc(v.f ? fechaCorta(v.f) : "sin fecha") + '</small></button>').join("");
    abrirVentanaSimple("fcPasaporte", "Pasaporte de cine",
      '<div class="capsula-stats"><div><b>' + vistas.length + '</b><span>funciones</span></div>' +
      '<div><b>' + paises.size + '</b><span>' + (paises.size === 1 ? 'país' : 'países') + '</span></div>' +
      '<div><b>' + Math.round(minutosTotal / 60) + ' h</b><span>de cine</span></div></div>' +
      (sellos ? '<h4>Sellos</h4><div class="fc-sellos">' + sellos + '</div>' : '') +
      '<h4>Tus boletos</h4><div class="fc-talones">' + boletos + '</div>');
    const v = document.getElementById("fcPasaporte");
    if (v) v.addEventListener("click", e => {
      const b = e.target.closest("[data-fc-abrir]");
      if (!b) return;
      const p = Nucleo.datos.peliculas().find(x => x.titulo === b.dataset.fcAbrir);
      v.remove();
      if (p) { desdeAleatorio = false; abrirDetalle(p); }
    });
  }

  function avisoBoletoNuevo(p) {
    const b = datosBoleto(p);
    let t = det.querySelector(".fc-toast-boleto");
    if (t) t.remove();
    t = document.createElement("div");
    t.className = "fc-toast-boleto";
    t.setAttribute("role", "status");
    t.innerHTML = icono("boleto", 20) + '<span><b>Boleto nº ' + b.numero + '</b> guardado en tu pasaporte</span><button type="button" data-fc="boleto">Ver</button>';
    const barra = det.querySelector(".fc-barra");
    if (barra) barra.insertAdjacentElement("beforebegin", t);
    setTimeout(() => { t.classList.add("sale"); setTimeout(() => t.remove(), 400); }, 5200);
  }

  /* ---------- Abrir, actualizar y cerrar ---------- */
  function despuesDePintar(p, nueva) {
    prepararImagenes();
    prepararSinopsis();
    ajustarNota();
    clearInterval(timerFin);
    timerFin = setInterval(actualizarHoraFin, 30000);
    if (nueva) iniciarAmbiente(p);
    actualizarNavegacion();
  }

  function actualizarNavegacion() {
    const l = estado.lista || [];
    const hay = l.length > 1 && l.includes(estado.p);
    det.querySelectorAll(".fc-nav").forEach(b => { b.hidden = !hay; });
  }

  function abrir(p) {
    const abierto = modal.classList.contains("abierto");
    if (abierto && estado.p && estado.p.titulo === p.titulo && det.querySelector(".fc")) {
      estado.p = p;
      actualizar(p);
      return;
    }
    const direccion = estado.direccion;
    estado.direccion = "";
    estado.p = p;
    if (!direccion || !estado.lista || !estado.lista.includes(p)) estado.lista = contextoNavegacion(p);
    detenerAmbiente();
    modal.classList.add("fc");
    modal.classList.remove("fc-compacta", "fc-desde-der", "fc-desde-izq");
    compactaAntes = false;
    // Sin el fondo de la ficha clásica: el de la ficha de cine sale del póster
    ventana.style.removeProperty("background");
    ventana.setAttribute("aria-labelledby", "fcTitulo");
    det.innerHTML = htmlFicha(p);
    document.getElementById("otra").innerHTML = "";
    aplicarColores(p);
    clearTimeout(timerEntrada);
    if (!reducido()) {
      modal.classList.add(direccion ? "fc-desde-" + direccion : "fc-entra");
      timerEntrada = setTimeout(() => modal.classList.remove("fc-entra", "fc-desde-der", "fc-desde-izq"), 1400);
    }
    modal.classList.add("abierto");
    ventana.scrollTop = 0;
    despuesDePintar(p, true);
  }

  // Cómo volver a encontrar el botón que tenía el foco después de repintar
  function claveFoco(el) {
    if (!el || el === document.body || !det.contains(el)) return null;
    if (el.id) return "#" + CSS.escape(el.id);
    const sel = ["data-accion", "data-n", "data-fc", "data-siguiente", "data-actor"]
      .filter(a => el.hasAttribute(a))
      .map(a => "[" + a + '="' + CSS.escape(el.getAttribute(a)) + '"]').join("");
    return sel ? el.tagName.toLowerCase() + sel : null;
  }

  // Misma película: solo se repintan las partes que dependen de tus marcas
  function actualizar(p) {
    const foco = claveFoco(document.activeElement);
    det.querySelectorAll("[data-fc-dinamica]").forEach(viejo => {
      const tipo = viejo.dataset.fcDinamica;
      if (tipo === "nota") {
        const t = document.getElementById("notaTexto");
        const guardada = marcasDe(p.titulo).nota || "";
        if (t && (document.activeElement === t || t.value === guardada)) {
          const zona = document.getElementById("etiquetasFicha");
          if (zona) zona.innerHTML = etiquetasFichaHtml(t.value);
          return;
        }
      }
      const html = tipo === "tu" ? htmlTu(p) : tipo === "nota" ? htmlNota(p) : tipo === "similares" ? htmlSimilares(p)
        : tipo === "mas" ? htmlMas(p) : tipo === "barra" ? htmlBarra(p) : "";
      if (!html) return;
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      const nuevo = tmp.firstElementChild;
      if (nuevo) viejo.replaceWith(nuevo);
      if (tipo === "nota") ajustarNota();
    });
    if (foco && !det.contains(document.activeElement)) {
      const el = det.querySelector(foco);
      if (el) el.focus({ preventScroll: true });
    }
    if (estado.nuevoBoleto) {
      estado.nuevoBoleto = false;
      if (estadoDe(p).vista) avisoBoletoNuevo(p);
    }
  }

  function cerrar() {
    detenerAmbiente();
    cerrarModoCine();
    clearInterval(timerFin);
    clearTimeout(timerEntrada);
    // «fc» se queda puesta: la hoja se desvanece con su diseño (la ficha clásica la quita al abrirse)
    modal.classList.remove("fc-entra", "fc-desde-der", "fc-desde-izq", "fc-con-ambiente");
    ventana.removeAttribute("aria-labelledby");
    estado.p = null;
    compactaAntes = false;
  }

  // Para la ficha clásica (respaldo): quita todo lo de la ficha de cine
  function quitar() {
    cerrar();
    modal.classList.remove("fc", "fc-compacta");
  }

  function navegar(dir) {
    const p = estado.p;
    const l = estado.lista || [];
    const i = l.indexOf(p);
    if (!p || i < 0 || l.length < 2) return;
    const sig = l[(i + dir + l.length) % l.length];
    estado.direccion = dir > 0 ? "der" : "izq";
    desdeAleatorio = false;
    vibrar(8);
    abrirDetalle(sig);
  }

  /* ---------- Eventos ---------- */
  // Antes del manejador general (app-04g): sensaciones y aviso de boleto al marcar
  det.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-accion]");
    if (!b || !estado.p || !modal.classList.contains("fc")) return;
    const s = estadoDe(estado.p);
    if (b.dataset.accion === "vista" && !s.vista) {
      estado.nuevoBoleto = true;
      sonarClaqueta();
      vibrar([14, 50, 22]);
      anunciar("Marcada como vista.");
    } else if (b.dataset.accion === "vista") { vibrar(10); anunciar("Ya no está marcada como vista."); }
    else if (b.dataset.accion === "pendiente") { vibrar(10); anunciar(s.pendiente ? "Quitada de pendientes." : "Agregada a pendientes."); }
    else if (b.dataset.accion === "estrella") {
      vibrar(8);
      const n = Number(b.dataset.n);
      anunciar(s.estrellas === n ? "Calificación quitada." : "Calificada con " + n + (n === 1 ? " estrella." : " estrellas."));
    }
  }, true);

  det.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-fc]");
    if (!b || !estado.p) return;
    const p = estado.p;
    const accion = b.dataset.fc;
    if (accion === "leer") {
      const sec = b.closest(".fc-sinopsis");
      const abre = sec.classList.contains("recortada");
      sec.classList.toggle("recortada", !abre);
      b.textContent = abre ? "Leer menos" : "Leer más";
      b.setAttribute("aria-expanded", String(abre));
    } else if (accion === "cine") abrirModoCine(p);
    else if (accion === "ambiente-off") {
      detenerAmbiente();
      try { localStorage.setItem("ficha_ambiente", "no"); } catch (er) {}
      const chk = document.getElementById("fichaAmbienteOn");
      if (chk) chk.checked = false;
      avisar("Tráiler de ambiente apagado. Lo puedes volver a encender en Ajustes.");
    } else if (accion === "donde") {
      const d = det.querySelector(".fc-donde");
      if (d) d.scrollIntoView({ behavior: reducido() ? "auto" : "smooth", block: "center" });
    } else if (accion === "historia") mostrarHistoria(p);
    else if (accion === "boleto") mostrarBoleto(p);
    else if (accion === "pasaporte") abrirPasaporte();
    else if (accion === "carta") { cerrarDetalle(); abrirBuzon(); }
    else if (accion === "votar") { cerrarDetalle(); abrirVotacionPareja(); }
    else if (accion === "capitulos") { const t = p.titulo; cerrarDetalle(); if (window.seriesApi) seriesApi.abrir(t); }
    else if (accion === "anterior") navegar(-1);
    else if (accion === "siguiente") navegar(1);
    else if (accion === "progreso") {
      const input = det.querySelector("[data-fc-minuto]");
      const total = minutos(p);
      const v = Math.max(0, Math.min(total || 99999, Math.round(Number(input && input.value) || 0)));
      cambiarEstado(p.titulo, { progresoMin: v });
      if (window.refrescarInicioIA) window.refrescarInicioIA();
      avisar(v ? "Guardado: te quedaste en el minuto " + v + "." : "Avance borrado.");
      actualizar(p);
    }
  });

  // El enlace copiado y el texto compartido se avisan donde se ven (la ficha tapa la línea de estado)
  det.addEventListener("click", e => {
    if (!modal.classList.contains("fc")) return;
    if (e.target.id === "btnEnlace") setTimeout(() => avisar("Enlace de la ficha pública copiado."), 120);
  });

  det.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-fc-minuto]")) {
      e.preventDefault();
      const b = det.querySelector('[data-fc="progreso"]');
      if (b) b.click();
    }
  });

  // Barra superior compacta y pausa del ambiente cuando la portada ya no se ve
  ventana.addEventListener("scroll", () => {
    if (!modal.classList.contains("fc")) return;
    const portada = det.querySelector(".fc-portada");
    const limite = portada ? portada.offsetHeight - 70 : 200;
    const compacta = ventana.scrollTop > limite;
    if (compacta === compactaAntes) return;
    compactaAntes = compacta;
    modal.classList.toggle("fc-compacta", compacta);
    if (modal.classList.contains("fc-con-ambiente")) comandoAmbiente(compacta ? "pauseVideo" : "playVideo");
  }, { passive: true });

  // Deslizar a los lados: título anterior o siguiente (abajo, cerrar, ya lo hace app-04f)
  let toque = null;
  ventana.addEventListener("touchstart", e => {
    if (!modal.classList.contains("fc") || e.touches.length !== 1 ||
        e.target.closest(".fc-carrusel, textarea, input, iframe, .fc-estrellas, .fc-proveedores")) { toque = null; return; }
    toque = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  ventana.addEventListener("touchend", e => {
    if (!toque) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - toque.x, dy = t.clientY - toque.y, dt = Date.now() - toque.t;
    toque = null;
    if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.7 && dt < 650) navegar(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Teclado: ← → cambian de título; Esc sale primero del modo cine
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && document.querySelector(".fc-cine")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cerrarModoCine();
      return;
    }
    if (!modal.classList.contains("abierto") || !modal.classList.contains("fc")) return;
    if (e.altKey || e.ctrlKey || e.metaKey || (typeof enCampoDeTexto === "function" && enCampoDeTexto(e.target))) return;
    if (document.querySelector(".ayuda-atajos, .fc-cine")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); navegar(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); navegar(-1); }
  }, true);

  // Cambio de tema: los colores se recalculan para conservar el contraste
  if (window.Nucleo) Nucleo.on("tema:cambiado", () => {
    if (!estado.p || !modal.classList.contains("fc")) return;
    aplicarColores(estado.p);
    probarLogo();
  }, "ficha-cine");

  // Ajustes: tráiler de ambiente y sonido de claqueta
  (function ajustes() {
    const amb = document.getElementById("fichaAmbienteOn");
    if (amb) {
      amb.checked = (function () { try { return localStorage.getItem("ficha_ambiente") !== "no"; } catch (e) { return true; } })();
      amb.addEventListener("change", () => { try { localStorage.setItem("ficha_ambiente", amb.checked ? "si" : "no"); } catch (e) {} });
    }
    const cla = document.getElementById("claquetaOn");
    if (cla) {
      cla.checked = (function () { try { return localStorage.getItem("sonido_claqueta") === "si"; } catch (e) { return false; } })();
      cla.addEventListener("change", () => {
        try { localStorage.setItem("sonido_claqueta", cla.checked ? "si" : "no"); } catch (e) {}
        if (cla.checked) sonarClaqueta();
      });
    }
    const pas = document.getElementById("pasaporteBtn");
    if (pas) pas.addEventListener("click", abrirPasaporte);
  })();

  window.FichaCine = { abrir, cerrar, quitar, abrirPasaporte, navegar };
  // Fase 6: las imágenes para compartir de «Tu año en cine» (app-33) usan las mismas herramientas
  window.Lienzo = { imagenCors, caminoRedondo, partirTexto, compartir: compartirLienzo, tmdbTam, esTmdb, hash, FUENTE };
  if (window.Nucleo) Nucleo.registrar("ficha-cine", { version: "1.0", emite: [], escucha: ["tema:cambiado"] });
})();
