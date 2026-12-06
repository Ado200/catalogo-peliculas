/* ===== El Oráculo · módulo app-28 =====
   Un solo lugar para decidir qué ver: tres preguntas (tiempo, compañía y ánimo) y tres
   tarjetas con su porcentaje de afinidad, cada una con «Ver película» y «Otra». Desde ahí,
   «Duelo» (dos frente a frente) o «Torneo» (ocho en eliminatorias tipo Mundial: cuartos,
   semifinales y final, o cuatro si no alcanzan). Las series se
   proponen por capítulo. «Maratón» arma la noche completa (app-39): orden de sagas,
   descansos, pausa para cenar, hora de término y calendario. Los accesos que ya existían lo
   abren con su pregunta resuelta: Para esta noche, ¿Cómo te sientes?, Sorpresa / Al azar,
   Noche temática, Duelo y Maratón.
   Todo es local: usa el catálogo, tus marcas y tus estrellas. ===== */
(function () {
  const P = () => (window.Nucleo && Nucleo.datos.peliculas && Nucleo.datos.peliculas()) || [];
  const M = () => (window.Nucleo && Nucleo.datos.marcas && Nucleo.datos.marcas()) || {};
  const marca = t => M()[t] || {};
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const isoDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : isoDe(new Date()));
  // «6:00 p.m.» sin que «p.m.» se vaya sola a la línea de abajo
  const horaTexto = d => d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }).replace(/\s+/g, "\u00a0");
  const img = (url, tam) => String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, "$1" + tam + "/");
  const limitado = () => typeof datosLimitados === "function" && datosLimitados();

  function minutosDe(p) {
    const s = String((p && p.duracion) || "");
    const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*min/i);
    if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    const n = s.match(/^\s*(\d+)\s*$/);
    return n ? Number(n[1]) : 0;
  }
  function durTexto(min) {
    if (!min) return "";
    const h = Math.floor(min / 60), m = min % 60;
    return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
  }
  function inicioRedondo() {
    const d = new Date();
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    return d;
  }
  const terminaA = min => horaTexto(new Date(inicioRedondo().getTime() + min * 60000));
  // Lo que queda antes de dormir (23:30, o 00:30 viernes y sábado)
  function minutosHastaDormir() {
    const ahora = new Date();
    const finde = ahora.getDay() === 5 || ahora.getDay() === 6;
    const d = new Date(ahora);
    if (ahora.getHours() < 5) return 100;
    d.setHours(finde ? 24 : 23, 30, 0, 0);
    return Math.max(60, Math.round((d - ahora) / 60000));
  }

  /* ---------- Preguntas ---------- */
  const TIEMPOS = [
    { id: "rato", min: 60, texto: "Un rato", sub: "Un capítulo o algo corto" },
    { id: "hora", min: 100, texto: "Hora y media", sub: "Una película ligera" },
    { id: "dos", min: 135, texto: "Unas dos horas", sub: "Lo de siempre" },
    { id: "libre", min: 0, texto: "Sin prisa", sub: "Lo que dure" }
  ];
  const COMPANIAS = [
    { id: "solo", texto: "Solo yo", sub: "A tu ritmo", generos: "drama|misterio|documental|historia|ciencia ficci|thriller", evita: "" },
    { id: "pareja", texto: "En pareja", sub: "Para compartir", generos: "romance|comedia|drama|m[uú]sica", evita: "" },
    { id: "amigos", texto: "Con amigos", sub: "Algo para comentar", generos: "comedia|acci|terror|thriller|aventura|ciencia ficci", evita: "" },
    { id: "familia", texto: "En familia", sub: "Para todas las edades", generos: "animaci|familia|aventura|comedia|fantas", evita: "terror|crimen|thriller|guerra" }
  ];
  const animos = () => (typeof ANIMOS !== "undefined" && Array.isArray(ANIMOS) ? ANIMOS : [
    { id: "tranquilo", texto: "😌 Tranquilo", generos: "animaci|documental|romance" },
    { id: "emocionado", texto: "🔥 Emocionado", generos: "acci|aventura|ciencia ficci|thriller" },
    { id: "reir", texto: "😂 Quiero reír", generos: "comedia" },
    { id: "melancolico", texto: "🌧 Melancólico", generos: "drama" },
    { id: "pensar", texto: "🧠 Para pensar", generos: "misterio|documental|historia|ciencia ficci" }
  ]);

  // Personas con las que planeas o ya viste películas (las más frecuentes primero)
  function personas() {
    const cuenta = {};
    Object.values(M()).forEach(m => {
      [m.conQuien, m.vistaCon].forEach(n => {
        const k = String(n || "").trim();
        if (k && !/^familia$/i.test(k)) cuenta[k] = (cuenta[k] || 0) + 1;
      });
    });
    return Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]).slice(0, 3);
  }

  /* ---------- Afinidad ---------- */
  function gustos() {
    const suma = {};
    P().forEach(p => {
      const e = estadoDe(p);
      if (!e.vista || !e.estrellas) return;
      String(p.genero || "").split(",").map(g => g.trim()).filter(Boolean).forEach(g => {
        const s = suma[g] || (suma[g] = { t: 0, n: 0 });
        s.t += Number(e.estrellas); s.n++;
      });
    });
    const out = {};
    Object.keys(suma).forEach(g => { if (suma[g].n >= 2) out[g] = suma[g].t / suma[g].n; });
    return out;
  }

  // Candidatas: sin ver, sin descartar y ya estrenadas. Las series, por su siguiente capítulo.
  function candidatas() {
    const hoy = hoyIso();
    const series = window.seriesApi && seriesApi.lista ? (seriesApi.asegurar && seriesApi.asegurar(), seriesApi.lista()) : [];
    const todas = P();
    return todas.filter(p => {
      const e = estadoDe(p), m = marca(p.titulo);
      if (e.vista || m.descartada) return false;
      const f = String(p.estreno || "").slice(0, 10);
      return !(/^\d{4}-\d{2}-\d{2}$/.test(f) && f > hoy);
    }).map(p => {
      const m = marca(p.titulo);
      const serie = esSerie(p);
      let ep = null, vistos = 0, total = 0;
      if (serie) {
        const s = series.find(x => norm(x.titulo) === norm(p.titulo));
        const pr = s ? seriesApi.progreso(s) : null;
        if (pr) { ep = pr.siguiente || null; vistos = pr.vistos; total = pr.total; }
      }
      const orden = Number(p.saga_orden);
      const previa = p.saga && orden > 1 ? todas.find(x => x.saga === p.saga && Number(x.saga_orden) === orden - 1) : null;
      return {
        p, m, serie, ep, vistos, total,
        dur: minutosDe(p) || (serie ? 45 : 110),
        pendiente: !!estadoDe(p).pendiente,
        dias: typeof diasPendiente === "function" ? (diasPendiente(p) || 0) : 0,
        sagaAntes: previa && !estadoDe(previa).vista ? previa.titulo : ""
      };
    });
  }

  function puntuar(c, r, media) {
    const g = String(c.p.genero || "");
    const razones = [];
    // Tiempo
    let tiempo = 1;
    const limite = r.minutos || 0;
    if (limite) {
      if (c.serie) {
        const caben = Math.max(0, Math.floor(limite / c.dur));
        tiempo = caben ? 1 : 0.2;
        if (caben >= 2) razones.push({ peso: .5, texto: "Caben " + caben + " capítulos en tu tiempo" });
      } else if (c.dur <= limite) {
        tiempo = 1 - (limite - c.dur) / limite * .35;
        razones.push({ peso: .55, texto: "Cabe en tu tiempo: termina a las " + terminaA(c.dur) });
      } else {
        tiempo = Math.max(0, 1 - (c.dur - limite) / 30);
        razones.push({ peso: .6, texto: "Se pasa " + durTexto(c.dur - limite) + " de tu tiempo" });
      }
    } else if (!c.serie) razones.push({ peso: .2, texto: "Termina a las " + terminaA(c.dur) });
    // Compañía
    let compania = .65;
    const comp = COMPANIAS.find(x => x.id === r.compania);
    const conQuien = String(c.m.conQuien || "").trim();
    if (r.persona && conQuien && norm(conQuien) === norm(r.persona)) {
      compania = 1.25;
      razones.push({ peso: 1, texto: "La tenías planeada con " + conQuien });
    } else if (comp) {
      // Para adultos: B15, C y D de México; R, NC-17 y TV-MA de EE. UU. (la de las series, si México no tiene)
      const adultos = /^(b-?15|c|d|r|nc-?17|tv-?ma|18|\+?18|16)\b/i.test(String(c.p.clasificacion || "").trim());
      if ((comp.evita && new RegExp(comp.evita, "i").test(g)) || (comp.id === "familia" && adultos)) compania = 0;
      else if (new RegExp(comp.generos, "i").test(g)) { compania = 1; razones.push({ peso: .35, texto: comp.id === "solo" ? "Para verla a tu ritmo" : "Ideal " + comp.texto.toLowerCase() }); }
      if (comp.id === "solo" && c.m.conAlguien && conQuien) { compania = .15; }
    }
    if (r.persona && !comp) compania = c.m.conAlguien ? .7 : .6;
    // Ánimo: por el tono de cada título (app-38: sinopsis, géneros, temas y etiquetas), no solo por su género
    let animo = .7, encaje = 1;
    const a = animos().find(x => x.id === r.animo);
    if (a) {
      encaje = window.Tono ? Tono.encaje(c.p, a.id) : (new RegExp(a.generos, "i").test(g) ? 1 : 0);
      animo = .1 + encaje * .9;
      if (encaje >= .5) {
        const tono = window.Tono ? Tono.describir(c.p, a.id) : "";
        razones.push({ peso: .3 + encaje * .3, texto: tono ? tono.charAt(0).toUpperCase() + tono.slice(1) + ": va con tu ánimo" : "Va con tu ánimo: " + a.texto.replace(/^\S+\s/, "").toLowerCase() });
      }
    }
    if (r.tema) animo = new RegExp(r.tema.genero, "i").test(g) ? 1 : .1;
    // Tus gustos
    let gusto = .5;
    const cer = window.Cerebro && Cerebro.listo() ? Cerebro.afinidad(c.p) : null;
    if (cer) {
      gusto = cer.pct / 100;
      if (cer.pct >= 70 && cer.razones[0]) razones.push({ peso: .35 + (cer.pct - 70) / 100, texto: cer.razones[0].charAt(0).toUpperCase() + cer.razones[0].slice(1) });
    } else g.split(",").map(x => x.trim()).forEach(x => {
      if (media[x] && media[x] >= 3.5) {
        const v = .5 + (media[x] - 3.5) / 3;
        if (v > gusto) { gusto = v; razones.push({ peso: .4 + (media[x] - 4) / 4, texto: x + ": tu promedio " + media[x].toFixed(1) + " ★" }); }
      }
    });
    // Pendiente y espera
    let espera = c.pendiente ? .6 + Math.min(c.dias, 120) / 300 : .3;
    if (c.pendiente && c.dias > 30) razones.push({ peso: .3, texto: "Lleva " + c.dias + " días en tus pendientes" });
    if (c.ep && c.vistos) { espera = 1; razones.push({ peso: .9, texto: "Vas en el " + c.vistos + " de " + c.total }); }
    let total = tiempo * .25 + Math.min(1, compania) * .2 + animo * .3 + gusto * .15 + espera * .1;
    if (compania > 1) total += .08;
    // Si elegiste un ánimo, lo que no va con él baja de verdad (no sale «Shōgun» para reír)
    if (a) total *= .45 + .55 * encaje;
    if (c.sagaAntes) total -= .25;
    if (r.sorpresa) total += Math.random() * .25;
    const pct = Math.max(50, Math.min(99, Math.round(52 + 47 * total)));
    razones.sort((x, y) => y.peso - x.peso);
    if (c.sagaAntes) razones.unshift({ peso: 2, texto: "Antes va «" + c.sagaAntes + "»" });
    return { c, pct, total, razones: razones.slice(0, 2).map(x => x.texto) };
  }

  function ranking(r) {
    const media = gustos();
    let lista = candidatas();
    if (r.tema) {
      const re = new RegExp(r.tema.genero, "i");
      const del = lista.filter(c => re.test(String(c.p.genero || "")));
      if (del.length) lista = del;
    }
    // Sin pendientes ni nada especial, prioriza lo que guardaste para ver
    return lista.map(c => puntuar(c, r, media)).sort((a, b) => b.total - a.total || a.c.p.titulo.localeCompare(b.c.p.titulo, "es"));
  }

  /* ---------- Hoja ---------- */
  let hoja = null, estado = null, focoPrevio = null, focoSelector = "";

  function crearHoja() {
    hoja = document.createElement("div");
    hoja.id = "oraculo";
    hoja.className = "or";
    hoja.hidden = true;
    hoja.innerHTML =
      '<div class="or-fondo" data-or="cerrar"></div>' +
      '<div class="or-hoja" role="dialog" aria-modal="true" aria-labelledby="orTitulo">' +
        '<div class="or-cabeza">' +
          '<button type="button" class="or-atras" data-or="atras" aria-label="Atrás" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
          '<p class="or-marca"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>El Oráculo</p>' +
          '<ol class="or-pasos" aria-hidden="true"><li></li><li></li><li></li></ol>' +
          '<button type="button" class="or-cerrar" data-or="cerrar" aria-label="Cerrar el Oráculo">×</button>' +
        '</div>' +
        '<div class="or-cuerpo" id="orCuerpo"></div>' +
      '</div>';
    document.body.appendChild(hoja);
    hoja.addEventListener("click", alClic);
    hoja.addEventListener("keydown", alTeclado);
    hoja.addEventListener("change", alCambiar);
  }

  function abrir(opciones) {
    opciones = opciones || {};
    if (!P().length) { if (typeof avisar === "function") avisar("Aún no carga tu catálogo."); return; }
    if (!hoja) crearHoja();
    const ultimo = (() => { try { return JSON.parse(localStorage.getItem("oraculo_ultimo")) || {}; } catch (e) { return {}; } })();
    estado = { paso: 1, r: { minutos: null, tiempo: "", compania: "", persona: "", animo: "" }, ultimo, modo: opciones.modo || "", mostradas: [], lista: [], torneo: null };
    const modo = estado.modo;
    if (modo === "noche") { estado.r.minutos = minutosHastaDormir(); estado.r.tiempo = "noche"; estado.paso = 2; }
    if (modo === "animo") { estado.paso = 3; }
    if (modo === "sorpresa") { estado.r.sorpresa = true; estado.paso = 4; }
    if (modo === "tema" && typeof TEMAS_NOCHE !== "undefined") { estado.r.tema = TEMAS_NOCHE[new Date().getDay()]; estado.paso = 4; }
    focoPrevio = document.activeElement;
    // Si el botón que lo abrió se vuelve a pintar mientras tanto, se busca por su selector
    focoSelector = focoPrevio && focoPrevio.dataset && focoPrevio.dataset.dc ? '[data-dc="' + focoPrevio.dataset.dc + '"]'
      : focoPrevio && focoPrevio.id ? "#" + CSS.escape(focoPrevio.id) : "";
    hoja.hidden = false;
    document.body.classList.add("oraculo-abierto");
    requestAnimationFrame(() => hoja.classList.add("abierto"));
    if (modo === "duelo") { calcular(); empezarDuelo(estado.lista.filter(x => x.c.pendiente && !x.c.m.conAlguien).slice(0, 2)); return; }
    if (modo === "maraton") { abrirMaraton({ titulos: opciones.titulos || null, volver: false }); return; }
    pintarPaso();
  }

  function cerrar() {
    if (!hoja || hoja.hidden) return;
    hoja.classList.remove("abierto");
    document.body.classList.remove("oraculo-abierto");
    setTimeout(() => { hoja.hidden = true; }, 220);
    const volver = focoPrevio && document.contains(focoPrevio) ? focoPrevio : (focoSelector ? document.querySelector(focoSelector) : null);
    if (volver && volver.focus && !document.getElementById("modal").classList.contains("abierto")) volver.focus({ preventScroll: true });
  }

  const cuerpo = () => hoja.querySelector("#orCuerpo");
  function titular(texto, sub) {
    return '<h2 class="or-titulo" id="orTitulo" tabindex="-1">' + esc(texto) + '</h2>' + (sub ? '<p class="or-sub">' + sub + '</p>' : "");
  }
  function opcion(tipo, valor, texto, sub, activa) {
    return '<button type="button" class="or-opcion" data-or="' + tipo + '" data-valor="' + esc(valor) + '" aria-pressed="' + (activa ? "true" : "false") + '">' +
      '<span class="or-opcion-texto">' + esc(texto) + '</span>' + (sub ? '<span class="or-opcion-sub">' + esc(sub) + '</span>' : "") + '</button>';
  }

  function pintarPaso() {
    const e = estado;
    hoja.querySelectorAll(".or-pasos li").forEach((li, i) => {
      li.classList.toggle("hecho", i < Math.min(e.paso, 4) - 1 || e.paso === 4);
      li.classList.toggle("actual", i === e.paso - 1);
    });
    hoja.querySelector(".or-pasos").hidden = e.paso > 3;
    hoja.querySelector("[data-or=atras]").hidden = !(e.paso > 1 && e.paso <= 4 && !e.r.sorpresa && !e.r.tema) && !e.torneo && !e.duelo;
    let html = "";
    if (e.paso === 1) {
      html = titular("¿Cuánto tiempo tienes?", "Empiezas a las " + esc(horaTexto(inicioRedondo()).replace(/\.?$/, ".")) ) +
        '<div class="or-opciones">' + TIEMPOS.map(t => opcion("tiempo", t.id, t.texto, t.min ? t.sub + " · hasta las " + terminaA(t.min) : t.sub, e.r.tiempo === t.id || (!e.r.tiempo && e.ultimo.tiempo === t.id))).join("") + '</div>';
    } else if (e.paso === 2) {
      const gente = personas();
      html = titular("¿Con quién la ves?", e.r.tiempo === "noche" ? "Tienes hasta las " + esc(terminaA(e.r.minutos)) + "." : "") +
        '<div class="or-opciones">' + COMPANIAS.map(c => opcion("compania", c.id, c.texto, c.sub, e.r.compania === c.id && !e.r.persona)).join("") + '</div>' +
        (gente.length ? '<p class="or-sub or-sub-chico">O con alguien en especial</p><div class="or-chips">' + gente.map(n => '<button type="button" class="or-chip" data-or="persona" data-valor="' + esc(n) + '" aria-pressed="' + (e.r.persona === n) + '">Con ' + esc(n) + '</button>').join("") + '</div>' : "");
    } else if (e.paso === 3) {
      html = titular("¿Qué se te antoja?") +
        '<div class="or-opciones or-opciones-animo">' + animos().map(a => opcion("animo", a.id, a.texto, "", e.r.animo === a.id)).join("") +
        opcion("animo", "", "Me da igual", "Sorpréndeme con lo mejor", false) + '</div>';
    } else {
      pintarResultados();
      return;
    }
    cuerpo().innerHTML = html;
    enfocar();
  }

  function enfocar() {
    const t = hoja.querySelector("#orTitulo");
    if (t) t.focus({ preventScroll: true });
    cuerpo().scrollTop = 0;
  }

  function calcular() {
    estado.lista = ranking(estado.r);
    estado.mostradas = estado.lista.slice(0, 3);
  }

  function tarjeta(x, i) {
    const p = x.c.p;
    const poster = !limitado() && p.portada ? img(p.portada, "w185") : "";
    const linea = x.c.ep
      ? "T" + x.c.ep.temporada + " · E" + x.c.ep.episodio + (x.c.ep.titulo ? " «" + x.c.ep.titulo + "»" : "") + " · " + durTexto(x.c.dur)
      : [p["año"], durTexto(x.c.dur), String(p.genero || "").split(",")[0]].filter(Boolean).join(" · ");
    return '<li class="or-tarjeta" style="--i:' + i + '">' +
      (poster ? '<img class="or-poster" src="' + esc(poster) + '" alt="" loading="lazy" width="80" height="120">' : '<span class="or-poster or-sin-poster" aria-hidden="true">' + esc(p.titulo.charAt(0)) + '</span>') +
      '<div class="or-info">' +
        '<p class="or-afinidad" style="--pct:' + x.pct + '"><span>' + x.pct + ' %</span> para ti</p>' +
        '<p class="or-nombre">' + esc(p.titulo) + '</p>' +
        '<p class="or-linea">' + esc(linea) + '</p>' +
        (x.razones.length ? '<ul class="or-razones">' + x.razones.map(t => '<li>' + esc(t) + '</li>').join("") + '</ul>' : "") +
        '<div class="or-tarjeta-acciones">' +
          '<button type="button" class="or-empezar" data-or="empezar" data-i="' + i + '">' + botonVer(x) + '</button>' +
          '<button type="button" class="or-otra" data-or="otra" data-i="' + i + '" aria-label="Otra en lugar de «' + esc(p.titulo) + '»">Otra</button>' +
        '</div>' +
      '</div>' +
    '</li>';
  }

  function pintarResultados() {
    const e = estado;
    if (!e.mostradas.length) calcular();
    const titulo = e.r.tema ? "Noche de " + e.r.tema.tema.toLowerCase() : e.r.sorpresa ? "Sorpresa" : "Tus tres para hoy";
    const sub = e.r.tema ? "Hoy es " + e.r.tema.dia + ": tres de " + e.r.tema.tema.toLowerCase() + " para ti." : e.r.sorpresa ? "Tres al azar entre lo que más te va." : resumenRespuestas();
    if (!e.mostradas.length) {
      cuerpo().innerHTML = titular("No encontré nada para hoy", "Agrega pendientes a tu catálogo o quita alguna respuesta.") +
        '<div class="or-pie"><button type="button" class="or-secundario" data-or="reiniciar">Volver a empezar</button></div>';
      enfocar();
      return;
    }
    const a = animos().find(x => x.id === e.r.animo);
    cuerpo().innerHTML = titular(titulo, esc(sub)) +
      '<ul class="or-tarjetas">' + e.mostradas.map(tarjeta).join("") + '</ul>' +
      '<div class="or-pie">' +
        (e.mostradas.length >= 2 ? '<button type="button" class="or-secundario" data-or="duelo">Duelo</button>' : "") +
        (e.lista.length >= 4 ? '<button type="button" class="or-secundario" data-or="torneo">Torneo de ' + (e.lista.length >= 8 ? 8 : 4) + '</button>' : "") +
        (window.Maraton ? '<button type="button" class="or-secundario" data-or="maraton">Maratón</button>' : "") +
        (window.Juntos && e.lista.length >= 2 ? '<button type="button" class="or-secundario" data-or="juntos">Elegir con alguien</button>' : "") +
        '<button type="button" class="or-secundario" data-or="reiniciar">Volver a preguntar</button>' +
      '</div>' +
      (a ? '<p class="or-nota"><button type="button" class="or-enlace" data-or="ordenarAnimo" data-valor="' + esc(a.id) + '">Ordenar también el catálogo con este ánimo</button></p>' : "");
    enfocar();
  }

  function resumenRespuestas() {
    const r = estado.r;
    const t = TIEMPOS.find(x => x.id === r.tiempo);
    const c = COMPANIAS.find(x => x.id === r.compania);
    const a = animos().find(x => x.id === r.animo);
    return [r.tiempo === "noche" ? "Hasta las " + terminaA(r.minutos) : t ? t.texto : "", r.persona ? "con " + r.persona : c ? c.texto.toLowerCase() : "", a ? a.texto.replace(/^\S+\s/, "").toLowerCase() : ""].filter(Boolean).join(" · ");
  }

  // «Ver película» (o «Seguir» / «Empezar»): el mismo nombre que en la ficha y en Tu Hoy
  const botonVer = x => {
    const seguir = !!(x.c.ep && x.c.vistos);
    return window.ModoFuncion && ModoFuncion.etiqueta ? ModoFuncion.etiqueta(x.c.p, seguir) : seguir ? "Seguir" : "Empezar";
  };

  /* ---------- Duelo y torneo ---------- */
  function empezarDuelo(dos) {
    if (!dos || dos.length < 2) {
      estado.paso = 4;
      pintarResultados();
      return;
    }
    estado.duelo = { a: dos[0], b: dos[1] };
    pintarDuelo("Duelo", "¿Cuál te llama más ahora?");
  }

  // Torneo tipo Mundial: ocho en eliminatorias (cuatro si no alcanzan). Entran primero las tres
  // que ves, luego tus pendientes; la 1 y la 2 del ranking solo pueden cruzarse en la final.
  function empezarTorneo() {
    const e = estado;
    const resto = e.lista.filter(x => !e.mostradas.includes(x));
    const pool = e.mostradas.concat(resto.filter(x => x.c.pendiente), resto.filter(x => !x.c.pendiente));
    if (pool.length < 4) return;
    const tam = pool.length >= 8 ? 8 : 4;
    const orden = tam === 8 ? [0, 7, 3, 4, 1, 6, 2, 5] : [0, 3, 1, 2];
    e.ganadora = null;
    e.torneo = { tam, inicio: orden.map(i => pool[i]), elecciones: [] };
    siguientePartido();
  }

  // El cuadro se recalcula desde las elecciones; así «Atrás» deshace el último partido
  function cuadro(t) {
    const rondas = [t.inicio.slice()];
    let r = 0, k = 0;
    t.elecciones.forEach(l => {
      const ent = rondas[r];
      (rondas[r + 1] = rondas[r + 1] || []).push(l === "a" ? ent[k * 2] : ent[k * 2 + 1]);
      k++;
      if (k * 2 >= ent.length) { r++; k = 0; }
    });
    return { rondas, r, k };
  }

  const RONDAS = { 4: "Cuartos de final", 2: "Semifinales", 1: "La final" };

  function siguientePartido() {
    const t = estado.torneo, c = cuadro(t);
    const ent = c.rondas[c.r];
    if (ent.length === 1) { coronar(ent[0]); return; }
    const partidos = ent.length / 2;
    estado.duelo = { a: ent[c.k * 2], b: ent[c.k * 2 + 1] };
    pintarDuelo(RONDAS[partidos],
      partidos > 1 ? "Partido " + (c.k + 1) + " de " + partidos + ". Elige la que prefieras ver hoy." : "La que elijas es la de hoy.",
      htmlCuadro(t, c));
  }

  // Una fila por ronda con las portadas chiquitas: las que pierden se apagan
  function htmlCuadro(t, c) {
    let filas = "";
    for (let r = 0, n = t.tam; n > 1; r++, n /= 2) {
      const ent = c.rondas[r] || [], sig = c.rondas[r + 1] || [];
      let pares = "";
      for (let m = 0; m < n / 2; m++) {
        const gana = sig[m];
        pares += '<span class="or-cuadro-par' + (r === c.r && m === c.k ? " actual" : "") + '">' +
          [ent[m * 2], ent[m * 2 + 1]].map(x => casilla(x, !!gana && !!x && x !== gana)).join("") + '</span>';
      }
      filas += '<div class="or-cuadro-fila">' + pares + '</div>';
    }
    return '<div class="or-cuadro" role="img" aria-label="Cuadro del torneo: partido ' + (t.elecciones.length + 1) + ' de ' + (t.tam - 1) + '">' + filas + '</div>';
  }
  function casilla(x, fuera) {
    if (!x) return '<span class="or-cuadro-casilla vacia"></span>';
    const p = x.c.p;
    const src = !limitado() && p.portada ? img(p.portada, "w92") : "";
    return '<span class="or-cuadro-casilla' + (fuera ? " fuera" : "") + '" title="' + esc(p.titulo) + '">' +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" width="26" height="39">' : esc(p.titulo.charAt(0))) + '</span>';
  }

  function lado(x, l) {
    const p = x.c.p;
    const poster = !limitado() && p.portada ? img(p.portada, "w342") : "";
    return '<button type="button" class="or-lado" data-or="elige" data-lado="' + l + '">' +
      (poster ? '<img src="' + esc(poster) + '" alt="" width="160" height="240">' : '<span class="or-sin-poster" aria-hidden="true">' + esc(p.titulo.charAt(0)) + '</span>') +
      '<span class="or-lado-nombre">' + esc(p.titulo) + '</span>' +
      '<span class="or-lado-dato">' + esc(x.c.ep ? "T" + x.c.ep.temporada + " · E" + x.c.ep.episodio : durTexto(x.c.dur)) + ' · ' + x.pct + ' %</span>' +
    '</button>';
  }

  function pintarDuelo(titulo, sub, extra) {
    const d = estado.duelo;
    hoja.querySelector(".or-pasos").hidden = true;
    hoja.querySelector("[data-or=atras]").hidden = false;
    cuerpo().innerHTML = titular(titulo, esc(sub)) +
      '<div class="or-duelo">' + lado(d.a, "a") + '<span class="or-vs" aria-hidden="true">vs</span>' + lado(d.b, "b") + '</div>' + (extra || "");
    enfocar();
  }

  function elegir(ladoElegido) {
    const d = estado.duelo;
    if (!d || d.elegido) return;
    d.elegido = ladoElegido;
    const ganador = ladoElegido === "a" ? d.a : d.b;
    hoja.querySelectorAll(".or-lado").forEach(b => b.classList.add(b.dataset.lado === ladoElegido ? "gana" : "pierde"));
    setTimeout(() => {
      // Si mientras tanto tocaste «Atrás» o cerraste, este partido ya no cuenta
      if (estado.duelo !== d || hoja.hidden) return;
      const t = estado.torneo;
      if (t) { t.elecciones.push(ladoElegido); siguientePartido(); return; }
      coronar(ganador);
    }, 420);
  }

  // A quiénes les ganó en el camino (en el duelo, a una; en el torneo, una por ronda)
  function vencidas(x) {
    const t = estado.torneo, d = estado.duelo;
    if (t) return cuadro(t).rondas.slice(0, -1).map(ent => ent[ent.indexOf(x) ^ 1]).filter(Boolean);
    return d ? [d.a === x ? d.b : d.a] : [];
  }
  function enumerar(nombres) {
    const n = nombres.map(t => "«" + t + "»");
    try { return new Intl.ListFormat("es", { style: "long", type: "conjunction" }).format(n); } catch (e) { return n.join(", "); }
  }

  function coronar(x) {
    const p = x.c.p;
    const rivales = vencidas(x).map(y => y.c.p.titulo);
    estado.duelo = null;
    estado.ganadora = x;
    if (x.c.pendiente && typeof cambiarEstado === "function") cambiarEstado(p.titulo, { pendienteElegidaDesde: hoyIso() });
    const fondo = !limitado() && (p.fondo || p.portada) ? img(p.fondo || p.portada, p.fondo ? "w780" : "w342") : "";
    cuerpo().innerHTML =
      '<div class="or-ganadora' + (p.fondo ? " con-fondo" : "") + '">' +
        (fondo ? '<img class="or-ganadora-fondo" src="' + esc(fondo) + '" alt="">' : "") +
        '<div class="or-ganadora-texto">' +
          '<p class="or-marca-ganadora">' + (estado.torneo ? "Ganó el torneo" : "Ganó el duelo") + '</p>' +
          '<h2 class="or-titulo" id="orTitulo" tabindex="-1">' + esc(p.titulo) + '</h2>' +
          '<p class="or-sub">' + esc([x.c.ep ? "T" + x.c.ep.temporada + " · E" + x.c.ep.episodio : "", durTexto(x.c.dur), x.c.serie ? "" : "termina a las " + terminaA(x.c.dur)].filter(Boolean).join(" · ")) + '</p>' +
          (rivales.length ? '<p class="or-camino">Le ganó a ' + esc(enumerar(rivales)) + '.</p>' : "") +
          '<button type="button" class="or-empezar or-grande" data-or="empezarGanadora">' + botonVer(x) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="or-pie"><button type="button" class="or-secundario" data-or="volverResultados">Ver las tres</button><button type="button" class="or-secundario" data-or="reiniciar">Volver a preguntar</button></div>';
    estado.torneo = null;
    enfocar();
  }

  /* ---------- Maratón (las cuentas y la cola están en app-39) ---------- */
  // Películas en el orden del Oráculo con tus respuestas (sin el límite de tiempo: el maratón es largo)
  function preferidasMaraton() {
    const r = Object.assign({}, estado.r, { minutos: 0, tiempo: "libre" });
    // Las que planeaste ver con alguien entran solo si es con esa persona o en grupo (no si es solo o no dijiste)
    const libre = x => !x.c.m.conAlguien || (r.compania && r.compania !== "solo") ||
      (r.persona && String(x.c.m.conQuien || "").toLowerCase() === String(r.persona).toLowerCase());
    return ranking(r).filter(x => !x.c.serie && libre(x)).map(x => x.c.p);
  }

  function abrirMaraton(op) {
    estado.duelo = null; estado.torneo = null; estado.ganadora = null;
    estado.maraton = { cantidad: 3, saga: "", titulos: op.titulos || null, inicio: null, volver: !!op.volver, plan: null };
    pintarMaraton();
  }

  const PAUSAS = { descanso: "Descanso", cena: "Pausa para cenar", comida: "Pausa para comer" };
  const valorHora = d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  const junto = s => String(s).replace(/ /g, "\u00a0");
  // La hora del plan en dos líneas: «6:00» grande y «p.m.» chico debajo
  const horaPlan = d => {
    const m = horaTexto(d).match(/^(\d{1,2}:\d{2})\s*(.*)$/);
    return m ? '<span class="or-plan-hh">' + m[1] + '</span> <span class="or-plan-ap">' + esc(m[2]) + '</span>' : esc(horaTexto(d));
  };

  function pintarMaraton() {
    const m = estado.maraton;
    hoja.querySelector(".or-pasos").hidden = true;
    hoja.querySelector("[data-or=atras]").hidden = !m.volver;
    if (!m.plan) m.plan = Maraton.planear({ inicio: m.inicio, cantidad: m.cantidad, saga: m.saga, titulos: m.titulos, preferidas: preferidasMaraton() });
    const plan = m.plan, n = plan.items.length;
    if (n < 2) {
      cuerpo().innerHTML = titular("Maratón", "Para un maratón necesito al menos dos películas sin ver, ya estrenadas y con su duración en la hoja.") +
        '<div class="or-pie"><button type="button" class="or-secundario" data-or="reiniciar">Volver a preguntar</button></div>';
      enfocar();
      return;
    }
    const sagas = m.titulos ? [] : Maraton.sagas();
    const chip = (accion, valor, texto, activo) => '<button type="button" class="or-chip" data-or="' + accion + '" data-valor="' + esc(valor) + '" aria-pressed="' + activo + '">' + esc(texto) + '</button>';
    const futuro = plan.inicio - Date.now() > 15 * 60000;
    let html = titular(m.saga ? "Maratón de «" + m.saga + "»" : "Maratón",
      esc("De las " + horaTexto(plan.inicio) + " a las " + horaTexto(plan.fin) + " · " + n + " películas · " + junto(durTexto(plan.minutos)))) +
      '<div class="or-maraton-ajustes">' +
        '<label class="or-hora">Empiezas a las <input type="time" data-or-hora value="' + valorHora(plan.inicio) + '"></label>' +
        (!m.saga && !m.titulos ? '<div class="or-chips" role="group" aria-label="Cuántas películas">' + [2, 3, 4, 5].map(k => chip("maratonCantidad", k, k + " películas", m.cantidad === k)).join("") + '</div>' : "") +
        (sagas.length ? '<div class="or-chips" role="group" aria-label="De una saga">' + chip("maratonSaga", "", "Mezcla", !m.saga) +
          sagas.map(sg => chip("maratonSaga", sg.saga, "Saga: " + sg.saga + " (" + sg.titulos.length + ")", m.saga === sg.saga)).join("") + '</div>' : "") +
      '</div>' +
      '<ol class="or-plan">' + plan.items.map((x, i) => {
        const p = x.p, poster = !limitado() && p.portada ? img(p.portada, "w92") : "";
        return '<li class="or-plan-peli">' +
            '<span class="or-plan-hora">' + horaPlan(x.inicio) + '</span>' +
            (poster ? '<img class="or-plan-poster" src="' + esc(poster) + '" alt="" loading="lazy" width="40" height="60">' : '<span class="or-plan-poster or-sin-poster" aria-hidden="true">' + esc(p.titulo.charAt(0)) + '</span>') +
            '<span class="or-plan-texto"><span class="or-plan-nombre">' + esc(p.titulo) + '</span>' +
              '<span class="or-plan-dato">' + esc(junto(durTexto(x.min)) + " · hasta las " + horaTexto(x.fin)) + '</span></span>' +
            (!m.saga && !Maraton.necesaria(plan, i) ? '<button type="button" class="or-otra" data-or="maratonOtra" data-i="' + i + '" aria-label="Otra en lugar de «' + esc(p.titulo) + '»">Otra</button>' : "") +
          '</li>' +
          (x.pausa ? '<li class="or-plan-pausa' + (x.pausa.tipo !== "descanso" ? " or-plan-comida" : "") + '">' + esc(PAUSAS[x.pausa.tipo] + " · " + x.pausa.min + "\u00a0min") + '</li>' : "");
      }).join("") + '</ol>' +
      '<div class="or-pie or-pie-maraton">' +
        '<button type="button" class="or-empezar or-grande" data-or="maratonEmpezar">' + (futuro ? "Empezar ahora" : "Empezar el maratón") + '</button>' +
        '<button type="button" class="or-secundario" data-or="maratonCalendario">Agregar al calendario</button>' +
        (!m.saga && !m.titulos ? '<button type="button" class="or-secundario" data-or="maratonOtraVez">Otra combinación</button>' : "") +
      '</div>';
    cuerpo().innerHTML = html;
    enfocar();
  }

  function accionMaraton(accion, b) {
    const m = estado.maraton;
    if (!m) return;
    const v = b.dataset.valor;
    if (accion === "maratonCantidad") { m.cantidad = Number(v) || 3; m.plan = null; pintarMaraton(); return; }
    if (accion === "maratonSaga") { m.saga = v || ""; m.plan = null; pintarMaraton(); return; }
    if (accion === "maratonOtra") {
      const nuevo = Maraton.cambiar(m.plan, Number(b.dataset.i), preferidasMaraton());
      if (!nuevo) { if (typeof avisar === "function") avisar("Ya no hay otra película que encaje."); return; }
      m.plan = nuevo;
      pintarMaraton();
      return;
    }
    if (accion === "maratonOtraVez") {
      const actuales = m.plan.items.map(x => x.titulo);
      const nuevo = Maraton.planear({ inicio: m.plan.inicio, cantidad: m.cantidad, preferidas: preferidasMaraton(), excluir: actuales });
      if (nuevo.items.length < 2) { if (typeof avisar === "function") avisar("No hay otra combinación con tus pendientes."); return; }
      m.plan = nuevo;
      pintarMaraton();
      return;
    }
    if (accion === "maratonCalendario") {
      if (Maraton.exportar(m.plan) && typeof avisar === "function") avisar("Abre el archivo para agregar las " + m.plan.items.length + " películas a tu calendario, cada una con su hora.");
      return;
    }
    if (accion === "maratonEmpezar") {
      const plan = m.plan;
      cerrar();
      setTimeout(() => Maraton.empezar(plan), 230);
    }
  }

  // La hora de inicio: si ya pasó hace más de una hora, es la de mañana
  function alCambiar(ev) {
    const input = ev.target.closest("[data-or-hora]");
    if (!input || !estado.maraton || !/^\d{2}:\d{2}$/.test(input.value)) return;
    const [h, mi] = input.value.split(":").map(Number);
    const d = new Date();
    d.setHours(h, mi, 0, 0);
    if (Date.now() - d.getTime() > 3600e3) d.setDate(d.getDate() + 1);
    estado.maraton.inicio = d;
    // Las mismas películas (con lo que hayas cambiado), recalculando horas y pausas
    estado.maraton.plan = estado.maraton.plan ? Maraton.reprogramar(estado.maraton.plan, d) : null;
    pintarMaraton();
    const nuevo = hoja.querySelector("[data-or-hora]");
    if (nuevo) nuevo.focus({ preventScroll: true });
  }

  /* ---------- Acciones ---------- */
  function empezar(x) {
    if (!x) return;
    try {
      const u = { tiempo: estado.r.tiempo, compania: estado.r.compania };
      localStorage.setItem("oraculo_ultimo", JSON.stringify(u));
    } catch (e) {}
    cerrar();
    setTimeout(() => {
      // Modo Función (app-31): la pantalla de sala con la hora de término
      if (window.ModoFuncion) { ModoFuncion.empezar(x.c.p, { ep: x.c.serie ? x.c.ep : null }); return; }
      if (x.c.serie && x.c.ep && window.seriesApi) { seriesApi.abrir(x.c.p.titulo); return; }
      if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false;
      abrirDetalle(x.c.p);
    }, 230);
  }

  function alClic(ev) {
    const b = ev.target.closest("[data-or]");
    if (!b) return;
    const e = estado, accion = b.dataset.or, v = b.dataset.valor;
    if (accion === "cerrar") { cerrar(); return; }
    if (accion === "atras") {
      if (e.maraton) { e.maraton = null; e.paso = 4; pintarResultados(); return; }
      // En el torneo, «Atrás» deshace el último partido
      if (e.torneo && e.torneo.elecciones.length) { e.torneo.elecciones.pop(); siguientePartido(); return; }
      if (e.duelo || e.torneo || e.ganadora) { e.duelo = null; e.torneo = null; e.ganadora = null; e.paso = 4; pintarResultados(); return; }
      e.paso = Math.max(1, e.paso - 1); e.mostradas = []; pintarPaso(); return;
    }
    if (accion === "tiempo") { const t = TIEMPOS.find(x => x.id === v); e.r.tiempo = v; e.r.minutos = t ? t.min : 0; e.paso = 2; pintarPaso(); return; }
    if (accion === "compania") { e.r.compania = v; e.r.persona = ""; e.paso = 3; pintarPaso(); return; }
    if (accion === "persona") { e.r.persona = v; e.r.compania = ""; e.paso = 3; pintarPaso(); return; }
    if (accion === "animo") { e.r.animo = v; e.paso = 4; e.mostradas = []; pintarPaso(); return; }
    if (accion === "reiniciar") { e.paso = 1; e.r = { minutos: null, tiempo: "", compania: "", persona: "", animo: "" }; e.mostradas = []; e.ganadora = null; e.maraton = null; pintarPaso(); return; }
    if (accion === "empezar") { empezar(e.mostradas[Number(b.dataset.i)]); return; }
    if (accion === "empezarGanadora") { empezar(e.ganadora); return; }
    if (accion === "volverResultados") { e.ganadora = null; pintarResultados(); return; }
    if (accion === "otra") {
      const i = Number(b.dataset.i);
      const siguiente = e.lista.find(x => !e.mostradas.includes(x) && !(e.descartadas || []).includes(x));
      e.descartadas = (e.descartadas || []).concat(e.mostradas[i]);
      if (!siguiente) { if (typeof avisar === "function") avisar("Ya no hay más opciones con estas respuestas."); return; }
      e.mostradas[i] = siguiente;
      const li = b.closest(".or-tarjeta");
      const nuevo = document.createElement("div");
      nuevo.innerHTML = tarjeta(siguiente, i);
      const tarjetaNueva = nuevo.firstChild;
      tarjetaNueva.classList.add("or-cambia");
      li.replaceWith(tarjetaNueva);
      const otra = tarjetaNueva.querySelector("[data-or=otra]");
      if (otra) otra.focus({ preventScroll: true });
      return;
    }
    if (accion === "duelo") { empezarDuelo(e.mostradas.slice(0, 2)); return; }
    if (accion === "torneo") { empezarTorneo(); return; }
    if (accion === "maraton") { abrirMaraton({ volver: true }); return; }
    if (accion === "juntos" && window.Juntos) { const pelis = e.lista.slice(0, 12).map(x => x.c.p); cerrar(); Juntos.nuevoMatch(pelis); return; }
    if (accion.startsWith("maraton")) { accionMaraton(accion, b); return; }
    if (accion === "elige") { elegir(b.dataset.lado); return; }
    if (accion === "ordenarAnimo") {
      try { localStorage.setItem("animo", v); } catch (er) {}
      if (typeof window.pintar === "function") window.pintar();
      if (typeof avisar === "function") { const a = animos().find(x => x.id === v); avisar(a ? "Catálogo en modo " + a.texto + "." : "Listo."); }
      b.disabled = true;
      b.textContent = "Catálogo ordenado con este ánimo";
    }
  }

  function alTeclado(ev) {
    if (ev.key === "Escape") { ev.stopPropagation(); cerrar(); return; }
    if (ev.key !== "Tab") return;
    const f = [...hoja.querySelectorAll("button:not([disabled]):not([hidden]), input:not([disabled]), [tabindex='-1']")].filter(el => el.offsetParent !== null && el.tabIndex >= 0);
    if (!f.length) return;
    const primero = f[0], ultimo = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
    else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
  }

  /* ---------- Los accesos de siempre abren el Oráculo ---------- */
  const ACCESOS = [
    ["#queVerNoche", "noche"], ["#animoBtn", "animo"], ["#sorpresa", "sorpresa"],
    ["#nocheTema", "tema"], ['[data-zona-op="duelo"]', "duelo"], ["#maraton", "maraton"]
  ];
  document.addEventListener("click", ev => {
    if (!ev.target.closest) return;
    for (const [sel, modo] of ACCESOS) {
      const b = ev.target.closest(sel);
      if (!b) continue;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (typeof cerrarPaneles === "function") cerrarPaneles();
      abrir({ modo });
      return;
    }
  }, true);

  window.Oraculo = { abrir, cerrar };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("oraculo", { version: "1.0", emite: [], escucha: [] });
})();
