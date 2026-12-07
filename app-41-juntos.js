/* ===== Fase 5 · Módulo «juntos»: ver películas con alguien más =====
   Usa el servidor «Juntos» (carpeta servidor/, Worker «catalogo-peliculas» en Cloudflare) y la página
   juntos.html, que es lo que abre la otra persona (sin cuenta ni app):
     · Elegir juntos (Match): cada quien vota en su teléfono; si coinciden, «¡Match!».
     · Invitar «¿Vienes?»: película, día y hora; te avisan si van.
     · Lista compartida que se actualiza para todos.
     · Carta a un amigo con la película, que se abre el día elegido; y aviso real para las cartas del Buzón.
   Las llaves de cada enlace se guardan en este navegador (localStorage «juntos_salas»). ===== */
(function () {
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /\.workers\.dev$/.test(location.hostname);
  const API = LOCAL ? location.origin + "/api" : "https://catalogo-peliculas.240300696.workers.dev/api";
  const PAGINA = "https://ado200.github.io/catalogo-peliculas/";
  const LETRA = { match: "m", invitacion: "i", lista: "l", carta: "c" };
  const RE_TMDB = /^https:\/\/image\.tmdb\.org\/t\/p\/(w\d+|original)\/[A-Za-z0-9_.-]+$/;
  const P = () => Nucleo.datos.peliculas();
  const M = () => Nucleo.datos.marcas();

  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } };
  const salas = () => leer("juntos_salas", {});
  function recordar(id, datos) { const t = salas(); t[id] = Object.assign({}, t[id], datos); guardar("juntos_salas", t); }
  function olvidar(id) { const t = salas(); delete t[id]; guardar("juntos_salas", t); }
  const miNombre = () => leer("juntos_nombre", "") || (localStorage.getItem("nombre_usuario") || "");
  const enlaceDe = (tipo, id) => (LOCAL ? new URL("juntos.html", location.href).href : PAGINA + "juntos.html") + "#" + LETRA[tipo] + "=" + id;
  const pad = n => String(n).padStart(2, "0");
  const isoLocal = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const fechaCorta = ms => new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short" }).format(new Date(ms));
  const fechaLarga = ms => new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
  const diaLargo = ms => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" }).format(new Date(ms));
  const msDe = (iso, horas, minutos) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, horas || 0, minutos || 0).getTime(); };
  const mezclar = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const visto = p => !!(M()[p.titulo] || {}).vista;
  const descartada = p => !!(M()[p.titulo] || {}).descartada;
  const decir = texto => { if (typeof avisar === "function") avisar(texto); };

  async function api(metodo, ruta, cuerpo, persona) {
    const h = {};
    if (cuerpo) h["Content-Type"] = "application/json";
    if (persona) h["X-Persona"] = persona;
    let r;
    try { r = await fetch(API + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined, cache: "no-store" }); }
    catch (e) { const err = new Error("No hay conexión con el servidor de «Juntos». Revisa tu internet e intenta de nuevo."); err.red = true; throw err; }
    let j = {};
    try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
    if (!r.ok) { const err = new Error(j.error || "El servidor respondió con un error (" + r.status + ")."); err.estado = r.status; throw err; }
    return j;
  }

  // Lo que viaja de cada película: lo justo para mostrarla en el teléfono de la otra persona
  function peliculaParaEnviar(p) {
    const out = { titulo: p.titulo };
    if (p["año"]) out.anio = String(p["año"]);
    if (RE_TMDB.test(String(p.portada || ""))) out.poster = p.portada;
    if (typeof slugPublico === "function") out.ficha = "p/" + slugPublico(p) + ".html";
    if (p.genero) out.genero = String(p.genero).split(/[,/]/)[0].trim();
    if (p.duracion) out.duracion = String(p.duracion);
    if (p.sinopsis) out.sinopsis = String(p.sinopsis).slice(0, 270);
    return out;
  }
  const buscar = titulo => P().find(p => p.titulo === titulo) ||
    P().find(p => String(p.titulo).toLowerCase() === String(titulo).trim().toLowerCase());

  /* ---------- Avisos al teléfono (Web Push) ---------- */
  const desdeB64 = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const puedeAvisar = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied";
  async function suscripcion() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      throw new Error("Este navegador no puede recibir avisos. En iPhone, primero instala la app en tu pantalla de inicio.");
    }
    const permiso = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permiso !== "granted") throw new Error("Sin permiso no te puedo avisar. Puedes darlo en los ajustes del navegador.");
    const reg = await navigator.serviceWorker.ready;
    const { clave } = await api("GET", "/push/clave");
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey) {
      const actual = new Uint8Array(sub.options.applicationServerKey), nueva = desdeB64(clave);
      if (actual.length !== nueva.length || actual.some((x, i) => x !== nueva[i])) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: desdeB64(clave) });
    guardar("juntos_sub", sub.endpoint);
    return sub.toJSON();
  }
  // Si el navegador renovó la suscripción, se avisa al servidor para no perder avisos pendientes
  async function revisarSuscripcion() {
    const antes = leer("juntos_sub", "");
    if (!antes || !("serviceWorker" in navigator) || !("PushManager" in window) || Notification.permission !== "granted") return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub && sub.endpoint !== antes) {
        await api("POST", "/subs/cambiar", { antes, sub: sub.toJSON() });
        guardar("juntos_sub", sub.endpoint);
      }
    } catch (e) { /* se intenta la próxima vez */ }
  }

  /* ---------- Crear y compartir ---------- */
  async function crear(tipo, datos, { conAvisos } = {}) {
    let sub = null;
    if (conAvisos) {
      try { sub = await suscripcion(); }
      catch (e) { decir(e.message + " Lo creo sin avisos."); }
    }
    const nombre = miNombre();
    const r = await api("POST", "/salas", { tipo, datos, nombre, sub });
    recordar(r.id, { tipo, persona: r.persona, rol: "dueno", titulo: tituloDe(r.sala), creada: Date.now() });
    return r;
  }

  function tituloDe(s) {
    const d = s.datos;
    if (s.tipo === "match") return d.titulo || "Elegir película juntos";
    if (s.tipo === "invitacion") return "¿Vienes? «" + d.pelicula.titulo + "»";
    if (s.tipo === "lista") return d.titulo;
    return "Carta sobre «" + d.pelicula.titulo + "»" + (d.para ? " para " + d.para : "");
  }

  function textoParaCompartir(s) {
    const d = s.datos;
    if (s.tipo === "match") return "¿Qué vemos? Entra y desliza: sí o no a cada película. Si coincidimos en una, ¡Match!";
    if (s.tipo === "invitacion") return "¿Vienes a ver «" + d.pelicula.titulo + "» el " + fechaLarga(d.cuando) + "?" + (d.lugar ? " " + d.lugar + "." : "") + " Contesta aquí:";
    if (s.tipo === "lista") return "Hice una lista para llenarla juntos: «" + d.titulo + "». Agrega lo que quieras ver:";
    return "Te escribí una carta sobre «" + d.pelicula.titulo + "». Se abre el " + diaLargo(d.abre) + ".";
  }

  async function compartir(s, enlace) {
    const url = enlace || enlaceDe(s.tipo, s.id);
    const texto = textoParaCompartir(s);
    if (navigator.share) {
      try { await navigator.share({ title: tituloDe(s), text: texto, url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(texto + "\n" + url); decir("Enlace copiado. Pégalo en WhatsApp o donde quieras."); }
    catch (e) { prompt("Copia este enlace y mándalo:", url); }
  }

  /* ---------- La sala abierta dentro de la app (juntos.html en una capa) ---------- */
  let capa = null, focoPrevio = null;
  function abrirSala(id) {
    const s = salas()[id];
    if (!s || !LETRA[s.tipo]) { abrirHub(); return; }
    cerrarSala();
    focoPrevio = document.activeElement;
    capa = document.createElement("div");
    capa.className = "jn-capa";
    capa.setAttribute("role", "dialog");
    capa.setAttribute("aria-modal", "true");
    capa.setAttribute("aria-label", s.titulo || "Juntos");
    capa.innerHTML = '<div class="jn-capa-barra">' +
        '<button type="button" class="jn-capa-cerrar" data-jn-capa="cerrar" aria-label="Cerrar">‹ Volver</button>' +
        '<span class="jn-capa-titulo">' + esc(s.titulo || "Juntos") + '</span>' +
        '<button type="button" class="jn-capa-boton" data-jn-capa="compartir">Mandar enlace</button>' +
      '</div>' +
      '<iframe class="jn-capa-marco" title="' + esc(s.titulo || "Juntos") + '" src="juntos.html#' + LETRA[s.tipo] + "=" + id + '"></iframe>';
    capa.addEventListener("click", async e => {
      const b = e.target.closest("[data-jn-capa]");
      if (!b) return;
      if (b.dataset.jnCapa === "cerrar") cerrarSala();
      else {
        try { const r = await api("GET", "/salas/" + id, null, s.persona); compartir(r.sala); }
        catch (err) { decir(err.message); }
      }
    });
    capa.addEventListener("keydown", e => { if (e.key === "Escape") cerrarSala(); });
    document.body.appendChild(capa);
    document.body.classList.add("jn-capa-abierta");
    capa.querySelector(".jn-capa-cerrar").focus();
  }
  function cerrarSala() {
    if (!capa) return;
    capa.remove();
    capa = null;
    document.body.classList.remove("jn-capa-abierta");
    if (document.getElementById("juntos")) pintarSalas();
    if (focoPrevio && document.contains(focoPrevio)) focoPrevio.focus({ preventScroll: true });
  }

  /* ---------- La ventana «Juntos» ---------- */
  const ICONOS = {
    match: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    invitacion: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M9 15l2 2 4-4"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
    carta: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>'
  };
  const ico = (t, n) => '<svg viewBox="0 0 24 24" width="' + (n || 24) + '" height="' + (n || 24) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONOS[t] || "") + '</svg>';

  function abrirHub(vista, opciones) {
    const ya = document.getElementById("juntos");
    if (!ya) {
      abrirVentanaSimple("juntos", "Juntos", '<div class="jn-cuerpo"></div>');
      const caja = document.querySelector("#juntos .ayuda-caja");
      caja.classList.add("jn-ventana");
      caja.addEventListener("click", alClic);
      caja.addEventListener("change", alCambiar);
    }
    pintarVista(vista || "inicio", opciones || {});
  }
  const cuerpo = () => document.querySelector("#juntos .jn-cuerpo");
  let opcionesVista = {};

  function pintarVista(vista, opciones) {
    opcionesVista = opciones || {};
    const c = cuerpo();
    if (!c) return;
    if (vista === "inicio") {
      c.innerHTML = '<p class="meta jn-intro">Para elegir y ver películas con alguien más. Quien recibe el enlace no necesita cuenta ni la app.</p>' +
        '<div class="jn-grid">' +
          tarjeta("match", "Elegir juntos", "Cada quien desliza en su teléfono. Si coinciden: ¡Match!") +
          tarjeta("invitacion", "¿Vienes?", "Invita a ver una película un día y hora. Te dicen si van.") +
          tarjeta("lista", "Lista compartida", "Una lista que todos llenan y se actualiza sola.") +
          tarjeta("carta", "Carta a un amigo", "Con la película. Se abre el día que elijas.") +
        '</div>' +
        '<h4>Lo que tienes abierto</h4><ul class="jn-salas" aria-live="polite"></ul>' +
        '<p class="meta jn-pareja"><button type="button" class="jn-enlace" data-jn="pareja">Votar en este mismo teléfono, por turnos</button></p>';
      pintarSalas();
      return;
    }
    const formas = { match: formaMatch, invitacion: formaInvitacion, lista: formaLista, carta: formaCarta };
    if (formas[vista]) {
      c.innerHTML = '<button type="button" class="jn-volver" data-jn="volver">‹ Juntos</button>' + formas[vista](opciones) +
        '<p class="jn-error" role="alert" hidden></p>';
      const primero = c.querySelector("select, input:not([type=radio]):not([type=checkbox]), textarea");
      if (primero) primero.focus({ preventScroll: true });
    }
    if (vista === "listo") pintarListo(opciones);
  }

  function tarjeta(tipo, titulo, sub) {
    return '<button type="button" class="jn-tarjeta ' + tipo + '" data-jn="' + tipo + '">' +
      '<span class="jn-ico">' + ico(tipo) + '</span><strong>' + titulo + '</strong><span class="jn-sub">' + sub + '</span></button>';
  }

  const campoNombre = (etiqueta) => '<label class="campo">' + (etiqueta || "Tu nombre (así te verán)") + '<input id="jnNombre" maxlength="40" autocomplete="given-name" value="' + esc(miNombre()) + '"></label>';
  const casillaAvisos = texto => puedeAvisar()
    ? '<label class="jn-check"><input type="checkbox" id="jnAvisar" checked> ' + texto + '</label>' : "";

  // --- Match ---
  function candidatas(origen) {
    if (origen === "oraculo" && opcionesVista.peliculas) return opcionesVista.peliculas.slice(0, 12);
    const libres = P().filter(p => !visto(p) && !descartada(p));
    const pendientes = typeof pendientesNoVistas === "function" ? pendientesNoVistas() : libres.filter(p => (M()[p.titulo] || {}).pendiente);
    const base = origen === "pendientes" ? mezclar(pendientes) : [];
    const resto = mezclar(libres.filter(p => !base.includes(p)));
    const conPortada = (a, b) => (RE_TMDB.test(String(b.portada || "")) ? 1 : 0) - (RE_TMDB.test(String(a.portada || "")) ? 1 : 0);
    return base.concat(resto.sort(conPortada)).slice(0, 12);
  }
  function formaMatch(op) {
    const pend = typeof pendientesNoVistas === "function" ? pendientesNoVistas().length : 0;
    const delOraculo = op.peliculas && op.peliculas.length >= 2;
    const radio = (v, texto, activo) => '<label class="jn-radio"><input type="radio" name="jnOrigen" value="' + v + '"' + (activo ? " checked" : "") + '> ' + texto + '</label>';
    return '<h4>' + ico("match", 20) + ' Elegir juntos</h4>' +
      '<p class="meta">Se arma una baraja de hasta 12 películas. Tú y la otra persona votan cada quien en su teléfono, sin verse los votos. Solo se ve en lo que coinciden.</p>' +
      '<fieldset class="jn-opciones"><legend>¿De dónde salen las películas?</legend>' +
        (delOraculo ? radio("oraculo", "Las que te propuso el Oráculo (" + Math.min(12, op.peliculas.length) + ")", true) : "") +
        radio("pendientes", "Primero mis pendientes" + (pend ? " (" + pend + ")" : ""), !delOraculo && pend >= 4) +
        radio("todas", "Cualquiera que no haya visto", !delOraculo && pend < 4) +
      '</fieldset>' + campoNombre() + casillaAvisos("Avísame cuando haya match") +
      '<div class="jn-acciones"><button type="button" class="pildora destacado" data-jn="crearMatch">Crear y mandar enlace</button></div>';
  }

  // --- Invitación ---
  function opcionesPeliculas(elegida, primero) {
    const m = M();
    const arriba = P().filter(p => primero(p, m[p.titulo] || {}));
    const resto = P().filter(p => !arriba.includes(p)).sort((a, b) => String(a.titulo).localeCompare(String(b.titulo), "es"));
    const op = p => '<option' + (p.titulo === elegida ? " selected" : "") + '>' + esc(p.titulo) + '</option>';
    return (arriba.length ? '<optgroup label="Sugeridas">' + arriba.map(op).join("") + '</optgroup>' : "") + '<optgroup label="Todo el catálogo">' + resto.map(op).join("") + '</optgroup>';
  }
  function formaInvitacion(op) {
    const elegida = op.titulo || "";
    const m = M()[elegida] || {};
    const dia = m.conFecha && m.conFecha >= hoyLocalISO() ? m.conFecha : hoyLocalISO();
    return '<h4>' + ico("invitacion", 20) + ' ¿Vienes?</h4>' +
      '<p class="meta">Manda una invitación con día y hora. Cada quien contesta «sí», «no» o «tal vez» desde el enlace.</p>' +
      '<label class="campo">Película<select id="jnPeli">' + opcionesPeliculas(elegida, (p, x) => x.conAlguien || x.pendiente) + '</select></label>' +
      '<div class="jn-dos"><label class="campo">Día<input type="date" id="jnDia" min="' + hoyLocalISO() + '" value="' + dia + '"></label>' +
      '<label class="campo">Hora<input type="time" id="jnHora" value="20:00"></label></div>' +
      '<label class="campo">¿Dónde? (opcional)<input id="jnLugar" maxlength="120" placeholder="En mi casa"></label>' +
      '<label class="campo">Mensaje (opcional)<textarea id="jnMensaje" rows="2" maxlength="500" placeholder="Hay palomitas"></textarea></label>' +
      campoNombre() + casillaAvisos("Avísame cuando contesten") +
      '<div class="jn-acciones"><button type="button" class="pildora destacado" data-jn="crearInvitacion">Crear invitación</button></div>';
  }

  // --- Lista ---
  function formaLista() {
    const pend = typeof pendientesNoVistas === "function" ? pendientesNoVistas().length : 0;
    return '<h4>' + ico("lista", 20) + ' Lista compartida</h4>' +
      '<p class="meta">Una lista que todos pueden llenar y marcar como vista. Lo que agregue cualquiera aparece para todos.</p>' +
      '<label class="campo">Nombre de la lista<input id="jnTitulo" maxlength="80" value="Para ver juntos"></label>' +
      (pend ? '<label class="jn-check"><input type="checkbox" id="jnConPendientes" checked> Empezar con mis pendientes (' + Math.min(pend, 100) + ')</label>' : "") +
      campoNombre() +
      '<div class="jn-acciones"><button type="button" class="pildora destacado" data-jn="crearLista">Crear lista</button></div>';
  }

  // --- Carta a un amigo ---
  function formaCarta(op) {
    return '<h4>' + ico("carta", 20) + ' Carta a un amigo</h4>' +
      '<p class="meta">Le llega con la película. Antes del día que elijas solo ve el sobre cerrado (y puede pedir que le avise).</p>' +
      '<label class="campo">Película<select id="jnPeli">' + opcionesPeliculas(op.titulo || "", (p, x) => x.vista) + '</select></label>' +
      '<label class="campo">Para<input id="jnPara" maxlength="40" placeholder="Nombre de tu amigo"></label>' +
      '<label class="campo">Tu carta<textarea id="jnTexto" rows="5" maxlength="4000" placeholder="¿Por qué quieres que la vea? ¿Qué sentiste tú?"></textarea></label>' +
      '<label class="campo">Se abre<select id="jnAbre"><option value="0">Hoy mismo</option><option value="7">En una semana</option><option value="30" selected>En un mes</option>' +
        '<option value="182">En 6 meses</option><option value="365">En un año</option><option value="dia">Elegir el día…</option></select></label>' +
      '<label class="campo" id="jnAbreDiaCampo" hidden>Día<input type="date" id="jnAbreDia" min="' + hoyLocalISO() + '"></label>' +
      campoNombre("Firma") +
      '<div class="jn-acciones"><button type="button" class="pildora destacado" data-jn="crearCarta">Guardar y mandar</button></div>';
  }

  function pintarListo({ id, sala }) {
    const c = cuerpo();
    if (!c) return;
    const url = enlaceDe(sala.tipo, id);
    const sub = sala.tipo === "carta"
      ? "Manda el enlace a " + (sala.datos.para || "tu amigo") + (sala.abierta ? ". La puede abrir desde hoy." : ". Antes del " + diaLargo(sala.datos.abre) + " solo verá el sobre cerrado.")
      : {
        match: "Manda el enlace a la otra persona y empieza a votar tú también.",
        invitacion: "Manda el enlace a quien quieras invitar. Te aviso cuando contesten.",
        lista: "Manda el enlace a quien quieras. Lo que agreguen aparece para todos."
      }[sala.tipo];
    c.innerHTML = '<div class="jn-listo"><span class="jn-ico grande ' + sala.tipo + '">' + ico(sala.tipo, 30) + '</span>' +
      '<p class="jn-listo-titulo">¡Listo!</p><p class="meta">' + esc(sub) + '</p>' +
      '<label class="campo">Enlace<input class="jn-url" readonly value="' + esc(url) + '"></label>' +
      '<div class="jn-acciones"><button type="button" class="pildora destacado" data-jn="compartir" data-id="' + esc(id) + '">Mandar enlace</button>' +
      '<button type="button" class="pildora" data-jn="abrir" data-id="' + esc(id) + '">' + (sala.tipo === "match" ? "Empezar a votar" : "Ver cómo se ve") + '</button></div>' +
      '<p><button type="button" class="jn-enlace" data-jn="volver">Volver a Juntos</button></p></div>';
    c.querySelector("[data-jn=compartir]").focus();
  }

  /* ---------- Lo que tienes abierto ---------- */
  const salasCache = {};
  function pintarSalas() {
    const ul = document.querySelector("#juntos .jn-salas");
    if (!ul) return;
    const todas = Object.entries(salas()).filter(([, s]) => LETRA[s.tipo])
      .sort((a, b) => (b[1].creada || b[1].visto || 0) - (a[1].creada || a[1].visto || 0)).slice(0, 15);
    if (!todas.length) { ul.innerHTML = '<li class="jn-vacio">Aún no tienes nada abierto. Empieza con una de las opciones de arriba.</li>'; return; }
    ul.innerHTML = todas.map(([id, s]) => '<li data-id="' + esc(id) + '">' +
      '<span class="jn-ico ' + s.tipo + '">' + ico(s.tipo, 20) + '</span>' +
      '<div class="jn-sala-texto"><b>' + esc(s.titulo || "Juntos") + '</b><span class="jn-estado">' + esc(salasCache[id] || (s.rol === "dueno" ? "Tú lo creaste" : "Te invitaron")) + '</span></div>' +
      '<div class="jn-sala-botones"><button type="button" class="pildora" data-jn="abrir" data-id="' + esc(id) + '">Abrir</button>' +
      '<button type="button" class="jn-mas" data-jn="borrar" data-id="' + esc(id) + '" aria-label="' + (s.rol === "dueno" ? "Borrar" : "Quitar") + ' «' + esc(s.titulo || "") + '»">×</button></div></li>').join("");
    todas.forEach(([id, s]) => api("GET", "/salas/" + id, null, s.persona).then(r => {
      salasCache[id] = estadoDe(r.sala);
      recordar(id, { titulo: tituloDe(r.sala) });
      const li = ul.querySelector('li[data-id="' + id + '"] .jn-estado');
      if (li) li.textContent = salasCache[id];
    }).catch(e => {
      if (e.estado === 404) { olvidar(id); const li = ul.querySelector('li[data-id="' + id + '"]'); if (li) li.remove(); }
    }));
  }

  function estadoDe(s) {
    const otros = s.personas.filter(p => !p.yo);
    if (s.tipo === "match") {
      const n = (s.matches || []).length;
      if (n) return n === 1 ? "¡1 match! «" + s.datos.peliculas[s.matches[0]].titulo + "»" : "¡" + n + " matches!";
      return otros.length ? otros.map(p => (p.nombre || "Alguien") + " votó " + p.votadas + " de " + s.datos.peliculas.length).join(" · ") : "Nadie ha abierto el enlace";
    }
    if (s.tipo === "invitacion") {
      const r = { si: 0, talvez: 0, no: 0 };
      s.personas.forEach(p => { if (p.respuesta && p.rol !== "dueno") r[p.respuesta]++; });
      const partes = [r.si ? r.si + (r.si === 1 ? " va" : " van") : "", r.talvez ? r.talvez + " tal vez" : "", r.no ? r.no + " no" : ""].filter(Boolean);
      return fechaCorta(s.datos.cuando) + " · " + (partes.length ? partes.join(" · ") : "Sin respuestas aún");
    }
    if (s.tipo === "lista") {
      const el = s.elementos || [];
      return el.length + (el.length === 1 ? " película" : " películas") + (el.filter(x => x.vista).length ? " · " + el.filter(x => x.vista).length + " vistas" : "");
    }
    return s.abierta ? "Ya se puede abrir" : "Se abre el " + diaLargo(s.datos.abre);
  }

  /* ---------- Clics de la ventana ---------- */
  function mostrarError(texto) {
    const p = document.querySelector("#juntos .jn-error");
    if (p) { p.textContent = texto; p.hidden = false; } else decir(texto);
  }
  function guardarNombre() {
    const i = document.getElementById("jnNombre");
    if (i && i.value.trim()) guardar("juntos_nombre", i.value.trim().slice(0, 40));
  }
  const conAvisos = () => { const c = document.getElementById("jnAvisar"); return !!(c && c.checked); };
  let creando = false;

  async function alClic(e) {
    const b = e.target.closest("[data-jn]");
    if (!b || b.disabled) return;
    const a = b.dataset.jn;
    if (["match", "invitacion", "lista", "carta"].includes(a)) { pintarVista(a, {}); return; }
    if (a === "volver") { pintarVista("inicio"); return; }
    if (a === "pareja") { document.getElementById("juntos").remove(); if (typeof abrirVotacionPareja === "function") abrirVotacionPareja(); return; }
    if (a === "abrir") { abrirSala(b.dataset.id); return; }
    if (a === "compartir") {
      const s = salas()[b.dataset.id];
      try { const r = await api("GET", "/salas/" + b.dataset.id, null, s && s.persona); compartir(r.sala); }
      catch (err) { decir(err.message); }
      return;
    }
    if (a === "borrar") { borrar(b.dataset.id); return; }
    if (!a.startsWith("crear") || creando) return;
    creando = true;
    b.disabled = true;
    const textoBoton = b.textContent;
    b.textContent = "Creando…";
    guardarNombre();
    try {
      const r = await (a === "crearMatch" ? crearMatch() : a === "crearInvitacion" ? crearInvitacion() : a === "crearLista" ? crearLista() : crearCarta());
      if (r) pintarVista("listo", { id: r.id, sala: r.sala });
    } catch (err) {
      mostrarError(err.message);
    } finally {
      creando = false;
      if (document.contains(b)) { b.disabled = false; b.textContent = textoBoton; }
    }
  }

  function alCambiar(e) {
    if (e.target.id === "jnAbre") {
      const campo = document.getElementById("jnAbreDiaCampo");
      campo.hidden = e.target.value !== "dia";
      if (!campo.hidden) document.getElementById("jnAbreDia").focus();
    }
  }

  async function crearMatch() {
    const origen = (document.querySelector("input[name=jnOrigen]:checked") || {}).value || "todas";
    const lista = candidatas(origen);
    if (lista.length < 2) throw new Error("Hacen falta al menos 2 películas que no hayas visto.");
    return crear("match", { peliculas: lista.map(peliculaParaEnviar) }, { conAvisos: conAvisos() });
  }

  async function crearInvitacion() {
    const p = buscar(document.getElementById("jnPeli").value);
    const dia = document.getElementById("jnDia").value;
    const [hh, mm] = (document.getElementById("jnHora").value || "20:00").split(":").map(Number);
    if (!p) throw new Error("Elige una película.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("Elige el día.");
    const cuando = msDe(dia, hh, mm);
    if (cuando < Date.now() - 3600000) throw new Error("Ese día y hora ya pasaron. Elige otro.");
    const r = await crear("invitacion", {
      pelicula: peliculaParaEnviar(p), cuando,
      cuandoTexto: fechaLarga(cuando),
      lugar: document.getElementById("jnLugar").value, mensaje: document.getElementById("jnMensaje").value
    }, { conAvisos: conAvisos() });
    // También queda como plan en la app (con su recordatorio de siempre)
    if (typeof cambiarEstado === "function") {
      const m = M()[p.titulo] || {};
      cambiarEstado(p.titulo, { pendiente: true, vista: false, conAlguien: true, conAlguienDesde: m.conAlguienDesde || hoyLocalISO(), conFecha: dia });
      if (typeof refrescarTodo === "function") refrescarTodo();
    }
    return r;
  }

  async function crearLista() {
    const usar = document.getElementById("jnConPendientes");
    const pend = usar && usar.checked && typeof pendientesNoVistas === "function" ? pendientesNoVistas().slice(0, 100) : [];
    return crear("lista", { titulo: document.getElementById("jnTitulo").value, peliculas: pend.map(peliculaParaEnviar) });
  }

  async function crearCarta() {
    const p = buscar(document.getElementById("jnPeli").value);
    const texto = document.getElementById("jnTexto").value.trim();
    if (!p) throw new Error("Elige una película.");
    if (!texto) throw new Error("Escribe la carta antes de mandarla.");
    const op = document.getElementById("jnAbre").value;
    let dia;
    if (op === "dia") {
      dia = document.getElementById("jnAbreDia").value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("Elige el día en que se abre.");
    } else { const d = new Date(); d.setDate(d.getDate() + Number(op)); dia = isoLocal(d); }
    const hoy = dia <= hoyLocalISO();
    const abre = hoy ? Date.now() - 60000 : msDe(dia, 0, 0);
    return crear("carta", {
      pelicula: peliculaParaEnviar(p), texto, para: document.getElementById("jnPara").value, de: miNombre(),
      abre, avisarEn: hoy ? abre : msDe(dia, 10, 0)
    });
  }

  async function borrar(id) {
    const s = salas()[id];
    if (!s) return;
    const dueno = s.rol === "dueno";
    if (!confirm(dueno ? "¿Borrar «" + (s.titulo || "esto") + "»? El enlace dejará de funcionar para todos." : "¿Quitar «" + (s.titulo || "esto") + "» de tu lista? Tus respuestas se borran.")) return;
    try { await api("DELETE", dueno ? "/salas/" + id : "/salas/" + id + "/yo", null, s.persona); }
    catch (e) { if (e.estado !== 404 && e.estado !== 403) { decir(e.message); return; } }
    olvidar(id);
    pintarSalas();
    decir(dueno ? "Borrado. El enlace ya no funciona." : "Quitado.");
  }

  /* ---------- Para juntos.html dentro de la app ---------- */
  function hacerPlan(titulo, quien) {
    const p = buscar(titulo);
    if (!p || typeof cambiarEstado !== "function") { decir("No encontré «" + titulo + "» en tu catálogo."); return; }
    const m = M()[p.titulo] || {};
    const cambios = { pendiente: true, vista: false, conAlguien: true, conAlguienDesde: m.conAlguienDesde || hoyLocalISO() };
    if (quien) cambios.conQuien = quien;
    cambiarEstado(p.titulo, cambios);
    if (typeof refrescarTodo === "function") refrescarTodo();
    decir("Listo: «" + p.titulo + "» quedó como plan" + (quien ? " con " + quien : "") + ".");
  }

  /* ---------- Cartas del Buzón con aviso real ---------- */
  async function avisoCarta(titulo, diaISO, meses) {
    const sub = await suscripcion();
    const r = await api("POST", "/salas", {
      tipo: "aviso", sub,
      datos: { cuando: msDe(diaISO, 10, 0), titulo: "Tienes una carta", cuerpo: "Hace " + (meses === 12 ? "un año" : meses + " meses") + " te escribiste sobre «" + titulo + "». Ábrela en el Buzón.", accion: "buzon", ver: titulo }
    });
    recordar(r.id, { tipo: "aviso", persona: r.persona, rol: "dueno", titulo: "Aviso de la carta de «" + titulo + "»", creada: Date.now() });
    const marcas = M();
    if (marcas[titulo] && marcas[titulo].carta) {
      marcas[titulo] = Object.assign({}, marcas[titulo], { carta: Object.assign({}, marcas[titulo].carta, { aviso: r.id }) });
      if (typeof programarGuardado === "function") programarGuardado();
    }
    return r;
  }

  // Tocar un aviso de «Juntos» (sw.js manda accion "juntos" y ver "tipo:id")
  function abrirDesdeAviso(ver) {
    const id = String(ver || "").split(":")[1];
    if (id && salas()[id]) abrirSala(id); else abrirHub();
  }

  window.Juntos = {
    abrir: abrirHub,
    nuevoMatch: peliculas => abrirHub("match", { peliculas }),
    invitar: titulo => abrirHub("invitacion", { titulo }),
    cartaAmigo: titulo => abrirHub("carta", { titulo }),
    abrirSala, abrirDesdeAviso, compartir, suscripcion, puedeAvisar, avisoCarta, hacerPlan,
    catalogo: () => P(),
    peliculaDe: titulo => { const p = buscar(titulo); return p ? peliculaParaEnviar(p) : null; },
    api
  };
  // Entrada: Configuración → «Con alguien» (y Herramientas, que lista esos mismos botones)
  const boton = document.getElementById("juntosBtn");
  if (boton) boton.addEventListener("click", () => abrirHub());
  setTimeout(revisarSuscripcion, 5000);
  if (window.Nucleo) Nucleo.registrar("juntos", { version: "1.0", emite: [], escucha: [] });
})();
