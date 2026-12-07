/* ===== Fase 7 · Avisos en el teléfono, sin servidor =====
   Con tu permiso (Ajustes › «Avisos en el teléfono») la app deja guardada en el teléfono una agenda de
   los próximos 45 días: planes con alguien (un día antes y el mismo día), estrenos de tu catálogo y de
   tus pendientes en cines, capítulos nuevos de las series que sigues (app-09a) y tu racha de trivia. El service worker (sw.js) la revisa cuando el navegador
   lo despierta (Periodic Background Sync: Chrome o Edge con la app instalada; suele ser una vez al día
   y la hora la decide el navegador) y muestra un solo aviso con lo de hoy. Nada sale del teléfono.
   Los avisos a una hora exacta, y en iPhone, necesitan un servidor: sw.js ya sabe mostrarlos («push»)
   para cuando exista. Tocar un aviso abre la ficha, la serie, la trivia o Inicio (aquí, en atender). */
(function () {
  const CLAVE = "avisos_telefono";           // "si" | "no"
  const CACHE = "catalogo-avisos";           // la misma caché que lee sw.js
  const AGENDA = "./avisos/agenda.json";
  const ETIQUETA = "avisos-del-dia";         // la misma etiqueta que espera sw.js
  const DIAS = 45;
  const DOCE_HORAS = 12 * 60 * 60 * 1000;

  const chk = document.getElementById("avisosTelOn");
  const nota = document.getElementById("avisosTelNota");
  const P = () => Nucleo.datos.peliculas();
  const activo = () => leerLS(CLAVE) === "si";
  const pad = n => String(n).padStart(2, "0");
  const isoDe = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const sumar = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return isoDe(new Date(y, m - 1, d + n)); };
  const esFecha = s => /^\d{4}-\d{2}-\d{2}$/.test(s);

  /* ---------- La agenda: qué avisar y qué día ---------- */
  function agenda() {
    const hoy = hoyLocalISO(), fin = sumar(hoy, DIAS);
    const marcas = Nucleo.datos.marcas();
    const planCerrado = leerJSON("recordatorio_cerrados", []);   // «×» en el recordatorio de hoy (app-02g)
    const bandejaCerrada = leerJSON("bandeja_cerrados", {});      // «×» en la bandeja de Avisos (app-27)
    const items = [];

    // 1) Planes con alguien: un día antes y el mismo día
    P().forEach(p => {
      const m = marcas[p.titulo] || {};
      const f = String(m.conFecha || "");
      if (!m.conAlguien || !esFecha(f) || f < hoy || f > fin) return;
      const titulo = "«" + p.titulo + "»" + (m.conQuien ? " con " + m.conQuien : "");
      const id = "plan:" + p.titulo + "|" + f;
      if (f > hoy) items.push({ id, dia: sumar(f, -1), prioridad: 70, titulo: "Mañana: " + titulo, cuerpo: "Tu plan para verla es mañana.", accion: "ficha", ver: p.titulo });
      if (!(f === hoy && planCerrado.includes(p.titulo + "|" + f + "|" + hoy))) {
        items.push({ id, dia: f, prioridad: 100, titulo: "Hoy: " + titulo, cuerpo: "Tu plan para verla es hoy.", accion: "ficha", ver: p.titulo });
      }
    });

    // 2) Estrenos: lo de tu catálogo que aún no ves y tus pendientes que llegan a cines (gana la fecha de cines)
    const estrenos = new Map();
    P().forEach(p => {
      const f = String(p.estreno || "").slice(0, 10);
      if (!esFecha(f) || f < hoy || f > fin) return;
      const e = estadoDe(p);
      if (e.vista || e.descartada) return;
      estrenos.set(norm(p.titulo), { id: "estreno:" + p.titulo, dia: f, prioridad: 80, titulo: "Hoy se estrena «" + p.titulo + "»",
        cuerpo: e.pendiente ? "Está en tus pendientes." : "Está en tu catálogo.", accion: "ficha", ver: p.titulo });
    });
    const cines = typeof proximosCines !== "undefined" && Array.isArray(proximosCines) ? proximosCines : [];
    const pendientes = new Map(P().filter(p => { const e = estadoDe(p); return e.pendiente && !e.vista && !e.descartada; }).map(p => [norm(p.titulo), p]));
    cines.forEach(r => {
      const p = r && pendientes.get(norm(r.titulo));
      if (!p || !esFecha(r.fecha) || r.fecha < hoy || r.fecha > fin) return;
      if (bandejaCerrada["cine:" + p.titulo] >= r.fecha) return;   // lo quitaste de la bandeja
      estrenos.set(norm(p.titulo), { id: "cine:" + p.titulo, dia: r.fecha, prioridad: 85, titulo: "Hoy llega a cines «" + p.titulo + "»",
        cuerpo: "Está en tus pendientes.", accion: "ficha", ver: p.titulo });
    });
    estrenos.forEach(x => items.push(x));

    // 3) Racha de trivia (app-34): el día siguiente al último que jugaste, si llevas 2 o más
    if (window.Juegos && Juegos.estadoTrivia && leerLS("juego_on") !== "no") {
      const st = Juegos.estadoTrivia();
      const racha = st.ultima === hoy || st.ultima === sumar(hoy, -1) ? st.racha : 0;
      if (racha >= 2) {
        const dia = st.ultima === hoy ? sumar(hoy, 1) : hoy;
        items.push({ id: "racha:" + dia, dia, prioridad: 30, titulo: "Tu racha de trivia: " + racha + " días",
          cuerpo: "La pregunta de hoy ya está lista. Juégala para no perderla.", accion: "trivia" });
      }
    }

    // 4) Series que sigues (app-09a): el día que sale cada capítulo (si vas al día) y, si estrena temporada,
    //    también el día antes
    if (window.seriesApi && seriesApi.agenda) {
      try { seriesApi.agenda(hoy, fin).forEach(x => items.push(x)); } catch (e) { console.error("Avisos (series):", e); }
    }

    items.sort((a, b) => a.dia.localeCompare(b.dia) || b.prioridad - a.prioridad);
    return { version: 1, hecha: hoy, items: items.slice(0, 200) };
  }

  let ultima = "";
  async function guardarAgenda() {
    if (!activo() || !("caches" in window) || !P().length) return false;
    const datos = JSON.stringify(agenda());
    if (datos === ultima) return false;
    const c = await caches.open(CACHE);
    await c.put(AGENDA, new Response(datos, { headers: { "Content-Type": "application/json" } }));
    ultima = datos;
    return true;
  }
  let temporizador = 0;
  function guardarLuego() {
    if (!activo()) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => guardarAgenda().catch(() => {}), 1500);
  }

  /* ---------- Permisos y revisión en segundo plano ---------- */
  const puedeAvisar = () => "serviceWorker" in navigator && "Notification" in window && "caches" in window;
  const segundoPlano = () => typeof ServiceWorkerRegistration !== "undefined" && "periodicSync" in ServiceWorkerRegistration.prototype;

  function registro() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(null);
    return Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 4000))]);
  }

  // "listo": el navegador despertará a la app · "instalar": falta instalarla · "espera": el navegador aún no lo permite
  async function programar() {
    const reg = await registro();
    if (!reg || !reg.periodicSync) return "espera";
    try {
      await reg.periodicSync.register(ETIQUETA, { minInterval: DOCE_HORAS });
      return "listo";
    } catch (e) {
      return typeof esInstalada !== "undefined" && !esInstalada ? "instalar" : "espera";
    }
  }

  const TEXTOS = {
    listo: "Activo. El teléfono revisa tu agenda de avisos más o menos una vez al día, aunque la app esté cerrada; la hora la decide el navegador. Nada sale de tu teléfono.",
    instalar: "Casi listo: para que lleguen con la app cerrada, instálala con «📲 Instalar la app» (en este menú). Mientras, los verás en la bandeja de Avisos, en Inicio.",
    espera: "Activo, pero el navegador todavía no deja revisar en segundo plano (suele permitirlo cuando usas la app seguido). Mientras, los verás en la bandeja de Avisos, en Inicio.",
    noSoporta: "Este navegador no puede avisarte con la app cerrada (pasa en iPhone, Safari y Firefox). Tus avisos siguen en la bandeja de Avisos, en Inicio.",
    bloqueado: "Los avisos están bloqueados para esta página. Permítelos en los ajustes del sitio (el candado junto a la dirección) y vuelve a activar este ajuste.",
    sinPermiso: "Sin tu permiso no puedo mostrar avisos. Puedes activarlo cuando quieras."
  };
  function decir(clave) { if (nota) nota.textContent = clave ? TEXTOS[clave] : ""; }

  async function activar() {
    if (!puedeAvisar() || !segundoPlano()) { chk.checked = false; decir("noSoporta"); return; }
    let permiso = Notification.permission;
    if (permiso === "default") {
      chk.disabled = true;
      try { permiso = await Notification.requestPermission(); } catch (e) { permiso = Notification.permission; }
      chk.disabled = false;
    }
    if (permiso !== "granted") { chk.checked = false; decir(permiso === "denied" ? "bloqueado" : "sinPermiso"); return; }
    escribirLS(CLAVE, "si");
    ultima = "";
    try { await guardarAgenda(); } catch (e) {}
    const estado = await programar();
    decir(estado);
    try {
      const reg = await registro();
      if (reg) await reg.showNotification("Avisos activados", {
        body: "Así te llegarán tus planes, estrenos, capítulos nuevos de tus series y tu racha de trivia.",
        icon: "icon-192.png", badge: "badge-96.png", tag: "catalogo-prueba", lang: "es-MX", data: { accion: "inicio" }
      });
    } catch (e) {}
  }

  async function desactivar() {
    escribirLS(CLAVE, "no");
    clearTimeout(temporizador);
    ultima = "";
    decir("");
    const reg = await registro();
    try { if (reg && reg.periodicSync) await reg.periodicSync.unregister(ETIQUETA); } catch (e) {}
    try { await caches.delete(CACHE); } catch (e) {}
  }

  if (chk) {
    chk.checked = activo();
    chk.addEventListener("change", () => { if (chk.checked) activar(); else desactivar(); });
    if (activo()) {
      if (!puedeAvisar() || Notification.permission !== "granted") {
        // Quitaste el permiso desde el navegador: el ajuste se apaga solo
        chk.checked = false;
        desactivar();
      } else {
        programar().then(decir);
        cuandoHayCatalogo(() => guardarAgenda().catch(() => {}));
      }
    }
  }
  if (window.Nucleo && Nucleo.on) Nucleo.on("marcas:cambiadas", guardarLuego, "avisos-telefono");
  // Al salir de la app es cuando más importa que la agenda esté al día
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && activo()) { clearTimeout(temporizador); guardarAgenda().catch(() => {}); }
  });

  /* ---------- Tocar un aviso: abre la ficha, la trivia o Inicio ---------- */
  function atender(d) {
    if (!d || !d.accion) return;
    const tarjetaLogin = document.querySelector("#login .login-tarjeta");
    const boton = document.getElementById("btnLogin");
    if (!document.body.classList.contains("con-sesion") && tarjetaLogin && boton && d.accion !== "inicio") {
      const previa = document.querySelector(".login-aviso-tel");
      if (previa) previa.remove();
      const n = document.createElement("p");
      n.className = "login-compartido login-aviso-tel";
      n.setAttribute("role", "status");
      n.textContent = d.accion === "trivia" ? "Tu trivia del día te espera. Entra y la abro."
        : d.accion === "serie" ? "Hay novedades de «" + d.ver + "». Entra y te muestro sus capítulos."
        : d.accion === "juntos" ? "Hay novedades en «Juntos». Entra y te las muestro."
        : d.accion === "buzon" ? "Ya puedes abrir una carta del Buzón. Entra y te la muestro."
        : "Tu aviso de «" + d.ver + "» te espera. Entra y te muestro la ficha.";
      boton.insertAdjacentElement("beforebegin", n);
    }
    cuandoHayCatalogo(() => {
      const n = document.querySelector(".login-aviso-tel");
      if (n) n.remove();
      if (typeof cerrarPaneles === "function") cerrarPaneles();
      if (d.accion === "trivia" && window.Juegos) { Juegos.abrirTrivia(); return; }
      if (d.accion === "serie" && d.ver && window.seriesApi) { seriesApi.abrir(d.ver); return; }
      if (d.accion === "juntos" && window.Juntos) { Juntos.abrirDesdeAviso(d.ver); return; }
      if (d.accion === "buzon" && typeof abrirBuzon === "function") { abrirBuzon(); return; }
      const p = d.accion === "ficha" && d.ver && P().find(x => x.titulo === d.ver);
      if (p) { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); return; }
      if (typeof cambiarPestana === "function") cambiarPestana("inicio");
    });
  }

  // La app estaba cerrada: sw.js la abre con ?aviso=…&ver=…
  const q = new URLSearchParams(location.search);
  if (q.has("aviso")) {
    const d = { accion: q.get("aviso"), ver: q.get("ver") || "" };
    try {
      const url = new URL(location.href);
      url.searchParams.delete("aviso");
      url.searchParams.delete("ver");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (e) {}
    atender(d);
  }
  // La app ya estaba abierta: sw.js la trae al frente y avisa por mensaje
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", e => {
      if (e.data && e.data.tipo === "aviso") atender(e.data);
    });
  }

  window.AvisosTelefono = { agenda, guardarAgenda, programar, atender };
  if (window.Nucleo) Nucleo.registrar("avisos-telefono", { version: "1.0", emite: [], escucha: ["marcas:cambiadas"] });
})();
