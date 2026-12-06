/* ===== Tu Hoy · módulo app-27 =====
   Inicio en tres piezas: el saludo con un resumen de una línea, una sola tarjeta para decidir
   qué ver y una bandeja con los avisos del día (planes con alguien, estrenos de tus sagas,
   próximos en cine y pendientes que llevan mucho esperando). Sustituye al encabezado de
   app-23 (#inteligente), a «Para esta noche» (#principal) y a los avisos sueltos, que quedan
   ocultos en Inicio. Todo se calcula con los datos que ya tiene la app: no llama a internet. ===== */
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
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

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
  const horaTexto = d => d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  function lunesDe(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  /* ---------- 1) Saludo y resumen de una línea ---------- */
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
    const html =
      '<p class="th-fecha">' + esc(fecha.charAt(0).toUpperCase() + fecha.slice(1)) + '</p>' +
      '<h2 class="th-saludo">' + esc(saludo + (n ? ", " + n : "")) + '</h2>' +
      '<p class="th-resumen">' + partes.map(esc).join('<span aria-hidden="true"> · </span>') + '</p>' +
      // Acceso a tu ADN cinéfilo (app-30), cuando ya hay con qué calcularlo
      (window.AdnCinefilo && AdnCinefilo.calcular() ? '<button type="button" class="th-adn" data-adn>' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8.5 7.5h7M8.5 16.5h7"/></svg>' +
        'Tu ADN cinéfilo</button>' : '');
    if (secHoy.innerHTML !== html) secHoy.innerHTML = html;
  }

  /* ---------- 2) Una sola tarjeta para decidir ---------- */
  // Minutos que quedan antes de dormir (de noche); de día no limita
  function minutosLibres(ahora) {
    const h = ahora.getHours();
    if (h < 5) return 100;
    if (h < 18) return null;
    const finde = ahora.getDay() === 5 || ahora.getDay() === 6;
    const dormir = new Date(ahora);
    dormir.setHours(finde ? 24 : 23, 30, 0, 0);
    return Math.max(40, Math.round((dormir - ahora) / 60000));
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
    const hoy = hoyIso();
    const libres = minutosLibres(new Date());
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
      let puntos = 0, razon = "", ep = null;
      const serie = esSerie(p);
      if (serie) {
        const s = series.find(x => norm(x.titulo) === norm(p.titulo));
        const pr = s ? seriesApi.progreso(s) : null;
        if (pr && pr.vistos > 0 && pr.vistos < pr.total && pr.siguiente) {
          ep = pr.siguiente; puntos += 34;
          razon = "Vas en el " + pr.vistos + " de " + pr.total;
        } else if (!e.pendiente) return;
        else if (pr && pr.total && pr.siguiente) ep = pr.siguiente;
      } else if (!e.pendiente && !m.conAlguien) {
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
      lista.push({ p, puntos, razon, ep, dur, gusto: g });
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

  let opciones = [], indice = 0, firmaOpciones = "", htmlDecision = "", htmlBandeja = "";
  const imagen = (url, tam) => String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, "$1" + tam + "/");

  function pintarDecision(animar) {
    const lista = candidatos();
    const firma = lista.map(x => x.p.titulo).join("|");
    if (firma !== firmaOpciones) { firmaOpciones = firma; opciones = lista; indice = 0; }
    else opciones = lista;
    const x = opciones[indice % Math.max(1, opciones.length)];
    if (!x) {
      secDecision.innerHTML = "";
      secDecision.hidden = true;
      return;
    }
    secDecision.hidden = false;
    const p = x.p;
    const inicio = new Date();
    inicio.setMinutes(Math.ceil(inicio.getMinutes() / 5) * 5, 0, 0);
    const fin = new Date(inicio.getTime() + x.dur * 60000);
    const etiqueta = x.ep
      ? "T" + x.ep.temporada + " · E" + x.ep.episodio + (x.ep.titulo ? " «" + x.ep.titulo + "»" : "")
      : (x.razon && /^Hoy con/.test(x.razon) ? "Para hoy" : new Date().getHours() >= 18 ? "Para esta noche" : "Para hoy");
    const datos = [duracionTexto(x.dur), "termina a las " + horaTexto(fin)].filter(Boolean).join(" · ");
    const motivo = [x.razon, x.gusto ? x.gusto.texto : ""].filter(Boolean).join(" · ");
    const limitado = typeof datosLimitados === "function" && datosLimitados();
    const fondoUrl = !limitado && (p.fondo || p.backdrop) ? imagen(p.fondo || p.backdrop, "w780") : "";
    const poster = !limitado && p.portada ? imagen(p.portada, "w185") : "";
    const fondo = fondoUrl || (poster ? imagen(p.portada, "w342") : "");
    const html =
      '<div class="dc-tarjeta' + (fondoUrl ? " con-fondo" : "") + (animar ? " dc-cambia" : "") + '">' +
        (fondo ? '<img class="dc-fondo" src="' + esc(fondo) + '" alt="" decoding="async">' : "") +
        '<div class="dc-velo" aria-hidden="true"></div>' +
        '<div class="dc-cuerpo">' +
          (poster ? '<img class="dc-poster" src="' + esc(poster) + '" alt="" decoding="async" width="84" height="126">' : '<span class="dc-poster dc-sin-poster" aria-hidden="true">' + esc(p.titulo.charAt(0)) + '</span>') +
          '<div class="dc-texto" aria-live="polite">' +
            '<p class="dc-etiqueta">' + esc(etiqueta) + '</p>' +
            '<p class="dc-titulo">' + esc(p.titulo) + '</p>' +
            '<p class="dc-datos">' + esc(datos) + '</p>' +
            (motivo ? '<p class="dc-motivo">' + esc(motivo) + '</p>' : "") +
          '</div>' +
        '</div>' +
        '<div class="dc-acciones">' +
          '<button type="button" class="dc-empezar" data-dc="empezar"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>' + (window.ModoFuncion ? ModoFuncion.etiqueta(x.p, !!x.ep) : x.ep ? "Seguir" : "Empezar") + '</button>' +
          (opciones.length > 1 ? '<button type="button" class="dc-otra" data-dc="otra" aria-label="Otra opción (' + ((indice % opciones.length) + 1) + ' de ' + opciones.length + ')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>Otra</button>' : "") +
          '<button type="button" class="dc-oraculo" data-dc="oraculo"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>Ayúdame a elegir</button>' +
        '</div>' +
      '</div>';
    if (htmlDecision !== html) {
      htmlDecision = html;
      secDecision.innerHTML = html;
      // El tema de la película (app-31) toma el color de esta propuesta
      if (window.Nucleo && Nucleo.emit) Nucleo.emit("tuhoy:propuesta", { titulo: p.titulo });
    }
  }

  secDecision.addEventListener("click", e => {
    const b = e.target.closest("[data-dc]");
    if (!b) return;
    const x = opciones[indice % Math.max(1, opciones.length)];
    if (b.dataset.dc === "otra") {
      indice = (indice + 1) % Math.max(1, opciones.length);
      pintarDecision(true);
      const otra = secDecision.querySelector("[data-dc=otra]");
      if (otra) otra.focus({ preventScroll: true });
      return;
    }
    if (b.dataset.dc === "oraculo") {
      if (window.Oraculo) Oraculo.abrir({ origen: "inicio" });
      return;
    }
    if (b.dataset.dc === "empezar" && x) {
      // Modo Función (app-31): la pantalla de sala con la hora de término
      if (window.ModoFuncion) { ModoFuncion.empezar(x.p, { ep: x.ep, min: x.dur }); return; }
      if (x.ep && window.seriesApi) { seriesApi.abrir(x.p.titulo); return; }
      if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false;
      abrirDetalle(x.p);
    }
  });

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
    return out.filter(a => !c[a.id]).sort((a, b) => b.prioridad - a.prioridad);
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
  function pintarTodo() {
    if (!P().length) return;
    try { pintarHoy(); } catch (e) { console.error("Tu Hoy (saludo):", e); }
    try { pintarDecision(false); } catch (e) { console.error("Tu Hoy (decidir):", e); }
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
  setInterval(pintarTodo, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pintarTodo(); });
  pintarTodo();

  window.TuHoy = { pintar: pintarTodo, candidatos: candidatos, actual: () => opciones[indice % Math.max(1, opciones.length)] || null };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("tu-hoy", { version: "1.0", emite: [], escucha: ["marcas:cambiadas"] });
})();
