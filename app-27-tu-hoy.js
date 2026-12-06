/* ===== Tu Hoy · módulo app-27 =====
   Inicio en tres piezas: el saludo con una frase de Estela que resume tu día, una sola tarjeta con la
   decisión del momento y una bandeja con los avisos del día (planes con alguien, estrenos de tus sagas,
   próximos en cine y pendientes que llevan mucho esperando). La tarjeta cambia con la hora: de día
   «Planea tu noche» (apartas una película para la noche), de noche «Tu función de hoy» y a la mañana
   siguiente «¿Qué te pareció?», con estrellas para lo que viste anoche; un maratón a medias va primero.
   Sustituye al encabezado de app-23 (#inteligente), a «Para esta noche» (#principal) y a los avisos
   sueltos, que quedan ocultos en Inicio. Todo se calcula con los datos que ya tiene la app: no llama a internet. ===== */
(function () {
  const $ = id => document.getElementById(id);
  const raiz = $("inicioBloques");
  const secHoy = $("tuHoy"), secDecision = $("decision"), secBandeja = $("bandeja");
  if (!raiz || !secHoy || !secDecision || !secBandeja) return;
  // Con esta clase, estilos-tu-hoy.css ordena Inicio y oculta lo que Tu Hoy reemplaza
  document.body.classList.add("tu-hoy");

  const P = () => (window.Nucleo && Nucleo.datos.peliculas && Nucleo.datos.peliculas()) || [];
  const M = () => (window.Nucleo && Nucleo.datos.marcas && Nucleo.datos.marcas()) || {};
  const marca = t => M()[t] || {};
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
  const isoDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : isoDe(new Date()));
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
  const junto = s => String(s).replace(/ /g, "\u00a0");   // «2 h 46 min» sin cortes de línea
  const conPunto = s => (/[.!?…]$/.test(s) ? s : s + ".");   // «… a las 11:04 p.m.» no lleva otro punto

  function minutosDe(p) {
    const s = String((p && p.duracion) || "");
    const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*min/i);
    if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    const n = s.match(/^\s*(\d+)\s*$/);
    return n ? Number(n[1]) : 0;
  }
  function duracionTexto(min) {
    if (!min) return "";
    const h = Math.floor(min / 60), m = min % 60;
    return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
  }
  const horaTexto = d => d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }).replace(/\s+/g, "\u00a0");
  function lunesDe(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  /* ---------- 1) Saludo, frase de Estela y resumen de una línea ---------- */
  function resumen() {
    const lunes = isoDe(lunesDe(new Date()));
    const semanas = new Set();
    let semana = 0, pendientes = 0;
    P().forEach(p => {
      const e = estadoDe(p), m = marca(p.titulo);
      if (e.pendiente && !e.vista && !m.descartada) pendientes++;
      (typeof fechasVistaDe === "function" ? fechasVistaDe(m) : []).forEach(f => {
        if (f >= lunes) semana++;
        const d = fechaDeISO(f);
        if (d) semanas.add(isoDe(lunesDe(d)));
      });
    });
    // Racha: semanas seguidas con algo visto, desde esta (o desde la pasada si esta va en cero)
    let racha = 0;
    const d = lunesDe(new Date());
    if (!semanas.has(isoDe(d))) d.setDate(d.getDate() - 7);
    while (semanas.has(isoDe(d))) { racha++; d.setDate(d.getDate() - 7); }
    return { semana, pendientes, racha };
  }

  function nombre() {
    try { return String(localStorage.getItem("nombre_usuario") || "").trim().split(/\s+/)[0]; } catch (e) { return ""; }
  }

  const ICONO_ESTELA = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>';
  let htmlHoy = "";
  function pintarHoy() {
    const d = new Date(), h = d.getHours();
    const saludo = h < 6 ? "Buenas noches" : h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
    const fecha = d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
    const r = resumen();
    const partes = [
      r.semana ? plural(r.semana, "vista", "vistas") + " esta semana" : "Nada visto esta semana",
      r.pendientes ? plural(r.pendientes, "pendiente", "pendientes") : "",
      r.racha >= 2 ? r.racha + " semanas seguidas" : ""
    ].filter(Boolean);
    const n = nombre();
    const frase = fraseEstela();
    const html =
      '<p class="th-fecha">' + esc(mayus(fecha)) + '</p>' +
      '<h2 class="th-saludo">' + esc(saludo + (n ? ", " + n : "")) + '</h2>' +
      '<p class="th-resumen">' + partes.map(x => esc(junto(x))).join('<span aria-hidden="true"> · </span>') + '</p>' +
      // Estela resume tu día en una o dos frases (se arma aquí mismo, sin la IA)
      (frase ? '<p class="th-estela"><span class="th-estela-icono" aria-hidden="true">' + ICONO_ESTELA + '</span><span class="th-estela-texto"><span class="th-sr">Estela: </span>' + frase + '</span></p>' : '') +
      // Acceso a tu ADN cinéfilo (app-30), cuando ya hay con qué calcularlo
      (window.AdnCinefilo && AdnCinefilo.calcular() ? '<button type="button" class="th-adn" data-adn>' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8.5 7.5h7M8.5 16.5h7"/></svg>' +
        'Tu ADN cinéfilo</button>' : '');
    if (htmlHoy !== html) { htmlHoy = html; secHoy.innerHTML = html; }
  }

  /* ---------- 2) Una sola decisión arriba, según el momento ---------- */
  const NOCHE = 21;                        // hora a la que se propone la función de la noche
  const PLAN = "tuhoy_plan_noche";         // { fecha, titulo }: lo que apartaste para esta noche
  const esDia = d => d.getHours() >= 5 && d.getHours() < 18;
  // La hora de dormir de esta noche: 11:30 p.m. entre semana; 12:30 a.m. los viernes y sábados
  function dormirDe(ahora) {
    const d = new Date(ahora);
    if (d.getHours() < 5) d.setDate(d.getDate() - 1);
    const finde = d.getDay() === 5 || d.getDay() === 6;
    d.setHours(finde ? 24 : 23, 30, 0, 0);
    return d;
  }
  const inicioNoche = ahora => { const d = new Date(ahora); d.setHours(NOCHE, 0, 0, 0); return d; };
  // Cuándo empezaría: de día, a las 9 de la noche que planeas; de noche, ya (en múltiplos de 5 minutos)
  function inicioDe(ahora) {
    if (esDia(ahora)) return inicioNoche(ahora);
    const d = new Date(ahora);
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    return d;
  }
  // Minutos libres antes de dormir; de día, los de la noche que planeas
  function minutosLibres(ahora) {
    if (ahora.getHours() < 5) return 100;
    return Math.max(40, Math.round((dormirDe(ahora) - inicioDe(ahora)) / 60000));
  }
  // Lo apartado para hoy (y, de madrugada, lo de anoche)
  function planNoche(ahora) {
    const pl = leer(PLAN, null);
    if (!pl || !pl.titulo || !pl.fecha) return null;
    const ayer = new Date(ahora);
    ayer.setDate(ayer.getDate() - 1);
    return pl.fecha === isoDe(ahora) || (ahora.getHours() < 5 && pl.fecha === isoDe(ayer)) ? pl : null;
  }

  // Promedio de tus estrellas por género (solo con 2 o más calificadas)
  function gustos() {
    const suma = {};
    P().forEach(p => {
      const e = estadoDe(p);
      if (!e.vista || !e.estrellas) return;
      String(p.genero || "").split(",").map(g => g.trim()).filter(Boolean).forEach(g => {
        const s = suma[g] || (suma[g] = { total: 0, n: 0 });
        s.total += Number(e.estrellas); s.n++;
      });
    });
    const out = {};
    Object.keys(suma).forEach(g => { if (suma[g].n >= 2) out[g] = suma[g].total / suma[g].n; });
    return out;
  }

  function candidatos() {
    const ahora = new Date();
    const hoy = hoyIso();
    const libres = minutosLibres(ahora);
    const plan = planNoche(ahora);
    const media = gustos();
    const series = window.seriesApi && seriesApi.lista ? seriesApi.lista() : [];
    const todas = P();
    const lista = [];
    todas.forEach(p => {
      const e = estadoDe(p), m = marca(p.titulo);
      if (e.vista || m.descartada) return;
      const estreno = String(p.estreno || "").slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(estreno) && estreno > hoy) return;   // aún no se estrena
      if (m.conAlguien && m.conFecha && m.conFecha > hoy) return;          // guardada para ese día
      const apartada = !!plan && plan.titulo === p.titulo;
      let puntos = 0, razon = "", ep = null;
      const serie = esSerie(p);
      if (serie) {
        const s = series.find(x => norm(x.titulo) === norm(p.titulo));
        const pr = s ? seriesApi.progreso(s) : null;
        if (pr && pr.vistos > 0 && pr.vistos < pr.total && pr.siguiente) {
          ep = pr.siguiente; puntos += 34;
          razon = "Vas en el " + pr.vistos + " de " + pr.total;
        } else if (!e.pendiente && !apartada) return;
        else if (pr && pr.total && pr.siguiente) ep = pr.siguiente;
      } else if (!e.pendiente && !m.conAlguien && !apartada) {
        // Fuera de pendientes: solo si encaja mucho con tus gustos
        const g = mejorGusto(p, media);
        if (!g || g.media < 4.3) return;
        puntos -= 6;
      }
      if (m.conAlguien && m.conFecha === hoy) { puntos += 100; razon = "Hoy con " + (m.conQuien || "alguien"); }
      if (e.pendiente) {
        const d = typeof diasPendiente === "function" ? diasPendiente(p) : null;
        puntos += 20 + Math.min(d || 0, 120) / 12;
        if (!razon) razon = d > 14 ? "Lleva " + d + " días en tus pendientes" : "En tus pendientes";
      }
      // En una saga, primero la parte anterior
      const orden = Number(p.saga_orden);
      if (p.saga && orden > 1) {
        const previa = todas.find(x => x.saga === p.saga && Number(x.saga_orden) === orden - 1);
        if (previa && !estadoDe(previa).vista) puntos -= 40;
      }
      const dur = minutosDe(p) || (serie ? 45 : 110);
      if (libres !== null) puntos += dur > libres + 10 ? -30 : 5;
      const g = mejorGusto(p, media);
      if (g) puntos += (g.media - 3) * 4;
      // Lo que apartaste para esta noche va primero
      if (apartada) puntos += 200;
      lista.push({ p, puntos, razon, ep, dur, gusto: g, apartada });
    });
    lista.sort((a, b) => b.puntos - a.puntos || a.p.titulo.localeCompare(b.p.titulo, "es"));
    return lista.slice(0, 6);
  }

  function mejorGusto(p, media) {
    // Con el cerebro de gustos (app-29): afinidad con todo lo que te gusta, no solo el género
    if (window.Cerebro && Cerebro.listo()) {
      const a = Cerebro.afinidad(p);
      if (!a || a.pct < 62) return null;
      return { pct: a.pct, media: 3 + (a.pct - 50) / 25, texto: a.pct + " % para ti" + (a.razones[0] ? " · " + a.razones[0] : "") };
    }
    let mejor = null;
    String(p.genero || "").split(",").map(g => g.trim()).forEach(g => {
      if (media[g] && (!mejor || media[g] > mejor.media)) mejor = { genero: g, media: media[g] };
    });
    if (mejor) mejor.texto = mejor.genero + " · tu promedio " + mejor.media.toFixed(1) + " ★";
    return mejor && mejor.media >= 3.5 ? mejor : null;
  }

  /* «¿Qué te pareció?»: de 5:00 a 17:59, lo que viste anoche y aún no calificas */
  const PALABRA = { 1: "No era para mí", 2: "No me convenció", 3: "Está bien", 4: "Muy buena", 5: "Una joya" };
  let gracias = null;   // { titulo, f, n, t }: la calificaste aquí; queda a la vista hasta «Listo» (o 15 minutos)
  function porCalificar(ahora) {
    if (gracias) {
      const p = P().find(x => x.titulo === gracias.titulo), nota = String(marca(gracias.titulo).nota || "").trim();
      if (p && !nota && Date.now() - gracias.t < 15 * 60e3) return { p, f: gracias.f, n: gracias.n };
      gracias = null;
    }
    if (!esDia(ahora) || typeof fechaVistaDe !== "function") return null;
    const ayer = new Date(ahora);
    ayer.setDate(ayer.getDate() - 1);
    const dias = [isoDe(ahora), isoDe(ayer)], c = cerrados(), porDia = {}, lista = [];
    P().forEach(p => {
      const m = marca(p.titulo), f = fechaVistaDe(m);
      if (!dias.includes(f)) return;
      porDia[f] = (porDia[f] || 0) + 1;
      if (esSerie(p) || Number(m.estrellas) > 0 || String(m.nota || "").trim() || c["resena:" + p.titulo]) return;
      lista.push({ p, f, n: 0 });
    });
    // Más de 3 marcadas el mismo día es poner al día el catálogo, no una noche de cine
    return lista.filter(x => porDia[x.f] <= 3)
      .sort((a, b) => b.f.localeCompare(a.f) || a.p.titulo.localeCompare(b.p.titulo, "es"))[0] || null;
  }

  // Un maratón (app-39) en pausa entre dos películas: lo que toca es seguirlo
  function maratonEnPausa() {
    if (!window.Maraton || !Maraton.avisos || !Maraton.activo) return null;
    const a = Maraton.avisos()[0], m = Maraton.activo();
    const p = a && m && P().find(x => x.titulo === a.titulo);
    if (!p) return null;
    const i = m.titulos.indexOf(p.titulo);
    const despues = m.titulos.slice(i + 1).find(t => !m.hechas.includes(t)) || "";
    return { p, pos: i + 1, total: m.titulos.length, hechas: m.hechas.length, dur: minutosDe(p) || 110, despues };
  }

  let opciones = [], indice = 0, firmaOpciones = "", htmlDecision = "", htmlBandeja = "";
  // Lo que muestra la tarjeta: su modo, su película y la propuesta para la noche (la frase de Estela la usa)
  let vista = { modo: "", item: null, noche: null, mar: null, res: null };
  const imagen = (url, tam) => String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, "$1" + tam + "/");

  const ICONO_DC = {
    play: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    otra: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>',
    oraculo: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>',
    luna: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    calendario: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16M12 13v4M10 15h4"/></svg>',
    pluma: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    estrella: '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 3.3l2.55 5.47 5.95.73-4.38 4.08 1.13 5.92L12 16.6l-5.25 2.9 1.13-5.92L3.5 9.5l5.95-.73z"/></svg>'
  };
  const boton = (accion, clase, icono, texto, extra) =>
    '<button type="button" class="' + clase + '" data-dc="' + accion + '"' + (extra || "") + '>' + (ICONO_DC[icono] || "") + texto + '</button>';
  function estrellas(n) {
    return '<div class="dc-estrellas" role="group" aria-label="Tu calificación">' + [1, 2, 3, 4, 5].map(i =>
      '<button type="button" class="dc-estrella' + (i <= n ? " llena" : "") + '" data-dc="estrella" data-n="' + i + '" aria-pressed="' + (i === n) + '" aria-label="' +
        plural(i, "estrella", "estrellas") + ": " + PALABRA[i].toLowerCase() + '">' + ICONO_DC.estrella + '</button>').join("") + '</div>';
  }

  // La tarjeta: fondo y póster de la película (el póster abre su ficha), textos y botones
  function tarjeta(p, o) {
    const limitado = typeof datosLimitados === "function" && datosLimitados();
    const fondoUrl = !limitado && (p.fondo || p.backdrop) ? imagen(p.fondo || p.backdrop, "w780") : "";
    const poster = !limitado && p.portada ? imagen(p.portada, "w185") : "";
    const fondo = fondoUrl || (poster ? imagen(p.portada, "w342") : "");
    return '<div class="dc-tarjeta' + (fondoUrl ? " con-fondo" : "") + (o.animar ? " dc-cambia" : "") + '" data-modo="' + o.modo + '">' +
      (fondo ? '<img class="dc-fondo" src="' + esc(fondo) + '" alt="" decoding="async">' : "") +
      '<div class="dc-velo" aria-hidden="true"></div>' +
      '<div class="dc-cuerpo">' +
        '<button type="button" class="dc-ficha" data-dc="ficha" aria-label="Ver la ficha de «' + esc(p.titulo) + '»">' +
          (poster ? '<img class="dc-poster" src="' + esc(poster) + '" alt="" decoding="async" width="84" height="126">' : '<span class="dc-poster dc-sin-poster" aria-hidden="true">' + esc(p.titulo.charAt(0)) + '</span>') +
        '</button>' +
        '<div class="dc-texto" aria-live="polite">' +
          '<p class="dc-etiqueta">' + esc(o.etiqueta) + '</p>' +
          '<p class="dc-titulo">' + esc(p.titulo) + '</p>' +
          (o.datos ? '<p class="dc-datos">' + esc(o.datos) + '</p>' : "") +
          (o.motivo ? '<p class="dc-motivo">' + esc(o.motivo) + '</p>' : "") +
          (o.pregunta ? '<p class="dc-pregunta">' + esc(o.pregunta) + '</p>' : "") +
        '</div>' +
      '</div>' +
      (o.estrellas !== undefined ? estrellas(o.estrellas) : "") +
      '<div class="dc-acciones">' + o.acciones + '</div>' +
    '</div>';
  }

  function tarjetaMaraton(mz, animar) {
    const ini = new Date(Math.ceil(Date.now() / 300000) * 300000);   // ya, en múltiplos de 5 minutos
    const fin = new Date(ini.getTime() + mz.dur * 60000);
    return tarjeta(mz.p, {
      modo: "maraton", animar,
      etiqueta: "Tu maratón · " + mz.pos + " de " + mz.total,
      datos: junto(duracionTexto(mz.dur)) + " · termina a\u00a0las\u00a0" + horaTexto(fin),
      motivo: mz.despues ? "Después sigue «" + mz.despues + "»" : "Es la última del maratón",
      acciones: boton("maraton", "dc-empezar", "play", "Ver la siguiente") + boton("maratonFin", "dc-otra", "", "Terminar aquí")
    });
  }

  function tarjetaResena(r, animar) {
    const ahora = new Date();
    const cuando = ahora.getHours() < 12 ? "Anoche viste" : r.f === isoDe(ahora) ? "Hoy viste" : "Ayer viste";
    return tarjeta(r.p, {
      modo: "resena", animar, etiqueta: cuando,
      pregunta: r.n ? "Le diste " + plural(r.n, "estrella", "estrellas") + ": " + junto(PALABRA[r.n].toLowerCase()) + "." : "¿Qué te pareció?",
      estrellas: r.n,
      acciones: r.n
        ? boton("resena", "dc-empezar", "pluma", "Escribir reseña") + boton("listo", "dc-otra", "", "Listo")
        : boton("resena", "dc-otra", "pluma", "Escribir reseña") + boton("despues", "dc-oraculo", "", "Después")
    });
  }

  function tarjetaPropuesta(x, modo, animar) {
    const ini = inicioDe(new Date()), fin = new Date(ini.getTime() + x.dur * 60000);
    const ep = x.ep ? "T" + x.ep.temporada + " · E" + x.ep.episodio + (x.ep.titulo ? " «" + x.ep.titulo + "»" : "") : "";
    const etiqueta = (modo === "noche" ? "Tu función de hoy" : modo === "apartada" ? "Apartada para esta noche" : "Planea tu noche") + (ep ? " · " + ep : "");
    // «a las 10:04 p.m.» y «a 11:04 p.m.» no se separan de su hora
    const horario = modo === "noche" ? "termina a\u00a0las\u00a0" + horaTexto(fin) : "de\u00a0" + horaTexto(ini) + " a\u00a0" + horaTexto(fin);
    const datos = [junto(duracionTexto(x.dur)), horario].filter(Boolean).join(" · ");
    const motivo = [x.apartada && modo === "noche" ? "La apartaste para esta noche" : "", x.razon, x.gusto ? x.gusto.texto : ""].filter(Boolean).join(" · ");
    const otra = opciones.length > 1
      ? boton("otra", "dc-otra", "otra", "Otra", ' aria-label="Otra opción (' + ((indice % opciones.length) + 1) + ' de ' + opciones.length + ')"') : "";
    const elegir = boton("oraculo", "dc-oraculo", "oraculo", "Ayúdame a elegir");
    let acciones;
    if (modo === "dia") acciones = boton("apartar", "dc-empezar", "luna", "Apartar para esta noche") + otra + elegir;
    else if (modo === "apartada") acciones = boton("calendario", "dc-empezar", "calendario", "Agregar al calendario") + boton("cambiar", "dc-otra", "otra", "Cambiar") + boton("empezar", "dc-oraculo", "play", "Ver ahora");
    else acciones = boton("empezar", "dc-empezar", "play", window.ModoFuncion ? ModoFuncion.etiqueta(x.p, !!x.ep) : x.ep ? "Seguir" : "Empezar") + otra + elegir;
    return tarjeta(x.p, { modo, animar, etiqueta, datos, motivo, acciones });
  }

  function pintarDecision(animar, evitar) {
    const ahora = new Date();
    const lista = candidatos();
    const firma = lista.map(x => x.p.titulo).join("|");
    if (firma !== firmaOpciones) { firmaOpciones = firma; opciones = lista; indice = 0; }
    else opciones = lista;
    // «Cambiar» no vuelve a proponer la misma
    if (evitar && opciones.length > 1 && opciones[indice % opciones.length].p.titulo === evitar) indice = (indice + 1) % opciones.length;
    const x = opciones[indice % Math.max(1, opciones.length)] || null;
    const mar = maratonEnPausa();
    const res = mar ? null : porCalificar(ahora);
    const modo = mar ? "maraton" : res ? "resena" : !x ? "" : !esDia(ahora) ? "noche" : x.apartada ? "apartada" : "dia";
    vista = { modo, item: mar || res || x, noche: mar ? null : x, mar, res };
    if (!modo) {
      htmlDecision = "";
      secDecision.innerHTML = "";
      secDecision.hidden = true;
      return;
    }
    secDecision.hidden = false;
    const html = mar ? tarjetaMaraton(mar, animar) : res ? tarjetaResena(res, animar) : tarjetaPropuesta(x, modo, animar);
    if (htmlDecision !== html) {
      htmlDecision = html;
      secDecision.innerHTML = html;
      // El tema de la película (app-31) toma el color de esta tarjeta
      if (window.Nucleo && Nucleo.emit) Nucleo.emit("tuhoy:propuesta", { titulo: vista.item.p.titulo });
    }
  }

  // Un evento a las 9 de la noche, con aviso 15 minutos antes, para el calendario del teléfono
  const utc = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escIcs = s => String(s).replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\r?\n/g, "\\n");
  function calendarioNoche(x) {
    const ini = inicioNoche(new Date()), fin = new Date(ini.getTime() + x.dur * 60000);
    const nombre = x.p.titulo + (x.ep ? " (T" + x.ep.temporada + " · E" + x.ep.episodio + ")" : "");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Catálogo de películas//Tu noche//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT", "UID:noche-" + hoyIso() + "@catalogo-peliculas", "SEQUENCE:" + Math.round(Date.now() / 60000), "DTSTAMP:" + utc(new Date()),
      "DTSTART:" + utc(ini), "DTEND:" + utc(fin), "SUMMARY:" + escIcs("Ver: " + nombre),
      "DESCRIPTION:" + escIcs("Dura " + duracionTexto(x.dur) + ". La apartaste en Tu Hoy."),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + escIcs("En 15 minutos: " + nombre), "TRIGGER:-PT15M", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
    try {
      const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "noche-" + hoyIso() + ".ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    } catch (e) { return false; }
  }

  function empezar(x) {
    // Modo Función (app-31): la pantalla de sala con la hora de término
    if (window.ModoFuncion) { ModoFuncion.empezar(x.p, { ep: x.ep, min: x.dur }); return; }
    if (x.ep && window.seriesApi) { seriesApi.abrir(x.p.titulo); return; }
    if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false;
    abrirDetalle(x.p);
  }

  secDecision.addEventListener("click", e => {
    const b = e.target.closest("[data-dc]");
    if (!b) return;
    const accion = b.dataset.dc, it = vista.item, p = it && it.p;
    const enfocar = sel => { const el = secDecision.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
    if (accion === "otra") {
      indice = (indice + 1) % Math.max(1, opciones.length);
      pintarDecision(true);
      pintarHoy();
      enfocar("[data-dc=otra]");
      return;
    }
    if (accion === "oraculo") { if (window.Oraculo) Oraculo.abrir({ origen: "inicio" }); return; }
    if (!p) return;
    if (accion === "ficha") { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); return; }
    if (accion === "empezar") { empezar(it); return; }
    if (accion === "apartar") {
      guardar(PLAN, { fecha: hoyIso(), titulo: p.titulo });
      pintarDecision(true);
      pintarHoy();
      enfocar("[data-dc=calendario]");
      return;
    }
    if (accion === "cambiar") {
      guardar(PLAN, null);
      pintarDecision(true, p.titulo);
      pintarHoy();
      enfocar("[data-dc=apartar]");
      return;
    }
    if (accion === "calendario") {
      if (calendarioNoche(it) && typeof avisar === "function") avisar(conPunto("Abre el archivo para agregar «" + p.titulo + "» a tu calendario a las " + horaTexto(inicioNoche(new Date()))));
      return;
    }
    if (accion === "estrella") {
      const n = Number(b.dataset.n);
      gracias = { titulo: p.titulo, f: it.f, n, t: Date.now() };
      if (Number(marca(p.titulo).estrellas) !== n) cambiarEstado(p.titulo, { estrellas: n });
      if (typeof refrescarTodo === "function") refrescarTodo(); else pintarTodo();
      enfocar('[data-dc=estrella][data-n="' + n + '"]');
      return;
    }
    if (accion === "resena") { if (window.EstelaCritica) EstelaCritica.abrir(p.titulo); return; }
    if (accion === "listo" || accion === "despues") {
      // «Listo»: ya está calificada, la bandeja tampoco pregunta. «Después»: ni la tarjeta ni la bandeja hoy.
      gracias = null;
      if (accion === "listo") cerrar("critica:" + p.titulo, masDias(7));
      else { cerrar("resena:" + p.titulo, hoyIso()); cerrar("critica:" + p.titulo, hoyIso()); }
      pintarTodo(true);
      enfocar(".dc-acciones button");
      return;
    }
    if (accion === "maraton") { if (window.Maraton) Maraton.seguir(); return; }
    if (accion === "maratonFin") {
      if (window.Maraton) Maraton.terminar();
      if (typeof avisar === "function") avisar("Maratón terminado");
      pintarTodo(true);
      enfocar(".dc-acciones button");
    }
  });

  /* ---------- La frase de Estela: tu día en una o dos frases ---------- */
  // El clima que ya guardó Inicio (app-23), si es de las últimas 3 horas
  function climaHoy() {
    const c = leer("clima_cache", null), d = c && c.dato;
    if (!d || !(Date.now() - c.t < 3 * 3600e3)) return "";
    const k = Number(d.codigo);
    if (k >= 95) return "tormenta";
    if ((k >= 51 && k <= 67) || (k >= 80 && k <= 82) || Number(d.lluvia) >= 70) return "lluvia";
    if ((k >= 71 && k <= 77) || k === 85 || k === 86) return "nieve";
    if (k === 45 || k === 48) return "niebla";
    if (Number(d.temp) <= 12) return "frío";
    return "";
  }
  const peli = t => '<b class="th-peli">«' + esc(t) + '»</b>';
  function cuandoEs(iso) {
    const d = typeof diasHasta === "function" ? diasHasta(iso) : 0;
    if (d === 0) return "hoy";
    if (d === 1) return "mañana";
    const f = fechaDeISO(iso);
    return f ? "el " + DIAS[f.getDay()] + (d > 6 ? " " + f.getDate() : "") : "pronto";
  }
  // Un plan con alguien en los próximos 7 días
  function planProximo(v) {
    const hoy = hoyIso(), limite = masDias(6), destacada = v.noche && v.noche.p.titulo;
    let mejor = null;
    P().forEach(p => {
      const m = marca(p.titulo), f = m.conFecha;
      if (!m.conAlguien || !/^\d{4}-\d{2}-\d{2}$/.test(f || "") || f < hoy || f > limite || m.vista) return;
      if (f === hoy && p.titulo === destacada) return;   // ya lo dice la primera frase («… con Ana»)
      if (!mejor || f < mejor.f) mejor = { p, m, f };
    });
    if (!mejor) return "";
    return mayus(cuandoEs(mejor.f)) + " tienes plan" + (mejor.m.conQuien ? " con " + esc(mejor.m.conQuien) : "") + ": " + peli(mejor.p.titulo) + ".";
  }
  // El estreno de algo que esperas (en tus pendientes o de una saga que ya empezaste) en los próximos 7 días
  function estrenoProximo() {
    const hoy = hoyIso(), limite = masDias(7), todas = P();
    const sigues = new Set(todas.filter(p => p.saga && estadoDe(p).vista).map(p => p.saga));
    const x = todas.filter(p => {
      const f = String(p.estreno || "").slice(0, 10), m = marca(p.titulo);
      return /^\d{4}-\d{2}-\d{2}$/.test(f) && f > hoy && f <= limite && !m.vista && !m.descartada && (m.pendiente || sigues.has(p.saga));
    }).sort((a, b) => String(a.estreno).localeCompare(String(b.estreno)))[0];
    return x ? mayus(cuandoEs(String(x.estreno).slice(0, 10))) + " se estrena " + peli(x.titulo) + "." : "";
  }
  // Lo que viste estos días y aún no le cuentas a Estela (si no lo pregunta ya la tarjeta)
  function resenaDebida(v) {
    if (!window.EstelaCritica || !EstelaCritica.pendientes) return "";
    const c = cerrados();
    const p = EstelaCritica.pendientes().find(p => !esSerie(p) && !c["critica:" + p.titulo] && !(v.res && v.res.p.titulo === p.titulo));
    return p ? "Aún no me cuentas qué te pareció " + peli(p.titulo) + "." : "";
  }
  function fraseEstela() {
    const ahora = new Date(), v = vista, partes = [];
    if (v.mar) {
      partes.push("Tu maratón va " + v.mar.hechas + " de " + v.mar.total + ": sigue " + peli(v.mar.p.titulo) + " (" + junto(duracionTexto(v.mar.dur)) + ").");
    } else if (v.noche) {
      const x = v.noche, m = marca(x.p.titulo), clima = climaHoy();
      const finde = ahora.getDay() === 5 || ahora.getDay() === 6;
      const sujeto = esc(mayus(clima ? clima + " y " + DIAS[ahora.getDay()] : DIAS[ahora.getDay()]));
      const con = m.conAlguien && m.conQuien && m.conFecha === hoyIso() ? " con " + esc(m.conQuien) : "";
      const ini = inicioDe(ahora), fin = new Date(ini.getTime() + x.dur * 60000);
      const dur = " (" + junto(duracionTexto(x.dur)) + ")";
      if (x.apartada && esDia(ahora)) partes.push(conPunto(sujeto + ": esta noche ves " + peli(x.p.titulo) + con + ", de\u00a0" + horaTexto(ini) + " a\u00a0" + horaTexto(fin)));
      else if (clima || finde) partes.push(sujeto + ": noche perfecta para " + peli(x.p.titulo) + con + dur + ".");
      else if (fin <= dormirDe(ahora)) partes.push(sujeto + ": " + peli(x.p.titulo) + con + dur + " cabe antes de dormir.");
      else partes.push(sujeto + ": tu noche es para " + peli(x.p.titulo) + con + dur + ".");
    }
    const otra = planProximo(v) || estrenoProximo() || resenaDebida(v);
    if (otra) partes.push(otra);
    return partes.join(" ");
  }

  /* ---------- 3) Una sola bandeja de avisos ---------- */
  const CERRADOS = "bandeja_cerrados";
  function cerrados() {
    const hoy = hoyIso();
    const c = leer(CERRADOS, {});
    Object.keys(c).forEach(k => { if (!(c[k] >= hoy)) delete c[k]; });
    return c;
  }
  function cerrar(id, hastaIso) {
    const c = cerrados();
    c[id] = hastaIso;
    guardar(CERRADOS, c);
  }
  const masDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDe(d); };
  const ICONOS = {
    plan: '<path d="M7 3v3M17 3v3M4 9h16"/><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M9.5 14.5l2 2 3.5-4"/>',
    estreno: '<path d="M4 8.5V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.5a2 2 0 0 0 0 4V15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2 2 0 0 0 0-4z"/><path d="M14 5.5v11" stroke-dasharray="1.5 2"/>',
    semana: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    critica: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    espera: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/>',
    funcion: '<rect x="3.5" y="6" width="17" height="14" rx="2.5"/><path d="M3.5 10h17M7 6l2.5 4M12 6l2.5 4M17 6l2.5 4"/>',
    maraton: '<rect x="3.5" y="8" width="13" height="12" rx="2.5"/><path d="M7.5 4.5h10a3 3 0 0 1 3 3v9"/><path d="M8.5 11.5v5l4-2.5z"/>',
    ano: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    serie: '<rect x="3" y="7" width="18" height="12.5" rx="2.5"/><path d="M8.5 3.5L12 7l3.5-3.5"/>',
    trivia: '<path d="M9 17h6M10 20h4"/><path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.6.5 1 1.2 1 2V16h4.4v-.5c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z"/>'
  };
  const icono = t => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONOS[t] || ICONOS.semana) + '</svg>';

  function avisos() {
    const c = cerrados();
    const hoy = hoyIso();
    const out = [];
    // Planes con alguien: hoy, mañana y pasado mañana (mismas reglas que el recordatorio de app-02g)
    if (typeof recordatoriosActivos === "function") {
      recordatoriosActivos().sort((a, b) => a.d - b.d).forEach(({ p, m, d }) => {
        out.push({
          id: "plan:" + p.titulo + "|" + m.conFecha, tipo: "plan", prioridad: 100 - d,
          html: "<b>" + ["Hoy", "Mañana", "Pasado mañana"][d] + "</b> · «" + esc(p.titulo) + "»" + (m.conQuien ? " con " + esc(m.conQuien) : ""),
          accion: "Ver", titulo: p.titulo, plan: { titulo: p.titulo, fecha: m.conFecha }
        });
      });
    }
    // Tarjeta automática del día (estreno de una saga, fin de semana o resumen del lunes, de app-09)
    const auto = $("tarjetaAuto");
    if (auto && auto.style.display === "block" && auto.querySelector("h2")) {
      const titulo = auto.querySelector("h2").textContent.trim();
      const texto = (auto.querySelector("p") || {}).textContent || "";
      const mencion = (texto.match(/«([^»]+)»/) || [])[1];
      const p = mencion && P().find(x => x.titulo === mencion);
      out.push({
        id: "auto:" + titulo, tipo: /estrena/i.test(titulo) ? "estreno" : "semana", prioridad: 60,
        html: "<b>" + esc(titulo) + "</b> · " + esc(texto.trim()), accion: p ? "Ver" : "", titulo: p ? p.titulo : "", auto: true
      });
    }
    // Próximos estrenos en cines que están en tus pendientes
    const cines = typeof proximosCines !== "undefined" && Array.isArray(proximosCines) ? proximosCines : [];
    const pendientes = P().filter(p => estadoDe(p).pendiente && !estadoDe(p).vista);
    // Cada estreno es { titulo, fecha, … } (app-03e lee la pestaña «proximos» de la hoja)
    cines.filter(r => r && r.fecha >= hoy).slice(0, 12).forEach(r => {
      const p = pendientes.find(x => norm(x.titulo) === norm(r.titulo));
      if (!p) return;
      out.push({
        id: "cine:" + p.titulo, tipo: "estreno", prioridad: 50, hasta: r.fecha,
        html: "<b>En cines " + esc(fechaRelativa(r.fecha)) + "</b> · «" + esc(p.titulo) + "» está en tus pendientes",
        accion: "Ver", titulo: p.titulo
      });
    });
    // Pendientes y planes que llevan más de 30 días esperando (el detalle es el de app-03c)
    if (typeof listaEstancadas === "function") {
      const items = listaEstancadas();
      if (items.length) {
        const n = items.filter(x => x.tipo === "pendiente").length, planeadas = items.length - n;
        const texto = [
          n ? "<b>" + plural(n, "pendiente", "pendientes") + "</b> " + (n === 1 ? "lleva" : "llevan") + " más de 30 días esperando" : "",
          planeadas ? "<b>" + plural(planeadas, "plan", "planes") + "</b> con alguien sin fecha cumplida" : ""
        ].filter(Boolean).join(" · ");
        out.push({ id: "espera:" + items.map(x => x.p.titulo + x.tipo).join("|"), tipo: "espera", prioridad: 20, html: texto, accion: "Decidir", decidir: true });
      }
    }
    // Estela crítica (app-30): lo que viste en los últimos días y aún no tiene reseña
    if (window.EstelaCritica) {
      EstelaCritica.pendientes().slice(0, 2).forEach(p => out.push({
        id: "critica:" + p.titulo, tipo: "critica", prioridad: 60,
        html: "<b>¿Qué te pareció «" + esc(p.titulo) + "»?</b> Estela te ayuda a escribir tu reseña",
        accion: "Contar", critica: true, titulo: p.titulo
      }));
    }
    // Modo Función (app-31): «¿Terminaste…?» cuando pasa la hora de término
    if (window.ModoFuncion) ModoFuncion.avisos().forEach(a => out.push(a));
    // Maratón (app-39): «Sigue tu maratón» si cerraste la sala en una pausa
    if (window.Maraton && Maraton.avisos) Maraton.avisos().forEach(a => out.push(a));
    // Memoria (app-33): en diciembre, «Tu año en cine» está listo
    if (window.Memoria && Memoria.avisos) Memoria.avisos().forEach(a => out.push(a));
    // Juegos (app-34): la trivia del día, mientras no la juegues
    if (window.Juegos && Juegos.avisos) Juegos.avisos().forEach(a => out.push(a));
    // Series que sigues (app-09a): temporada nueva o capítulo de esta semana, y lo que llega pronto
    if (window.seriesApi && seriesApi.avisos) { try { seriesApi.avisos().forEach(a => out.push(a)); } catch (e) {} }
    // Lo que ya está en la tarjeta de arriba (el maratón, «¿Qué te pareció…?») no se repite aquí
    const enTarjeta = a => (vista.mar && a.maraton) || (vista.res && a.critica && a.titulo === vista.res.p.titulo);
    return out.filter(a => !c[a.id] && !enTarjeta(a)).sort((a, b) => b.prioridad - a.prioridad);
  }

  // El detalle de «Decidir» es el aviso original de app-03c: se muda dentro de la bandeja
  const panel = document.createElement("div");
  panel.className = "bj-panel";
  panel.id = "bandejaPanel";
  panel.hidden = true;
  let decidirAbierto = false, verTodos = false, ultimaLista = [];

  function pintarBandeja() {
    const lista = avisos();
    ultimaLista = lista;
    if (!lista.length) {
      secBandeja.hidden = true;
      decidirAbierto = false;
      panel.hidden = true;
      return;
    }
    secBandeja.hidden = false;
    const visibles = verTodos ? lista : lista.slice(0, 3);
    const html =
      '<div class="bj-cabeza"><h2 class="bj-titulo" id="bandejaTitulo">Avisos</h2><span class="bj-cuenta" aria-label="' + plural(lista.length, "aviso", "avisos") + '">' + lista.length + '</span></div>' +
      '<ul class="bj-lista" aria-labelledby="bandejaTitulo">' + visibles.map((a, i) =>
        '<li class="bj-item" data-tipo="' + a.tipo + '">' +
          '<span class="bj-icono">' + icono(a.tipo) + '</span>' +
          '<p class="bj-texto">' + a.html + '</p>' +
          (a.accion ? '<button type="button" class="bj-accion" data-bj="accion" data-i="' + i + '"' + (a.decidir ? ' aria-expanded="' + decidirAbierto + '" aria-controls="bandejaPanel"' : "") + '>' + a.accion + '</button>' : "") +
          '<button type="button" class="bj-cerrar" data-bj="cerrar" data-i="' + i + '" aria-label="Quitar este aviso">×</button>' +
        '</li>').join("") + '</ul>' +
      (lista.length > 3 ? '<button type="button" class="bj-mas" data-bj="mas" aria-expanded="' + verTodos + '">' + (verTodos ? "Ver menos" : "Ver " + plural(lista.length - 3, "aviso más", "avisos más")) + '</button>' : "");
    if (htmlBandeja !== html) {
      htmlBandeja = html;
      secBandeja.innerHTML = html;
      secBandeja.appendChild(panel);
    }
    const espera = lista.some(a => a.decidir);
    if (!espera) decidirAbierto = false;
    const original = $("avisoEstancados");
    if (original && original.parentElement !== panel) panel.appendChild(original);
    panel.hidden = !decidirAbierto;
  }

  secBandeja.addEventListener("click", e => {
    const b = e.target.closest("[data-bj]");
    if (!b) return;
    const visibles = verTodos ? ultimaLista : ultimaLista.slice(0, 3);
    const a = visibles[Number(b.dataset.i)];
    if (b.dataset.bj === "mas") { verTodos = !verTodos; pintarBandeja(); secBandeja.querySelector("[data-bj=mas]").focus({ preventScroll: true }); return; }
    if (!a) return;
    if (b.dataset.bj === "accion") {
      if (a.decidir) {
        decidirAbierto = !decidirAbierto;
        if (decidirAbierto && typeof renderAvisoEstancados === "function") renderAvisoEstancados();
        pintarBandeja();
        if (decidirAbierto) { const primero = panel.querySelector("button:not(#avisoCerrar)"); if (primero) primero.focus({ preventScroll: true }); }
        return;
      }
      if (a.critica && window.EstelaCritica) { EstelaCritica.abrir(a.titulo); return; }
      if (a.funcion && window.ModoFuncion) { ModoFuncion.responder(true); return; }
      if (a.maraton && window.Maraton) { Maraton.seguir(); return; }
      if (a.memoria && window.Memoria) { Memoria.accionAviso(a); return; }
      if (a.trivia && window.Juegos) { Juegos.abrirTrivia(); return; }
      if (a.serie && window.seriesApi) { seriesApi.abrir(a.serieTitulo); return; }
      const p = a.titulo && P().find(x => x.titulo === a.titulo);
      if (p) { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); }
      return;
    }
    if (b.dataset.bj === "cerrar") {
      if (a.plan && typeof leerJSON === "function") {
        // Mismo registro que el recordatorio de app-02g: ese plan no vuelve a avisar hoy
        const hoy = hoyIso();
        const previos = leerJSON("recordatorio_cerrados", []).filter(k => k.endsWith("|" + hoy));
        guardarJSON("recordatorio_cerrados", previos.concat(a.plan.titulo + "|" + a.plan.fecha + "|" + hoy));
      } else if (a.funcion && window.ModoFuncion) {
        ModoFuncion.responder(false);
      } else if (a.maraton && window.Maraton) {
        // Quitar el aviso es dejar el maratón ahí
        Maraton.terminar();
      } else if (a.auto) {
        const auto = $("tarjetaAuto");
        if (auto) auto.style.display = "none";
      } else {
        cerrar(a.id, a.hasta || masDias(a.decidir || a.critica ? 7 : 1));
        if (a.decidir) { decidirAbierto = false; const x = $("avisoCerrar"); if (x) x.click(); }
      }
      pintarBandeja();
      const sig = secBandeja.querySelector(".bj-accion, .bj-cerrar");
      if (sig) sig.focus({ preventScroll: true });
    }
  });

  /* ---------- Pintado ---------- */
  // Primero la tarjeta: la frase de Estela habla de lo que propone, y la bandeja no repite lo que muestra
  function pintarTodo(animar) {
    if (!P().length) return;
    try { pintarDecision(animar === true); } catch (e) { console.error("Tu Hoy (decidir):", e); }
    try { pintarHoy(); } catch (e) { console.error("Tu Hoy (saludo):", e); }
    try { pintarBandeja(); } catch (e) { console.error("Tu Hoy (avisos):", e); }
  }

  const pintarOriginal = window.pintar;
  if (typeof pintarOriginal === "function") {
    window.pintar = function () {
      const r = pintarOriginal.apply(this, arguments);
      pintarTodo();
      return r;
    };
  }
  // La tarjeta automática aparece sola (a los 15 s) y se cierra sola: la bandeja la sigue
  const auto = $("tarjetaAuto");
  if (auto) new MutationObserver(() => { try { pintarBandeja(); } catch (e) {} }).observe(auto, { attributes: true, attributeFilter: ["style"], childList: true });
  if (window.Nucleo && Nucleo.on) Nucleo.on("marcas:cambiadas", () => pintarTodo());
  setInterval(() => pintarTodo(), 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pintarTodo(); });
  pintarTodo();

  window.TuHoy = { pintar: () => pintarTodo(), candidatos, actual: () => vista.item || null, modo: () => vista.modo };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("tu-hoy", { version: "2.0", emite: ["tuhoy:propuesta"], escucha: ["marcas:cambiadas"] });
})();
