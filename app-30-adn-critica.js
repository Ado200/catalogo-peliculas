/* ===== Fase 3 · Módulo «adn-critica»: tu ADN cinéfilo y Estela crítica =====
   - ADN cinéfilo: una gráfica de radar con seis rasgos (emoción, adrenalina, risa, miedo, imaginación y
     realidad), comparada con hace un mes, y lo que te define: dirección favorita, década, cine del mundo
     y duración. Se abre desde Yo y lee del cerebro de gustos (app-29).
   - Estela crítica: después de ver algo, tres preguntas (estrellas, cómo te dejó y qué fue lo mejor)
     y Estela escribe tu reseña. La puedes editar antes de guardarla como tu nota.
   Las dos usan la hoja oscura del Oráculo (estilos-oraculo.css) más estilos-cerebro.css. ===== */
(function () {
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []) || [];
  const M = () => (window.Nucleo ? Nucleo.datos.marcas() : {}) || {};
  const marca = t => M()[t] || {};
  const escH = s => (typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : new Date().toISOString().slice(0, 10));
  const isoMenos = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const fechaVista = m => (typeof fechaVistaDe === "function" ? fechaVistaDe(m) : m.vistaDesde) || "";
  const unir = arr => arr.length <= 1 ? (arr[0] || "") : arr.slice(0, -1).join(", ") + " y " + arr[arr.length - 1];
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  /* ---------- Hoja compartida (misma piel que el Oráculo) ---------- */
  function crearHoja(id, marcaTexto) {
    let el = document.getElementById(id);
    if (el) return el;
    el = document.createElement("div");
    el.id = id;
    el.className = "or cb";
    el.hidden = true;
    el.innerHTML =
      '<div class="or-fondo" data-cb="cerrar"></div>' +
      '<div class="or-hoja" role="dialog" aria-modal="true" aria-labelledby="' + id + 'Titulo">' +
        '<div class="or-cabeza">' +
          '<button type="button" class="or-atras" data-cb="atras" aria-label="Volver" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
          '<p class="or-marca">' + marcaTexto + '</p>' +
          '<button type="button" class="or-cerrar" data-cb="cerrar" aria-label="Cerrar">×</button>' +
        '</div>' +
        '<div class="or-cuerpo" id="' + id + 'Cuerpo"></div>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.stopPropagation(); cerrarHoja(el); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll('button:not([disabled]):not([hidden]), textarea, [tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return el;
  }
  const focoPrevio = new WeakMap();
  function abrirHoja(el) {
    if (el.hidden) focoPrevio.set(el, document.activeElement);
    el.hidden = false;
    document.body.classList.add("oraculo-abierto");
    requestAnimationFrame(() => el.classList.add("abierto"));
  }
  function cerrarHoja(el) {
    el.classList.remove("abierto");
    setTimeout(() => {
      el.hidden = true;
      if (!document.querySelector(".or.abierto")) document.body.classList.remove("oraculo-abierto");
    }, 220);
    const previo = focoPrevio.get(el);
    const modal = document.getElementById("modal");
    if (previo && previo.focus && document.contains(previo) && !(modal && modal.classList.contains("abierto") && !modal.contains(previo))) previo.focus({ preventScroll: true });
  }
  const enfocarTitulo = el => { const t = el.querySelector(".or-titulo"); if (t) t.focus({ preventScroll: true }); };

  /* =================== ADN cinéfilo =================== */
  const EJES = [
    { id: "emocion", nombre: "Emoción", re: /drama|romance|rom[aá]ntic/i, lema: "Lo tuyo es la emoción" },
    { id: "adrenalina", nombre: "Adrenalina", re: /acci[oó]n|aventura|thriller|suspense|crimen|b[eé]lic|guerra|western/i, lema: "Lo tuyo es la adrenalina" },
    { id: "risa", nombre: "Risa", re: /comedia|animaci|familia/i, lema: "Lo tuyo es reír" },
    { id: "miedo", nombre: "Miedo", re: /terror|horror|misterio/i, lema: "Lo tuyo es el escalofrío" },
    { id: "imaginacion", nombre: "Imaginación", re: /ciencia ficci|fantas/i, lema: "Lo tuyo es imaginar otros mundos" },
    { id: "realidad", nombre: "Realidad", re: /document|histor|biogr|m[uú]sica|musical/i, lema: "Lo tuyo es lo real" }
  ];

  function adn(hastaIso) {
    const vistas = [];
    P().forEach(p => {
      const m = marca(p.titulo);
      if (!m.vista) return;
      if (hastaIso) { const f = fechaVista(m); if (!f || f > hastaIso) return; }
      vistas.push({ p, m });
    });
    if (vistas.length < 3) return null;
    const datos = EJES.map(e => {
      const de = vistas.filter(x => e.re.test(String(x.p.genero || "")));
      const notas = de.map(x => Number(x.m.estrellas) || 0).filter(Boolean);
      return { e, n: de.length, prom: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0 };
    });
    const maxN = Math.max(1, ...datos.map(d => d.n));
    const ejes = datos.map(d => {
      const frecuencia = d.n / maxN;
      const gusto = d.prom ? (d.prom - 1) / 4 : frecuencia * .6;
      return { id: d.e.id, nombre: d.e.nombre, lema: d.e.lema, valor: d.n ? Math.round(100 * (.5 * frecuencia + .5 * gusto)) : 0, n: d.n, prom: d.prom };
    });
    return { ejes, vistas: vistas.length, calificadas: vistas.filter(x => x.m.estrellas).length, lista: vistas };
  }

  function radar(actual, antes) {
    const C = 150, R = 100, n = actual.length;
    const punto = (i, v) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n;
      return [C + Math.cos(a) * R * v / 100, C + Math.sin(a) * R * v / 100];
    };
    const poli = vals => vals.map((v, i) => punto(i, Math.max(4, v)).map(x => x.toFixed(1)).join(",")).join(" ");
    let svg = '<svg class="adn-svg" viewBox="-40 0 380 300" role="img" aria-labelledby="adnDesc">' +
      '<desc id="adnDesc">' + actual.map(e => e.nombre + " " + e.valor).join(", ") + '</desc>';
    [25, 50, 75, 100].forEach(r => { svg += '<polygon class="adn-anillo" points="' + poli(actual.map(() => r)) + '"/>'; });
    actual.forEach((e, i) => {
      const [x, y] = punto(i, 100);
      svg += '<line class="adn-eje" x1="' + C + '" y1="' + C + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      const [lx, ly] = punto(i, 124);
      const ancla = Math.abs(lx - C) < 6 ? "middle" : lx > C ? "start" : "end";
      svg += '<text class="adn-etiqueta" x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="' + ancla + '">' + escH(e.nombre) + '</text>';
    });
    if (antes) svg += '<polygon class="adn-antes" points="' + poli(antes.map(e => e.valor)) + '"/>';
    svg += '<polygon class="adn-hoy" points="' + poli(actual.map(e => e.valor)) + '"/>';
    actual.forEach((e, i) => { const [x, y] = punto(i, Math.max(4, e.valor)); svg += '<circle class="adn-punto" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5"/>'; });
    return svg + '</svg>';
  }

  function duracion(min) {
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
  }

  function rasgosTexto(d) {
    const out = [];
    const mod = window.Cerebro ? Cerebro.modelo() : null;
    const mejor = tipo => {
      if (!mod) return null;
      let m = null;
      Object.keys(mod.perfil).forEach(k => {
        if (!k.startsWith(tipo + "|")) return;
        const info = mod.perfil[k];
        if (info.n >= 2 && info.valor > 0 && (!m || info.valor * Math.sqrt(info.n) > m.valor * Math.sqrt(m.n))) m = Object.assign({ nombre: k.slice(tipo.length + 1) }, info);
      });
      return m;
    };
    const dir = mejor("director");
    if (dir) out.push(["Dirección favorita", dir.nombre + " · " + dir.n + " vistas"]);
    const act = mejor("actor");
    if (act) out.push(["En el reparto", act.nombre + " te gusta en " + act.n + " títulos"]);
    const dec = mejor("decada");
    if (dec) out.push(["Tu década", "Los " + (Number(dec.nombre) >= 2000 ? dec.nombre : dec.nombre.slice(2))]);
    const eeuu = /estados unidos|ee\.?\s?uu|usa|united states/i;
    const conPais = d.lista.filter(x => String(x.p.pais || "").trim());
    if (conPais.length >= 3) {
      const fuera = conPais.filter(x => !eeuu.test(String(x.p.pais))).length;
      const paises = new Set();
      conPais.forEach(x => (typeof paisesDe === "function" ? paisesDe(x.p) : String(x.p.pais).split(/[,\/]/)).forEach(c => paises.add(String(c).trim())));
      out.push(["Cine del mundo", Math.round(100 * fuera / conPais.length) + " % de lo que ves no es de Estados Unidos · " + paises.size + (paises.size === 1 ? " país" : " países")]);
    }
    if (mod && mod.durFavorita) out.push(["Duración", "Tus favoritas duran unas " + duracion(mod.durFavorita)]);
    if (mod && mod.calificadas >= 3) out.push(["Al calificar", "Das " + mod.media.toFixed(1).replace(".", ",") + " ★ en promedio"]);
    return out;
  }

  let hojaAdn = null;
  function abrirAdn() {
    hojaAdn = crearHoja("adnCinefilo", "ADN cinéfilo");
    const cuerpo = hojaAdn.querySelector(".or-cuerpo");
    const d = adn();
    if (!d) {
      cuerpo.innerHTML = '<h2 class="or-titulo" id="adnCinefiloTitulo" tabindex="-1">Tu ADN cinéfilo</h2>' +
        '<p class="or-sub">Marca al menos 3 títulos como vistos (y califícalos) para descubrir tu ADN.</p>';
      abrirHoja(hojaAdn); enfocarTitulo(hojaAdn);
      return;
    }
    const antesD = adn(isoMenos(30));
    const antes = antesD && antesD.vistas < d.vistas ? antesD.ejes : null;
    const top = d.ejes.slice().sort((a, b) => b.valor - a.valor)[0];
    let cambio = "";
    if (antes) {
      const dif = d.ejes.map((e, i) => ({ e, dif: e.valor - antes[i].valor })).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))[0];
      if (dif && Math.abs(dif.dif) >= 5) cambio = "Este mes " + (dif.dif > 0 ? "subió" : "bajó") + " " + dif.e.nombre.toLowerCase() + " (" + (dif.dif > 0 ? "+" : "") + dif.dif + ").";
    }
    const recs = window.Cerebro ? Cerebro.recomendaciones(3) : [];
    cuerpo.innerHTML =
      '<h2 class="or-titulo" id="adnCinefiloTitulo" tabindex="-1">' + escH(top.lema) + '</h2>' +
      '<p class="or-sub">Según ' + d.vistas + ' vistas y ' + d.calificadas + (d.calificadas === 1 ? ' calificación' : ' calificaciones') + '.' + (cambio ? ' ' + escH(cambio) : '') + '</p>' +
      '<figure class="adn-radar">' + radar(d.ejes, antes) +
        '<figcaption class="adn-leyenda"><span><i class="adn-l-hoy"></i>Hoy</span>' + (antes ? '<span><i class="adn-l-antes"></i>Hace un mes</span>' : '') + '</figcaption>' +
      '</figure>' +
      '<ul class="adn-valores">' + d.ejes.map(e => '<li><span>' + escH(e.nombre) + '</span><b>' + e.valor + '</b></li>').join("") + '</ul>' +
      '<p class="or-sub-chico">Lo que te define</p>' +
      '<dl class="adn-rasgos">' + rasgosTexto(d).map(([k, v]) => '<div><dt>' + escH(k) + '</dt><dd>' + escH(v) + '</dd></div>').join("") + '</dl>' +
      (recs.length ? '<p class="or-sub-chico">Va contigo y aún no la ves</p><ul class="adn-recs">' + recs.map(r =>
        '<li><button type="button" class="adn-rec" data-cb="abrir" data-titulo="' + escH(r.p.titulo) + '"><b>' + r.pct + ' %</b><span>' + escH(r.p.titulo) + '</span></button></li>').join("") + '</ul>' : '');
    abrirHoja(hojaAdn);
    enfocarTitulo(hojaAdn);
  }

  /* =================== Estela crítica =================== */
  const SENSACIONES = [
    ["movio", "😢 Me movió", "me movió"], ["divirtio", "😂 Me divirtió", "me divirtió"], ["penso", "🤔 Me hizo pensar", "me hizo pensar"],
    ["tension", "😬 Me tuvo al filo", "me tuvo al filo del asiento"], ["miedo", "😱 Me dio miedo", "me dio miedo"],
    ["ganas", "✨ Me dejó con ganas de más", "me dejó con ganas de más"], ["aburrio", "🥱 Se me hizo lenta", "se me hizo lenta"]
  ];
  const MEJOR = [
    ["historia", "La historia", "la historia"], ["actuaciones", "Las actuaciones", "las actuaciones"], ["musica", "La música", "la música"],
    ["fotografia", "La fotografía", "la fotografía"], ["final", "El final", "el final"], ["dialogos", "Los diálogos", "los diálogos"], ["efectos", "Los efectos", "los efectos"]
  ];
  const APERTURA = { 5: "Una joya.", 4: "Muy buena.", 3: "Está bien.", 2: "No me convenció.", 1: "No era para mí." };
  const PALABRA = { 1: "No era para mí", 2: "No me convenció", 3: "Está bien", 4: "Muy buena", 5: "Una joya" };

  function pendientes() {
    const desde = isoMenos(3);
    return P().filter(p => {
      const m = marca(p.titulo);
      if (!m.vista || (m.nota && String(m.nota).trim())) return false;
      const f = fechaVista(m);
      return f && f >= desde;
    }).sort((a, b) => fechaVista(marca(b.titulo)).localeCompare(fechaVista(marca(a.titulo))));
  }

  function redactar(e) {
    const sens = SENSACIONES.filter(s => e.sens.has(s[0])).map(s => s[2]);
    const mej = MEJOR.filter(s => e.mejor.has(s[0])).map(s => s[2]);
    return [
      e.estrellas ? APERTURA[e.estrellas] : "",
      sens.length ? cap(unir(sens)) + "." : "",
      mej.length ? "Lo mejor: " + unir(mej) + "." : "",
      e.momento.trim() ? "Me quedo con: «" + e.momento.trim().replace(/[«»"]/g, "") + "»." : ""
    ].filter(Boolean).join(" ");
  }

  let hojaCr = null, ec = null;
  function abrirCritica(titulo) {
    const p = P().find(x => x.titulo === titulo);
    if (!p) return;
    hojaCr = crearHoja("estelaCritica", '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>Estela crítica');
    const m = marca(titulo);
    ec = { p, paso: 1, estrellas: Number(m.estrellas) || 0, sens: new Set(), mejor: new Set(), momento: "", texto: "" };
    pintarCritica();
    abrirHoja(hojaCr);
    enfocarTitulo(hojaCr);
  }

  function chips(lista, set, grupo) {
    return '<div class="or-chips cb-chips" role="group" aria-label="' + grupo + '">' + lista.map(([id, txt]) =>
      '<button type="button" class="or-chip" data-cb="chip" data-grupo="' + grupo + '" data-valor="' + id + '" aria-pressed="' + set.has(id) + '">' + txt + '</button>').join("") + '</div>';
  }

  function pintarCritica() {
    const cuerpo = hojaCr.querySelector(".or-cuerpo");
    const t = escH(ec.p.titulo);
    hojaCr.querySelector(".or-atras").hidden = ec.paso === 1;
    const pasos = '<ol class="or-pasos cb-pasos" aria-hidden="true">' + [1, 2, 3, 4].map(i => '<li class="' + (i < ec.paso ? "hecho" : i === ec.paso ? "actual" : "") + '"></li>').join("") + '</ol>';
    let html = "";
    if (ec.paso === 1) {
      html = '<h2 class="or-titulo" id="estelaCriticaTitulo" tabindex="-1">¿Cuántas estrellas le das a «' + t + '»?</h2>' +
        '<p class="or-sub">Tres preguntas y yo escribo tu reseña. Luego la puedes cambiar.</p>' +
        '<div class="cb-estrellas" role="group" aria-label="Estrellas">' + [1, 2, 3, 4, 5].map(n =>
          '<button type="button" class="cb-estrella' + (n <= ec.estrellas ? " on" : "") + '" data-cb="estrella" data-n="' + n + '" aria-pressed="' + (n === ec.estrellas) + '" aria-label="' + n + (n === 1 ? " estrella" : " estrellas") + ': ' + PALABRA[n] + '"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path fill="currentColor" d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2l-5.8 3.2 1.2-6.5L2.6 9.4l6.5-.8z"/></svg></button>').join("") + '</div>' +
        '<p class="cb-palabra" aria-live="polite">' + (ec.estrellas ? PALABRA[ec.estrellas] : "") + '</p>' +
        '<div class="or-pie"><button type="button" class="or-empezar or-grande" data-cb="siguiente"' + (ec.estrellas ? "" : " disabled") + '>Siguiente</button></div>';
    } else if (ec.paso === 2) {
      html = '<h2 class="or-titulo" id="estelaCriticaTitulo" tabindex="-1">¿Cómo te dejó?</h2>' +
        '<p class="or-sub">Elige las que quieras.</p>' + chips(SENSACIONES, ec.sens, "Cómo te dejó") +
        '<div class="or-pie"><button type="button" class="or-empezar or-grande" data-cb="siguiente">Siguiente</button></div>';
    } else if (ec.paso === 3) {
      html = '<h2 class="or-titulo" id="estelaCriticaTitulo" tabindex="-1">¿Qué fue lo mejor?</h2>' +
        '<p class="or-sub">Elige las que quieras.</p>' + chips(MEJOR, ec.mejor, "Lo mejor") +
        '<label class="cb-etiqueta" for="cbMomento">¿Un momento o una frase que no quieras olvidar? <span>(opcional)</span></label>' +
        '<textarea id="cbMomento" class="cb-texto" rows="2" maxlength="240">' + escH(ec.momento) + '</textarea>' +
        '<div class="or-pie"><button type="button" class="or-empezar or-grande" data-cb="redactar">Escribir mi reseña</button></div>';
    } else {
      const previa = String(marca(ec.p.titulo).nota || "").trim();
      html = '<h2 class="or-titulo" id="estelaCriticaTitulo" tabindex="-1">Tu reseña de «' + t + '»</h2>' +
        '<p class="cb-resumen"><span class="cb-mini-estrellas" aria-label="' + ec.estrellas + ' estrellas">' + "★".repeat(ec.estrellas) + '<i>' + "★".repeat(5 - ec.estrellas) + '</i></span></p>' +
        '<label class="cb-etiqueta" for="cbTexto">La escribí con tus respuestas. Cámbiala si quieres:</label>' +
        '<textarea id="cbTexto" class="cb-texto cb-texto-grande" rows="5" maxlength="1200">' + escH(ec.texto) + '</textarea>' +
        (previa ? '<p class="or-sub cb-nota">Ya tenías una nota: la reseña se agrega debajo.</p>' : '') +
        '<div class="or-pie"><button type="button" class="or-empezar or-grande" data-cb="guardar">Guardar reseña</button></div>';
    }
    cuerpo.innerHTML = pasos + html;
  }

  function guardarCritica() {
    const area = hojaCr.querySelector("#cbTexto");
    const texto = String(area ? area.value : ec.texto).trim();
    const t = ec.p.titulo;
    const m = marca(t);
    if (ec.estrellas && ec.estrellas !== (Number(m.estrellas) || 0) && typeof cambiarEstado === "function") cambiarEstado(t, { estrellas: ec.estrellas });
    if (texto && typeof guardarNota === "function") {
      const previa = String(m.nota || "").trim();
      guardarNota(t, previa ? previa + "\n\n" + texto : texto);
    }
    cerrarHoja(hojaCr);
    if (typeof avisar === "function") avisar("Reseña guardada en tu nota de «" + t + "».");
    if (typeof refrescarTodo === "function") { try { refrescarTodo(); } catch (e) {} }
  }

  /* ---------- Clics ---------- */
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-cb], [data-critica], [data-adn]");
    if (!b) return;
    if (b.hasAttribute("data-critica")) { e.preventDefault(); abrirCritica(b.dataset.critica); return; }
    if (b.hasAttribute("data-adn")) { e.preventDefault(); abrirAdn(); return; }
    const hoja = b.closest(".or.cb");
    if (!hoja) return;
    const accion = b.dataset.cb;
    if (accion === "cerrar") { cerrarHoja(hoja); return; }
    if (hoja.id === "adnCinefilo") {
      if (accion === "abrir") {
        const p = P().find(x => x.titulo === b.dataset.titulo);
        cerrarHoja(hoja);
        if (p && typeof abrirDetalle === "function") { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); }
      }
      return;
    }
    if (!ec) return;
    const sig = paso => { ec.paso = paso; pintarCritica(); enfocarTitulo(hoja); };
    if (accion === "atras") { if (ec.paso === 3) ec.momento = (hoja.querySelector("#cbMomento") || {}).value || ec.momento; sig(Math.max(1, ec.paso - 1)); return; }
    if (accion === "estrella") {
      ec.estrellas = Number(b.dataset.n);
      pintarCritica();
      const foco = hoja.querySelector('.cb-estrella[data-n="' + ec.estrellas + '"]');
      if (foco) foco.focus({ preventScroll: true });
      return;
    }
    if (accion === "chip") {
      const set = b.dataset.grupo === "Lo mejor" ? ec.mejor : ec.sens;
      set.has(b.dataset.valor) ? set.delete(b.dataset.valor) : set.add(b.dataset.valor);
      b.setAttribute("aria-pressed", set.has(b.dataset.valor));
      return;
    }
    if (accion === "siguiente") { sig(ec.paso + 1); return; }
    if (accion === "redactar") { ec.momento = (hoja.querySelector("#cbMomento") || {}).value || ""; ec.texto = redactar(ec); sig(4); return; }
    if (accion === "guardar") guardarCritica();
  });

  /* ---------- Accesos: Yo → «Tu ADN cinéfilo» ---------- */
  const tabbar = document.getElementById("tabbar");
  if (tabbar) tabbar.addEventListener("click", e => {
    if (!(e.target.closest && e.target.closest('button[data-tab="yo"]'))) return;
    setTimeout(() => {
      const acc = document.querySelector("#yo .yo-accesos");
      if (!acc || acc.querySelector("[data-adn]")) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pildora";
      b.setAttribute("data-adn", "");
      b.textContent = "🧬 Tu ADN cinéfilo";
      acc.insertBefore(b, acc.firstChild);
      b.addEventListener("click", () => { const v = document.getElementById("yo"); if (v) v.remove(); });
    }, 0);
  }, true);   // captura: app-06c detiene el clic en la barra antes de que llegue al botón

  window.EstelaCritica = { abrir: abrirCritica, pendientes, redactar };
  window.AdnCinefilo = { abrir: abrirAdn, calcular: adn, EJES };
  if (window.Nucleo) Nucleo.registrar("adn-critica", { version: "1.0", emite: [], escucha: [] });
})();
