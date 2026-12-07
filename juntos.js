/* ===== «Juntos»: la página que abre quien recibe un enlace de la app =====
   juntos.html#m=…  Match: cada quien vota en su teléfono; si coinciden, «¡Match!»
   juntos.html#i=…  Invitación «¿Vienes?»: sí, no o tal vez, con aviso y calendario
   juntos.html#l=…  Lista compartida que se actualiza para todos
   juntos.html#c=…  Carta que se abre el día elegido
   No hace falta cuenta: la primera vez se guarda una llave en este navegador (juntos_salas).
   La app también la muestra dentro de una ventana (iframe) para quien creó el enlace. ===== */
(function () {
  "use strict";

  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /\.workers\.dev$/.test(location.hostname);
  const API = LOCAL ? location.origin + "/api" : "https://catalogo-peliculas.240300696.workers.dev/api";
  const PAGINA = "https://ado200.github.io/catalogo-peliculas/";
  const TIPO_DE = { m: "match", i: "invitacion", l: "lista", c: "carta" };
  const LETRA = { match: "m", invitacion: "i", lista: "l", carta: "c" };
  const ESPERA = { match: 4000, invitacion: 12000, lista: 8000, carta: 60000 };
  const raiz = document.getElementById("juntos");
  const anuncio = document.getElementById("juntosAnuncio");

  // ¿Está dentro de la app (ventana de «Juntos»)? Entonces usa sus funciones para compartir y avisar
  const app = (() => {
    try { return window.parent !== window && window.parent.Juntos ? window.parent.Juntos : null; } catch (e) { return null; }
  })();
  if (app) document.documentElement.classList.add("en-app");

  /* ---------- Tema: el de la app si está dentro; si no, el del teléfono ---------- */
  function ponerTema() {
    let oscuro = matchMedia("(prefers-color-scheme: dark)").matches;
    if (app) { try { oscuro = window.parent.document.body.classList.contains("oscuro"); } catch (e) { /* se queda el del sistema */ } }
    document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  }
  ponerTema();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ponerTema);

  /* ---------- Utilidades ---------- */
  const esc = s => String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } };
  const salas = () => leer("juntos_salas", {});
  function recordar(id, datos) {
    const todas = salas();
    todas[id] = Object.assign({}, todas[id], datos);
    guardar("juntos_salas", todas);
  }
  const miNombre = () => { const n = leer("juntos_nombre", ""); if (n) return n; try { return localStorage.getItem("nombre_usuario") || ""; } catch (e) { return ""; } };
  const tamPoster = (url, tam) => String(url || "").replace(/\/t\/p\/(w\d+|original)\//, "/t/p/" + tam + "/");
  const inicial = t => (String(t || "?").trim()[0] || "?").toUpperCase();
  const ficha = p => (p && p.ficha ? PAGINA + p.ficha : "");
  const fechaLarga = ms => new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" }).format(new Date(ms));
  const hora = ms => new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" }).format(new Date(ms));
  const diasHasta = ms => Math.ceil((ms - Date.now()) / 86400000);
  function decir(texto) { if (anuncio) { anuncio.textContent = ""; setTimeout(() => { anuncio.textContent = texto; }, 50); } }
  function aviso(texto, error) {
    const n = document.createElement("div");
    n.className = "jt-toast" + (error ? " error" : "");
    n.setAttribute("role", error ? "alert" : "status");
    n.textContent = texto;
    document.body.appendChild(n);
    setTimeout(() => n.classList.add("sale"), 3400);
    setTimeout(() => n.remove(), 3900);
  }

  async function api(metodo, ruta, cuerpo, persona) {
    const h = {};
    if (cuerpo) h["Content-Type"] = "application/json";
    if (persona) h["X-Persona"] = persona;
    let r;
    try { r = await fetch(API + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined, cache: "no-store" }); }
    catch (e) { const err = new Error("No hay conexión con el servidor. Revisa tu internet e intenta de nuevo."); err.red = true; throw err; }
    let j = {};
    try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
    if (!r.ok) { const err = new Error(j.error || "Algo falló (" + r.status + "). Intenta de nuevo."); err.estado = r.status; throw err; }
    return j;
  }

  /* ---------- Avisos al teléfono ---------- */
  const desdeB64 = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const puedeAvisar = () => !!app || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
  async function suscripcion() {
    if (app && app.suscripcion) return app.suscripcion();
    if (!puedeAvisar()) throw new Error("Este navegador no puede mandar avisos. En iPhone, primero agrega esta página a tu pantalla de inicio.");
    const permiso = await Notification.requestPermission();
    if (permiso !== "granted") throw new Error("Sin permiso no te puedo avisar. Puedes darlo en los ajustes del navegador.");
    const reg = await navigator.serviceWorker.register("sw-juntos.js", { scope: "./juntos" });
    if (!reg.active) {
      await new Promise(listo => {
        const sw = reg.installing || reg.waiting;
        if (!sw) return listo();
        sw.addEventListener("statechange", () => { if (sw.state === "activated") listo(); });
        setTimeout(listo, 8000);
      });
    }
    const { clave } = await api("GET", "/push/clave");
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: desdeB64(clave) });
    return sub.toJSON();
  }

  /* ---------- Calendario (.ics), para quien no puede recibir avisos ---------- */
  function calendario({ titulo, inicio, fin, lugar, descripcion, alarma }) {
    const f = ms => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const e = s => String(s || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
    const lineas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mi catalogo de peliculas//Juntos//ES", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:" + Date.now() + "-" + Math.random().toString(36).slice(2) + "@catalogo-peliculas", "DTSTAMP:" + f(Date.now()),
      "DTSTART:" + f(inicio), "DTEND:" + f(fin), "SUMMARY:" + e(titulo)];
    if (lugar) lineas.push("LOCATION:" + e(lugar));
    if (descripcion) lineas.push("DESCRIPTION:" + e(descripcion));
    lineas.push("URL:" + location.href);
    if (alarma) lineas.push("BEGIN:VALARM", "TRIGGER:" + alarma, "ACTION:DISPLAY", "DESCRIPTION:" + e(titulo), "END:VALARM");
    lineas.push("END:VEVENT", "END:VCALENDAR");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lineas.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
    a.download = "pelicula.ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  /* ---------- Piezas ---------- */
  function portada(p, tam, clase) {
    return p && p.poster
      ? '<img class="' + (clase || "jt-poster") + '" src="' + esc(tamPoster(p.poster, tam)) + '" alt="" decoding="async">'
      : '<div class="' + (clase || "jt-poster") + ' jt-sinposter" aria-hidden="true"><span>' + esc(inicial(p && p.titulo)) + '</span></div>';
  }
  const datosPeli = p => [p.anio, p.genero, p.duracion].filter(Boolean).map(esc).join(" · ");
  const enlaceFicha = (p, texto) => ficha(p) ? '<a class="jt-enlace" href="' + esc(ficha(p)) + '" target="_blank" rel="noopener">' + (texto || "Ver la ficha") + '</a>' : "";
  function nombreDueno(sala) { const d = sala.personas.find(p => p.rol === "dueno"); return d && d.nombre ? d.nombre : ""; }
  function pie() {
    return app ? "" : '<footer class="jt-pie"><p>No necesitas cuenta. Tu nombre y tus respuestas solo los ven las personas de este enlace, y se borran solos con el tiempo.</p>' +
      '<p><a href="' + PAGINA + '" target="_blank" rel="noopener">Mi catálogo de películas</a></p></footer>';
  }
  function botonCompartir(sala) {
    return '<button type="button" class="jt-boton suave" data-accion="compartir">' + icono("compartir") + 'Mandar el enlace</button>';
  }
  function icono(n) {
    const t = {
      si: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
      no: '<path d="M6 6l12 12M18 6L6 18"/>',
      deshacer: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
      compartir: '<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
      campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
      calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
      basura: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
      mas: '<path d="M12 5v14M5 12h14"/>'
    }[n] || "";
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + t + '</svg>';
  }

  /* ---------- Estado de la página ---------- */
  let tipo = "", id = "", persona = "", sala = null, temporizador = null, ocupado = false, ultimoCambio = 0;
  let matchesVistos = null, deshacer = [], carta = { abierta: false }, filtroLista = "porVer";

  function leerHash() {
    const m = /^#([milc])=([A-Za-z0-9_-]{16})$/.exec(location.hash);
    if (!m) return null;
    return { tipo: TIPO_DE[m[1]], id: m[2] };
  }

  async function iniciar() {
    clearInterval(temporizador);
    sala = null; matchesVistos = null; deshacer = []; carta = { abierta: false };
    const h = leerHash();
    if (!h) { pintarError("Este enlace no está completo. Pide que te lo manden otra vez."); return; }
    tipo = h.tipo; id = h.id;
    persona = (salas()[id] || {}).persona || "";
    raiz.innerHTML = '<p class="jt-cargando" role="status">Abriendo…</p>';
    try {
      const r = await api("GET", "/salas/" + id, null, persona);
      if (r.sala.tipo !== tipo) { pintarError("Este enlace no es de este tipo. Pide que te lo manden otra vez."); return; }
      sala = r.sala;
      if (persona && !sala.yo) persona = "";        // la llave guardada ya no sirve (la sala cambió de dueño o se borró la persona)
      recordar(id, { tipo, titulo: tituloDe(sala), rol: sala.soy || (salas()[id] || {}).rol || "", visto: Date.now() });
      ultimoCambio = sala.cambiada;
      pintar();
      temporizador = setInterval(refrescar, ESPERA[tipo]);
    } catch (e) {
      pintarError(e.estado === 404 ? e.message : e.message, !e.estado || e.estado >= 500);
    }
  }

  function tituloDe(s) {
    if (s.tipo === "match") return "Elegir película" + (nombreDueno(s) ? " con " + nombreDueno(s) : "");
    if (s.tipo === "invitacion") return "¿Vienes? «" + s.datos.pelicula.titulo + "»";
    if (s.tipo === "lista") return s.datos.titulo;
    return "Carta sobre «" + s.datos.pelicula.titulo + "»";
  }

  async function refrescar() {
    if (document.visibilityState !== "visible" || ocupado || !sala) return;
    try {
      const r = await api("GET", "/salas/" + id, null, persona);
      if (r.sala.cambiada !== ultimoCambio || JSON.stringify(r.sala.personas) !== JSON.stringify(sala.personas)) {
        sala = r.sala; ultimoCambio = sala.cambiada;
        pintar(true);
      }
    } catch (e) {
      if (e.estado === 404) { clearInterval(temporizador); pintarError(e.message); }
    }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refrescar(); });

  function pintarError(texto, reintentar) {
    raiz.innerHTML = '<section class="jt-tarjeta jt-error"><h1>No se pudo abrir</h1><p>' + esc(texto) + '</p>' +
      (reintentar ? '<button type="button" class="jt-boton" data-accion="reintentar">Intentar de nuevo</button>' : "") + '</section>' + pie();
  }

  // Entra a la sala (la primera vez) y guarda la llave en este navegador
  async function unirse(extra) {
    const r = await api("POST", "/salas/" + id + "/personas", Object.assign({ nombre: miNombre() }, extra || {}), persona);
    if (r.persona) { persona = r.persona; recordar(id, { tipo, persona, rol: "invitado", titulo: tituloDe(r.sala) }); }
    return r;
  }
  async function cambiarYo(cambios) {
    if (!persona) return unirse(cambios);
    return api("PATCH", "/salas/" + id + "/yo", cambios, persona);
  }

  function pintar(desdeRefresco) {
    if (!sala) return;
    if (tipo === "match") pintarMatch(desdeRefresco);
    else if (tipo === "invitacion") pintarInvitacion();
    else if (tipo === "lista") pintarLista(desdeRefresco);
    else pintarCarta();
  }

  /* =================== Match =================== */
  function pendientesMatch() {
    const votos = (sala.yo && sala.yo.votos) || {};
    return sala.datos.peliculas.map((p, i) => i).filter(i => votos[i] === undefined);
  }

  function pintarMatch(desdeRefresco) {
    const dueno = nombreDueno(sala);
    const otros = sala.personas.filter(p => !p.yo);
    const total = sala.datos.peliculas.length;
    const faltan = pendientesMatch();
    const nuevos = (sala.matches || []).filter(i => matchesVistos && !matchesVistos.includes(i));
    if (matchesVistos === null) matchesVistos = (sala.matches || []).slice();

    // Si solo cambió lo de los demás, no se toca la carta que se está deslizando
    if (desdeRefresco && raiz.querySelector(".jt-pila")) {
      const estado = raiz.querySelector(".jt-otros");
      if (estado) estado.outerHTML = htmlOtros(otros);
      const lista = raiz.querySelector(".jt-matches");
      if (lista) lista.outerHTML = htmlMatches();
      if (nuevos.length) mostrarMatch(nuevos[nuevos.length - 1]);
      return;
    }

    let cuerpo;
    if (!sala.yo) {
      cuerpo = '<section class="jt-tarjeta jt-bienvenida">' +
        '<p class="jt-kicker">Elijan una película</p>' +
        '<h1>' + (dueno ? esc(dueno) + " quiere ver una película contigo" : "Elijan qué ver juntos") + '</h1>' +
        '<p>Te van a salir ' + total + ' películas. Dile <b>sí</b> o <b>no</b> a cada una. Si a las dos les late la misma: <b>¡Match!</b></p>' +
        campoNombre() +
        '<button type="button" class="jt-boton" data-accion="empezar">Empezar</button></section>';
    } else if (faltan.length) {
      const i = faltan[0], p = sala.datos.peliculas[i];
      cuerpo = '<p class="jt-progreso" aria-live="polite">' + (total - faltan.length + 1) + ' de ' + total + '</p>' +
        '<div class="jt-pila">' +
          (faltan[1] !== undefined ? '<article class="jt-carta atras" aria-hidden="true">' + portada(sala.datos.peliculas[faltan[1]], "w500", "jt-carta-img") + '</article>' : "") +
          '<article class="jt-carta" data-i="' + i + '" tabindex="0" aria-label="' + esc(p.titulo) + '. Desliza a la derecha para sí y a la izquierda para no.">' +
            portada(p, "w500", "jt-carta-img") +
            '<span class="jt-sello si" aria-hidden="true">SÍ</span><span class="jt-sello no" aria-hidden="true">NO</span>' +
            '<div class="jt-carta-texto"><h2>' + esc(p.titulo) + '</h2>' + (datosPeli(p) ? '<p class="jt-meta">' + datosPeli(p) + '</p>' : "") +
            (p.sinopsis ? '<p class="jt-sinopsis">' + esc(p.sinopsis) + '</p>' : "") + '</div>' +
          '</article>' +
        '</div>' +
        '<div class="jt-votos">' +
          '<button type="button" class="jt-voto no" data-voto="-1" aria-label="No">' + icono("no") + '</button>' +
          '<button type="button" class="jt-voto deshacer" data-accion="deshacer" aria-label="Deshacer el último voto"' + (deshacer.length ? "" : " disabled") + '>' + icono("deshacer") + '</button>' +
          '<button type="button" class="jt-voto si" data-voto="1" aria-label="Sí">' + icono("si") + '</button>' +
        '</div>';
    } else {
      cuerpo = '<section class="jt-tarjeta jt-listo"><h1>Ya votaste todas</h1>' +
        '<p>' + ((sala.matches || []).length ? "Abajo están las que les gustaron a las dos." : "Si la otra persona también dice que sí a alguna, aparecerá aquí, sin recargar.") + '</p>' +
        (deshacer.length ? '<button type="button" class="jt-boton suave" data-accion="deshacer">' + icono("deshacer") + 'Cambiar mi último voto</button>' : "") + '</section>';
    }
    raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Match de películas</p></header>' +
      cuerpo + htmlOtros(otros) + htmlMatches() +
      (sala.soy === "dueno" && !otros.length ? '<div class="jt-centro">' + botonCompartir(sala) + '</div>' : "") + pie();
    const c = raiz.querySelector(".jt-carta:not(.atras)");
    if (c) arrastrable(c);
    if (nuevos.length) mostrarMatch(nuevos[nuevos.length - 1]);
  }

  function htmlOtros(otros) {
    const total = sala.datos.peliculas.length;
    if (!otros.length) return '<p class="jt-otros">' + (sala.soy === "dueno" ? "Aún nadie abre el enlace. Mándalo para que voten contigo." : "Esperando a la otra persona…") + '</p>';
    return '<p class="jt-otros">' + otros.map(p => esc(p.nombre || (p.rol === "dueno" ? "Quien te invitó" : "Alguien")) + ' votó ' + p.votadas + ' de ' + total).join(" · ") + '</p>';
  }

  function htmlMatches() {
    const m = sala.matches || [];
    if (!m.length) return '<section class="jt-matches" hidden></section>';
    return '<section class="jt-matches"><h2>Les gustó a las dos (' + m.length + ')</h2><ul>' +
      m.map(i => { const p = sala.datos.peliculas[i]; return '<li>' + portada(p, "w154", "jt-mini") + '<div><b>' + esc(p.titulo) + '</b>' +
        (datosPeli(p) ? '<span class="jt-meta">' + datosPeli(p) + '</span>' : "") + enlaceFicha(p) +
        (app && app.hacerPlan ? '<button type="button" class="jt-enlace" data-accion="plan" data-i="' + i + '">Hacer plan</button>' : "") + '</div></li>'; }).join("") +
      '</ul></section>';
  }

  function mostrarMatch(i) {
    matchesVistos = (sala.matches || []).slice();
    const p = sala.datos.peliculas[i];
    const otros = sala.personas.filter(x => !x.yo).map(x => x.nombre).filter(Boolean);
    const previa = document.querySelector(".jt-match-capa");
    if (previa) previa.remove();
    const capa = document.createElement("div");
    capa.className = "jt-match-capa";
    capa.setAttribute("role", "dialog");
    capa.setAttribute("aria-modal", "true");
    capa.setAttribute("aria-label", "¡Match!");
    capa.innerHTML = '<div class="jt-match-caja">' + portada(p, "w500", "jt-match-img") +
      '<p class="jt-match-titulo">¡Match!</p>' +
      '<p>' + (otros.length ? esc(otros.join(" y ")) + " y tú quieren" : "Las dos quieren") + ' ver <b>«' + esc(p.titulo) + '»</b></p>' +
      '<div class="jt-match-botones">' + (ficha(p) ? '<a class="jt-boton" href="' + esc(ficha(p)) + '" target="_blank" rel="noopener">Ver la ficha</a>' : "") +
      '<button type="button" class="jt-boton suave" data-cerrar>Seguir</button></div></div>';
    capa.addEventListener("click", e => { if (e.target === capa || e.target.closest("[data-cerrar]")) capa.remove(); });
    capa.addEventListener("keydown", e => { if (e.key === "Escape") capa.remove(); });
    document.body.appendChild(capa);
    const b = capa.querySelector("[data-cerrar]");
    if (b) b.focus();
    decir("¡Match! Las dos quieren ver " + p.titulo + ".");
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
  }

  async function votar(v) {
    const c = raiz.querySelector(".jt-carta:not(.atras)");
    if (!c || ocupado) return;
    const i = Number(c.dataset.i);
    ocupado = true;
    c.classList.add(v === 1 ? "sale-si" : "sale-no");
    try {
      const [r] = await Promise.all([cambiarYo({ voto: { i, v } }), new Promise(l => setTimeout(l, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260))]);
      deshacer.push(i);
      sala = r.sala; ultimoCambio = sala.cambiada;
      ocupado = false;
      pintar();
      const siguiente = raiz.querySelector(".jt-carta:not(.atras)");
      if (siguiente) siguiente.focus({ preventScroll: true });
    } catch (e) {
      ocupado = false;
      c.classList.remove("sale-si", "sale-no");
      c.style.transform = "";
      aviso(e.message, true);
    }
  }

  async function deshacerVoto() {
    const i = deshacer.pop();
    if (i === undefined || ocupado) return;
    ocupado = true;
    try { const r = await cambiarYo({ voto: { i, v: 0 } }); sala = r.sala; ultimoCambio = sala.cambiada; }
    catch (e) { deshacer.push(i); aviso(e.message, true); }
    ocupado = false;
    pintar();
  }

  // Deslizar con el dedo o el mouse; las flechas del teclado también votan
  function arrastrable(carta) {
    let x0 = null, y0 = 0, dx = 0, puntero = null;
    carta.addEventListener("pointerdown", e => {
      if (e.button !== 0 || ocupado) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; puntero = e.pointerId;
      carta.setPointerCapture(puntero);
      carta.classList.add("arrastrando");
    });
    carta.addEventListener("pointermove", e => {
      if (x0 === null || e.pointerId !== puntero) return;
      dx = e.clientX - x0;
      carta.style.transform = "translateX(" + dx + "px) rotate(" + (dx / 20) + "deg)";
      carta.dataset.hacia = dx > 50 ? "si" : dx < -50 ? "no" : "";
    });
    const soltar = () => {
      if (x0 === null) return;
      x0 = null;
      carta.classList.remove("arrastrando");
      if (Math.abs(dx) > 100) votar(dx > 0 ? 1 : -1);
      else { carta.style.transform = ""; carta.dataset.hacia = ""; }
    };
    carta.addEventListener("pointerup", soltar);
    carta.addEventListener("pointercancel", soltar);
    carta.addEventListener("keydown", e => {
      if (e.key === "ArrowRight") { e.preventDefault(); votar(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); votar(-1); }
    });
  }

  /* =================== Invitación =================== */
  const RESPUESTAS = { si: "Sí voy", no: "No puedo", talvez: "Tal vez" };
  const FRASE = { si: "va", no: "no puede", talvez: "tal vez va" };

  function pintarInvitacion() {
    const d = sala.datos, p = d.pelicula, dueno = nombreDueno(sala);
    const yo = sala.yo || {};
    const soyDueno = sala.soy === "dueno";
    const pasada = d.cuando < Date.now() - 3 * 3600000;
    const otros = sala.personas.filter(x => x.rol !== "dueno");
    const respuestas = otros.filter(x => x.respuesta);
    const cuantos = { si: 0, talvez: 0, no: 0 };
    respuestas.forEach(x => { cuantos[x.respuesta]++; });

    let accion = "";
    if (soyDueno) {
      accion = '<div class="jt-centro">' + botonCompartir(sala) + '</div>';
    } else if (pasada) {
      accion = '<p class="jt-nota">Esta función ya pasó.</p>';
    } else {
      accion = '<section class="jt-responder" aria-labelledby="jtPregunta">' +
        '<h2 id="jtPregunta">' + (yo.respuesta ? "Tu respuesta: " + RESPUESTAS[yo.respuesta] : "¿Vienes?") + '</h2>' +
        (!yo.respuesta || !sala.yo || !yo.nombre ? campoNombre() : "") +
        '<div class="jt-opciones" role="group" aria-label="Tu respuesta">' +
          ["si", "talvez", "no"].map(r => '<button type="button" class="jt-opcion ' + r + (yo.respuesta === r ? " activa" : "") + '" data-respuesta="' + r + '" aria-pressed="' + (yo.respuesta === r) + '">' + RESPUESTAS[r] + '</button>').join("") +
        '</div>' +
        '<label class="jt-campo"><span>¿Algo que quieras decir? (opcional)</span><input id="jtNota" maxlength="200" value="' + esc(yo.nota || "") + '" placeholder="Llevo las palomitas"></label>' +
        (yo.respuesta && yo.respuesta !== "no" ? '<div class="jt-extras">' +
          (yo.avisos ? '<p class="jt-ok">' + icono("campana") + 'Te aviso 3 horas antes.</p>'
            : puedeAvisar() ? '<button type="button" class="jt-boton suave" data-accion="avisarInvitacion">' + icono("campana") + 'Avísame 3 horas antes</button>' : "") +
          '<button type="button" class="jt-boton suave" data-accion="calendarioInvitacion">' + icono("calendario") + 'Agregar a mi calendario</button></div>' : "") +
      '</section>';
    }

    raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Invitación</p></header>' +
      '<section class="jt-tarjeta jt-invitacion">' +
        '<div class="jt-inv-portada">' + portada(p, "w500", "jt-inv-img") + '</div>' +
        '<div class="jt-inv-texto">' +
          '<p class="jt-kicker">' + (soyDueno ? "Tu invitación" : (dueno ? esc(dueno) + " te invita a ver" : "Te invitan a ver")) + '</p>' +
          '<h1>' + esc(p.titulo) + '</h1>' + (datosPeli(p) ? '<p class="jt-meta">' + datosPeli(p) + '</p>' : "") +
          '<p class="jt-cuando"><b>' + esc(fechaLarga(d.cuando)) + '</b><br>a las ' + esc(hora(d.cuando)) + '</p>' +
          (d.lugar ? '<p class="jt-lugar">' + esc(d.lugar) + '</p>' : "") +
          (d.mensaje ? '<blockquote class="jt-mensaje">' + esc(d.mensaje).replace(/\n/g, "<br>") + '</blockquote>' : "") +
          enlaceFicha(p) +
        '</div>' +
      '</section>' + accion +
      '<section class="jt-quienes"><h2>' + (respuestas.length ? cuantos.si + " va" + (cuantos.si === 1 ? "" : "n") + (cuantos.talvez ? " · " + cuantos.talvez + " tal vez" : "") + (cuantos.no ? " · " + cuantos.no + " no" : "") : "Respuestas") + '</h2>' +
        (respuestas.length ? '<ul>' + respuestas.map(x => '<li class="' + x.respuesta + '"><b>' + esc(x.nombre || "Alguien") + (x.yo ? " (tú)" : "") + '</b> ' + FRASE[x.respuesta] +
          (x.nota ? '<span class="jt-meta">«' + esc(x.nota) + '»</span>' : "") + '</li>').join("") + '</ul>'
          : '<p class="jt-meta">' + (soyDueno ? "Aún nadie contesta. Manda el enlace a quien quieras invitar." : "Sé la primera persona en contestar.") + '</p>') +
      '</section>' + pie();
  }

  async function responder(r) {
    if (ocupado) return;
    ocupado = true;
    const nombre = guardarNombreDelCampo();
    const nota = (document.getElementById("jtNota") || {}).value;
    try {
      const res = await cambiarYo({ respuesta: r, nombre, nota: nota === undefined ? undefined : nota });
      sala = res.sala; ultimoCambio = sala.cambiada;
      pintar();
      aviso(r === "no" ? "Listo, ya saben que no puedes." : "¡Listo! Ya saben tu respuesta.");
    } catch (e) { aviso(e.message, true); }
    ocupado = false;
  }

  /* =================== Lista compartida =================== */
  function pintarLista(desdeRefresco) {
    const d = sala.datos, el = sala.elementos || [];
    const porVer = el.filter(x => !x.vista), vistas = el.filter(x => x.vista);
    const mostrar = filtroLista === "vistas" ? vistas : porVer;
    const enfocado = document.activeElement && document.activeElement.id;
    const escrito = (document.getElementById("jtNueva") || {}).value || "";
    if (desdeRefresco && enfocado === "jtNueva" && escrito) return;   // no interrumpir a quien escribe
    const personas = sala.personas.map(p => esc(p.nombre || (p.rol === "dueno" ? "Quien la creó" : "Alguien")) + (p.yo ? " (tú)" : "")).join(", ");
    raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Lista compartida</p></header>' +
      '<section class="jt-tarjeta jt-lista">' +
        '<div class="jt-lista-cabeza"><h1>' + esc(d.titulo) + '</h1>' +
          (sala.soy === "dueno" ? '<button type="button" class="jt-enlace" data-accion="renombrar">Cambiar nombre</button>' : "") + '</div>' +
        '<p class="jt-meta">De ' + personas + '. Todo lo que agreguen aparece aquí para todos.</p>' +
        '<form class="jt-agregar" data-accion="agregar">' +
          (!sala.yo || !(sala.yo.nombre || miNombre()) ? campoNombre() : "") +
          '<label class="jt-campo"><span>Agregar una película</span><div class="jt-fila">' +
          '<input id="jtNueva" maxlength="150" autocomplete="off" list="jtCatalogo" placeholder="Nombre de la película" value="' + esc(escrito) + '">' +
          '<button type="submit" class="jt-boton" aria-label="Agregar">' + icono("mas") + '</button></div></label>' +
          (app && app.catalogo ? '<datalist id="jtCatalogo">' + app.catalogo().slice(0, 400).map(p => '<option value="' + esc(p.titulo) + '">').join("") + '</datalist>' : "") +
        '</form>' +
        '<div class="jt-pestanas" role="tablist">' +
          '<button type="button" role="tab" data-filtro="porVer" aria-selected="' + (filtroLista !== "vistas") + '">Por ver (' + porVer.length + ')</button>' +
          '<button type="button" role="tab" data-filtro="vistas" aria-selected="' + (filtroLista === "vistas") + '">Vistas (' + vistas.length + ')</button>' +
        '</div>' +
        (mostrar.length ? '<ul class="jt-elementos">' + mostrar.map(x => '<li data-id="' + esc(x.id) + '">' + portada(x, "w154", "jt-mini") +
          '<div class="jt-el-texto"><b>' + esc(x.titulo) + '</b><span class="jt-meta">' + [x.anio, x.autor ? "la agregó " + x.autor + (x.mio ? " (tú)" : "") : ""].filter(Boolean).map(esc).join(" · ") + '</span>' + enlaceFicha(x) + '</div>' +
          '<label class="jt-check"><input type="checkbox" data-accion="vista"' + (x.vista ? " checked" : "") + '><span>Vista</span></label>' +
          '<button type="button" class="jt-quitar" data-accion="quitar" aria-label="Quitar ' + esc(x.titulo) + '">' + icono("basura") + '</button></li>').join("") + '</ul>'
          : '<p class="jt-vacio">' + (filtroLista === "vistas" ? "Todavía no marcan ninguna como vista." : el.length ? "¡Ya vieron todas! Agreguen más." : "La lista está vacía. Agreguen la primera.") + '</p>') +
      '</section>' +
      (sala.soy === "dueno" ? '<div class="jt-centro">' + botonCompartir(sala) + '</div>' : "") + pie();
    if (enfocado === "jtNueva") { const i = document.getElementById("jtNueva"); if (i) i.focus(); }
  }

  async function agregar(form) {
    const input = document.getElementById("jtNueva");
    const tituloEscrito = (input.value || "").trim();
    if (!tituloEscrito || ocupado) { if (!tituloEscrito) input.focus(); return; }
    ocupado = true;
    const nombre = guardarNombreDelCampo();
    try {
      if (!persona) await unirse({ nombre });
      else if (nombre !== undefined) await cambiarYo({ nombre });
      const deCatalogo = app && app.peliculaDe ? app.peliculaDe(tituloEscrito) : null;
      const r = await api("POST", "/salas/" + id + "/elementos", deCatalogo || { titulo: tituloEscrito }, persona);
      sala = r.sala; ultimoCambio = sala.cambiada; filtroLista = "porVer";
      input.value = "";
      pintar();
      const i = document.getElementById("jtNueva");
      if (i) i.focus();
      decir("Agregada: " + tituloEscrito);
    } catch (e) { aviso(e.message, true); }
    ocupado = false;
  }

  async function cambiarElemento(eid, accion, valor) {
    if (ocupado) return;
    ocupado = true;
    try {
      if (!persona) await unirse({});
      const r = accion === "quitar"
        ? await api("DELETE", "/salas/" + id + "/elementos/" + eid, null, persona)
        : await api("PATCH", "/salas/" + id + "/elementos/" + eid, { vista: valor }, persona);
      sala = r.sala; ultimoCambio = sala.cambiada;
      pintar();
    } catch (e) { aviso(e.message, true); pintar(); }
    ocupado = false;
  }

  /* =================== Carta =================== */
  function pintarCarta() {
    const d = sala.datos, p = d.pelicula;
    const de = d.de || nombreDueno(sala);
    const soyDueno = sala.soy === "dueno";
    if (!sala.abierta && !soyDueno) {
      const dias = diasHasta(d.abre);
      const yo = sala.yo || {};
      raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Carta</p></header>' +
        '<section class="jt-tarjeta jt-sobre-caja">' +
          '<div class="jt-sobre cerrado" aria-hidden="true"><span class="jt-lacre"></span></div>' +
          '<p class="jt-kicker">' + (de ? esc(de) + " te escribió una carta" : "Tienes una carta") + (d.para ? " · para " + esc(d.para) : "") + '</p>' +
          '<h1>Sobre «' + esc(p.titulo) + '»</h1>' +
          '<p class="jt-cuando">Se abre el <b>' + esc(fechaLarga(d.abre)) + '</b>' + (dias > 0 ? '<br><span class="jt-meta">Faltan ' + dias + (dias === 1 ? " día" : " días") + '</span>' : "") + '</p>' +
          '<div class="jt-extras">' +
            (yo.avisos ? '<p class="jt-ok">' + icono("campana") + 'Te aviso ese día.</p>'
              : puedeAvisar() ? '<button type="button" class="jt-boton" data-accion="avisarCarta">' + icono("campana") + 'Avísame ese día</button>' : "") +
            '<button type="button" class="jt-boton suave" data-accion="calendarioCarta">' + icono("calendario") + 'Agregar a mi calendario</button>' +
          '</div>' +
        '</section>' + pie();
      return;
    }
    if (!carta.abierta && !soyDueno) {
      raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Carta</p></header>' +
        '<section class="jt-tarjeta jt-sobre-caja">' +
          '<button type="button" class="jt-sobre listo" data-accion="abrirCarta" aria-label="Abrir la carta"><span class="jt-lacre"></span></button>' +
          '<p class="jt-kicker">' + (de ? esc(de) + " te escribió" : "Te escribieron") + '</p>' +
          '<h1>Ya puedes abrir tu carta</h1><button type="button" class="jt-boton" data-accion="abrirCarta">Abrir la carta</button>' +
        '</section>' + pie();
      return;
    }
    raiz.innerHTML = '<header class="jt-cabeza"><p class="jt-marca">Juntos · Carta</p></header>' +
      (soyDueno && !sala.abierta ? '<p class="jt-nota">Así la verá el ' + esc(fechaLarga(d.abre)) + '. Antes de ese día solo ve el sobre cerrado.</p>' : "") +
      '<article class="jt-papel">' +
        (d.para ? '<p class="jt-saludo">Para ' + esc(d.para) + ':</p>' : "") +
        '<div class="jt-escrito">' + esc(d.texto || "").replace(/\n/g, "<br>") + '</div>' +
        (de ? '<p class="jt-firma">— ' + esc(de) + '</p>' : "") +
        '<p class="jt-fecha-carta">Escrita el ' + esc(fechaLarga(sala.creada)) + '</p>' +
      '</article>' +
      '<section class="jt-tarjeta jt-peli-carta">' + portada(p, "w342", "jt-inv-img") +
        '<div><p class="jt-kicker">La película</p><h2>' + esc(p.titulo) + '</h2>' + (datosPeli(p) ? '<p class="jt-meta">' + datosPeli(p) + '</p>' : "") +
        (p.sinopsis ? '<p class="jt-sinopsis">' + esc(p.sinopsis) + '</p>' : "") + enlaceFicha(p) + '</div>' +
      '</section>' +
      (soyDueno ? '<div class="jt-centro">' + botonCompartir(sala) + '</div>' : "") + pie();
  }

  /* ---------- Nombre ---------- */
  function campoNombre() {
    return '<label class="jt-campo"><span>Tu nombre</span><input id="jtNombre" maxlength="40" autocomplete="given-name" placeholder="¿Cómo te llamas?" value="' + esc((sala && sala.yo && sala.yo.nombre) || miNombre()) + '"></label>';
  }
  function guardarNombreDelCampo() {
    const i = document.getElementById("jtNombre");
    if (!i) return undefined;
    const n = i.value.trim().slice(0, 40);
    if (n) guardar("juntos_nombre", n);
    return n;
  }

  /* ---------- Compartir ---------- */
  async function compartir() {
    const url = location.origin + location.pathname.replace(/[^/]*$/, "") + "juntos.html#" + LETRA[tipo] + "=" + id;
    const enlace = LOCAL ? url : PAGINA + "juntos.html#" + LETRA[tipo] + "=" + id;
    if (app && app.compartir) { app.compartir(sala, enlace); return; }
    const texto = tituloDe(sala);
    if (navigator.share) { try { await navigator.share({ title: texto, text: texto, url: enlace }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(enlace); aviso("Enlace copiado. Pégalo donde quieras."); }
    catch (e) { prompt("Copia el enlace:", enlace); }
  }

  /* ---------- Clics ---------- */
  raiz.addEventListener("click", async e => {
    const b = e.target.closest("[data-accion], [data-voto], [data-respuesta], [data-filtro]");
    if (!b || b.disabled) return;
    if (b.dataset.voto) { votar(Number(b.dataset.voto)); return; }
    if (b.dataset.respuesta) { responder(b.dataset.respuesta); return; }
    if (b.dataset.filtro) { filtroLista = b.dataset.filtro; pintar(); return; }
    const a = b.dataset.accion;
    if (a === "reintentar") iniciar();
    else if (a === "compartir") compartir();
    else if (a === "deshacer") deshacerVoto();
    else if (a === "empezar") {
      if (ocupado) return;
      ocupado = true;
      try { const r = await unirse({ nombre: guardarNombreDelCampo() }); sala = r.sala; ultimoCambio = sala.cambiada; ocupado = false; pintar(); }
      catch (err) { ocupado = false; aviso(err.message, true); }
      const c = raiz.querySelector(".jt-carta:not(.atras)");
      if (c) c.focus({ preventScroll: true });
    }
    else if (a === "plan") { const p = sala.datos.peliculas[Number(b.dataset.i)]; const otros = sala.personas.filter(x => !x.yo).map(x => x.nombre).filter(Boolean); app.hacerPlan(p.titulo, otros.join(" y ")); }
    else if (a === "avisarInvitacion" || a === "avisarCarta") {
      b.disabled = true;
      try {
        const sub = await suscripcion();
        const r = await cambiarYo({ sub, nombre: guardarNombreDelCampo() });
        sala = r.sala; ultimoCambio = sala.cambiada; pintar();
        aviso(a === "avisarCarta" ? "Listo: te aviso el día que se abra." : "Listo: te aviso 3 horas antes.");
      } catch (err) { b.disabled = false; aviso(err.message, true); }
    }
    else if (a === "calendarioInvitacion") {
      const d = sala.datos;
      calendario({ titulo: "Ver «" + d.pelicula.titulo + "»" + (nombreDueno(sala) ? " con " + nombreDueno(sala) : ""), inicio: d.cuando, fin: d.cuando + 2.5 * 3600000, lugar: d.lugar, descripcion: (d.mensaje || "") + "\n" + location.href, alarma: "-PT3H" });
    }
    else if (a === "calendarioCarta") {
      const d = sala.datos;
      calendario({ titulo: "Abrir la carta de " + (d.de || nombreDueno(sala) || "un amigo"), inicio: d.avisarEn || d.abre, fin: (d.avisarEn || d.abre) + 30 * 60000, descripcion: "Sobre «" + d.pelicula.titulo + "»: " + location.href, alarma: "PT0M" });
    }
    else if (a === "abrirCarta") {
      const sobre = raiz.querySelector(".jt-sobre");
      if (sobre && !matchMedia("(prefers-reduced-motion: reduce)").matches) { sobre.classList.add("abriendo"); await new Promise(l => setTimeout(l, 650)); }
      carta.abierta = true;
      pintar();
      decir("Carta abierta.");
    }
    else if (a === "quitar") { const li = b.closest("li"); cambiarElemento(li.dataset.id, "quitar"); }
    else if (a === "renombrar") {
      const nuevo = prompt("Nombre de la lista:", sala.datos.titulo);
      if (nuevo === null || !nuevo.trim()) return;
      try { const r = await api("PATCH", "/salas/" + id, { titulo: nuevo }, persona); sala = r.sala; ultimoCambio = sala.cambiada; recordar(id, { titulo: tituloDe(sala) }); pintar(); }
      catch (err) { aviso(err.message, true); }
    }
  });
  raiz.addEventListener("change", e => {
    const c = e.target.closest("[data-accion='vista']");
    if (c) cambiarElemento(c.closest("li").dataset.id, "vista", c.checked);
  });
  raiz.addEventListener("submit", e => {
    const f = e.target.closest("[data-accion='agregar']");
    if (!f) return;
    e.preventDefault();
    agregar(f);
  });
  document.addEventListener("keydown", e => {
    if (tipo !== "match" || e.target.closest("input, textarea") || document.querySelector(".jt-match-capa")) return;
    if (e.target.closest(".jt-carta")) return;          // la carta ya atiende sus flechas
    if (e.key === "ArrowRight" && raiz.querySelector(".jt-carta")) votar(1);
    if (e.key === "ArrowLeft" && raiz.querySelector(".jt-carta")) votar(-1);
  });

  window.addEventListener("hashchange", iniciar);
  iniciar();
  window.JuntosPagina = { refrescar: refrescar };
})();
