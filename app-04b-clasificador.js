/* ===== Fase 0 · Módulo «clasificador»: tarjetas para decidir y gestos de la lista ===== */
/* Clasificar como juego: → pendiente, ← descartar y ↑ para verla con alguien (con el dedo, el
   mouse o las flechas del teclado), vibración al decidir, la siguiente tarjeta asomando detrás y
   una racha de decisiones con récord. Al final, el resumen de la ronda.
   Se registra en el núcleo (app-00-nucleo.js); se apaga desde Ajustes (modulo_clasificador). */
let cls = { cola: [], pila: [], total: 0, racha: 0, record: 0, cuenta: { der: 0, izq: 0, arriba: 0 }, gesto: null, saliendo: false, anuncioRecord: false };
const CLAS_RECORD = "clasificar_record";
const CLAS_HITOS = [10, 25, 50, 100, 200];
const clasReducido = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
function clasVibrar(patron) {
  if (clasReducido() || !navigator.vibrate) return;
  try { navigator.vibrate(patron); } catch (e) {}
}

function candidatasClasificar() {
  return Nucleo.datos.peliculas().filter(p => {
    const o = Nucleo.datos.marcas()[p.titulo] || {};
    if (o.vista || o.pendiente || o.descartada) return false;
    if (sel.genero.value && !generosDe(p).includes(sel.genero.value)) return false;
    return true;
  });
}

function clasActual() { return cls.cola[0]; }

function tarjetaClas(p, atras) {
  const poster = p.portada && !datosLimitados() ? '<img src="' + esc(p.portada) + '" alt="" draggable="false">' : '<div class="sinportada" aria-hidden="true">🎬</div>';
  const datos = [p.tipo, p["año"], p.duracion, p.pais].filter(Boolean).map(esc).join(" · ");
  return '<div class="clas-card' + (atras ? ' clas-atras" aria-hidden="true"' : '" id="clasCard"') + '>' +
      (atras ? "" :
        '<div class="clas-sello izq" aria-hidden="true">DESCARTAR</div>' +
        '<div class="clas-sello der" aria-hidden="true">PENDIENTE</div>' +
        '<div class="clas-sello arriba" aria-hidden="true">CON ALGUIEN</div>') +
      poster +
      '<h2>' + esc(p.titulo) + '</h2>' +
      '<div class="meta">' + datos + '</div>' +
      '<div class="meta">' + esc(p.genero) + '</div>' +
      '<p class="sinopsis">' + esc(p.sinopsis) + '</p>' +
    '</div>';
}

// Resumen de la ronda: cuántas fueron a cada lado y la racha
function resumenClas() {
  if (!cls.total) return '<p class="vacio">No hay nada por clasificar: todo tu catálogo ya está en vistas, pendientes o descartadas' + (sel.genero.value ? " (con el género que elegiste)" : "") + '.</p>';
  const c = cls.cuenta, n = c.der + c.izq + c.arriba;
  const partes = [
    c.der ? plural(c.der, "pendiente", "pendientes") : "",
    c.arriba ? c.arriba + " para ver con alguien" : "",
    c.izq ? plural(c.izq, "descartada", "descartadas") : ""
  ].filter(Boolean).map(x => x.replace(/ /g, "\u00a0"));   // «6 descartadas» no se parte en dos líneas
  const nuevo = cls.racha > cls.record && cls.racha >= 2;
  return '<div class="clas-fin">' +
      '<p class="clas-fin-num" aria-hidden="true">' + n + '</p>' +
      '<h2>¡Listo! Clasificaste ' + plural(n, "título", "títulos") + '</h2>' +
      (partes.length ? '<p class="meta">' + esc(partes.join(" · ")) + '</p>' : "") +
      (nuevo ? '<p class="clas-fin-record">¡Récord nuevo: ' + cls.racha + ' seguidas!</p>'
        : cls.record ? '<p class="meta">Tu récord: ' + cls.record + ' seguidas</p>' : "") +
    '</div>';
}

function pintarRacha(salto) {
  const r = $("clasRacha");
  if (!r) return;
  r.hidden = cls.racha < 2;
  r.querySelector("b").textContent = cls.racha;
  r.classList.toggle("record", cls.record > 0 && cls.racha > cls.record);
  r.setAttribute("aria-label", "Racha de " + cls.racha + " decisiones" + (cls.record ? "; tu récord es " + Math.max(cls.record, cls.racha) : ""));
  if (salto && !clasReducido()) { r.classList.remove("salta"); void r.offsetWidth; r.classList.add("salta"); }
}

function anunciarClas(texto) {
  const a = $("clasAnuncio");
  if (a) { a.textContent = ""; setTimeout(() => { a.textContent = texto; }, 40); }
}

function pintarClasificador() {
  const p = clasActual(), sig = cls.cola[1];
  const zona = $("clasZona");
  const hechas = cls.total - cls.cola.length;
  $("clasContador").textContent = cls.total ? (p ? hechas + " de " + cls.total : "Listo") : "";
  const barra = $("clasBarra");
  if (barra) barra.style.width = (cls.total ? Math.round(hechas / cls.total * 100) : 0) + "%";
  ["clasIzq", "clasDer", "clasArriba"].forEach(id => { const b = $(id); if (b) b.disabled = !p; });
  $("clasDeshacer").disabled = !cls.pila.length;
  pintarRacha(false);
  if (!p) {
    zona.innerHTML = resumenClas();
    guardarRecordClas();
    return;
  }
  zona.innerHTML = (sig ? tarjetaClas(sig, true) : "") + tarjetaClas(p, false);
}

function guardarRecordClas() {
  if (cls.racha <= cls.record) return;
  try { localStorage.setItem(CLAS_RECORD, String(cls.racha)); } catch (e) {}
}

const CLAS_DICHO = { der: "En pendientes", izq: "Descartada", arriba: "Para ver con alguien" };

function clasAccion(dir) {
  const p = clasActual();
  if (!p) return;
  const prev = Nucleo.datos.marcas()[p.titulo] ? Object.assign({}, Nucleo.datos.marcas()[p.titulo]) : null;
  cls.pila.push({ p, prev, dir });

  if (dir === "der") cambiarEstado(p.titulo, { pendiente: true, vista: false, descartada: false });
  // Arriba: a pendientes y a «Para ver con alguien» (con quién y cuándo se elige después en su ficha)
  else if (dir === "arriba") cambiarEstado(p.titulo, { pendiente: true, vista: false, descartada: false, conAlguien: true, conAlguienDesde: hoyLocalISO() });
  else cambiarEstado(p.titulo, { descartada: true, pendiente: false, vista: false });

  cls.cola.shift();
  cls.cuenta[dir] = (cls.cuenta[dir] || 0) + 1;
  cls.racha++;
  const hito = CLAS_HITOS.includes(cls.racha);
  const record = cls.record > 0 && cls.racha === cls.record + 1 && !cls.anuncioRecord;
  if (record) cls.anuncioRecord = true;
  if (hito || record) clasVibrar([18, 50, 18, 50, 36]);
  pintarClasificador();
  pintarRacha(hito || record);
  const sig = clasActual();
  anunciarClas(CLAS_DICHO[dir] + ": «" + p.titulo + "». " +
    (record ? "¡Récord nuevo: " + cls.racha + " seguidas! " : hito ? "¡" + cls.racha + " seguidas! " : "") +
    (sig ? "Sigue «" + sig.titulo + "»." : "Ya no quedan por clasificar."));
  refrescarTodo();
}

// Decide con animación: la tarjeta sale hacia su lado y la de atrás sube
function decidir(dir) {
  if (!clasActual() || cls.saliendo) return;
  clasVibrar(dir === "arriba" ? [10, 40, 10] : dir === "der" ? 14 : 8);
  const card = $("clasCard");
  if (!card || clasReducido()) { clasAccion(dir); return; }
  cls.saliendo = true;
  moverSellos(dir === "der" ? 200 : dir === "izq" ? -200 : 0, dir === "arriba" ? -200 : 0);
  const w = window.innerWidth, h = window.innerHeight;
  card.style.transition = "transform .24s cubic-bezier(.5, 0, .9, .4), opacity .24s ease-in";
  card.style.transform = dir === "der" ? "translate(" + w + "px, -30px) rotate(18deg)"
    : dir === "izq" ? "translate(" + (-w) + "px, -30px) rotate(-18deg)" : "translate(0, " + (-h) + "px)";
  card.style.opacity = "0";
  const atras = document.querySelector("#clasZona .clas-atras");
  if (atras) atras.classList.add("sube");
  setTimeout(() => { cls.saliendo = false; clasAccion(dir); }, 230);
}

function clasDeshacer() {
  const ult = cls.pila.pop();
  if (!ult) return;
  if (ult.prev) Nucleo.datos.marcas()[ult.p.titulo] = ult.prev;
  else delete Nucleo.datos.marcas()[ult.p.titulo];
  programarGuardado();
  cls.cola.unshift(ult.p);
  if (ult.dir) cls.cuenta[ult.dir] = Math.max(0, (cls.cuenta[ult.dir] || 0) - 1);
  cls.racha = Math.max(0, cls.racha - 1);
  pintarClasificador();
  anunciarClas("Deshecho. Otra vez «" + ult.p.titulo + "».");
  refrescarTodo();
}

function abrirClasificador() {
  cls.cola = candidatasClasificar();
  cls.pila = [];
  cls.total = cls.cola.length;
  cls.racha = 0;
  cls.cuenta = { der: 0, izq: 0, arriba: 0 };
  cls.anuncioRecord = false;
  try { cls.record = Number(localStorage.getItem(CLAS_RECORD)) || 0; } catch (e) { cls.record = 0; }
  $("clasificador").classList.add("abierto");
  pintarClasificador();
}

function cerrarClasificador() {
  guardarRecordClas();
  $("clasificador").classList.remove("abierto");
  refrescarTodo();
}

// Los sellos se encienden según hacia dónde arrastras
function moverSellos(dx, dy) {
  const card = $("clasCard");
  if (!card) return;
  dy = dy || 0;
  const vertical = dy < 0 && Math.abs(dy) > Math.abs(dx);
  const fuerza = v => Math.min(Math.abs(v) / 110, 1);
  card.querySelector(".clas-sello.der").style.opacity = !vertical && dx > 0 ? fuerza(dx) : 0;
  card.querySelector(".clas-sello.izq").style.opacity = !vertical && dx < 0 ? fuerza(dx) : 0;
  card.querySelector(".clas-sello.arriba").style.opacity = vertical ? fuerza(dy) : 0;
}

let swipe = null;

// Gesto a la izquierda: marca como vista. Nunca desmarca; se puede deshacer con el aviso.
function marcarVistaGesto(p) {
  if (estadoDe(p).vista) {
    setEstado("Ya está en tus vistas.");
    refrescarTodo();
    return;
  }
  const previo = Nucleo.datos.marcas()[p.titulo] ? Object.assign({}, Nucleo.datos.marcas()[p.titulo]) : null;
  cambiarEstado(p.titulo, { vista: true, pendiente: false, vistaDesde: hoyLocalISO() });
  mostrarDeshacer("«" + p.titulo + "» marcada como vista.", [{ titulo: p.titulo, previo }]);
  refrescarTodo();
}

function reiniciarTarjeta(el) {
  if (!el) return;
  el.style.transition = "transform .25s var(--ease)";
  el.style.transform = "";
}

lista.addEventListener("touchstart", e => {
  const card = e.target.closest("[data-i]");
  if (!card || e.target.closest("a, button, select, input")) { swipe = null; return; }
  const t = e.touches[0];
  swipe = { el: card, i: Number(card.dataset.i), x: t.clientX, y: t.clientY, dx: 0, activo: false, lp: false, timer: null };
  swipe.timer = setTimeout(() => {
    if (!swipe) return;
    swipe.lp = true;
    abrirRapida(card);
  }, 500);
}, { passive: true });

lista.addEventListener("touchmove", e => {
  if (!swipe) return;
  const t = e.touches[0];
  const dx = t.clientX - swipe.x;
  const dy = t.clientY - swipe.y;
  if (Math.abs(dx) > 12 || Math.abs(dy) > 12) clearTimeout(swipe.timer);
  if (swipe.lp) return;
  if (!swipe.activo) {
    if (Math.abs(dy) > Math.abs(dx)) { reiniciarTarjeta(swipe.el); swipe = null; return; }
    if (Math.abs(dx) < 12) return;
    swipe.activo = true;
  }
  swipe.dx = dx;
  swipe.el.style.transition = "none";
  swipe.el.style.transform = "translateX(" + Math.max(-120, Math.min(120, dx)) + "px)";
  swipe.el.dataset.swipe = dx <= -30 ? "vista" : (dx >= 30 ? "pendiente" : "");
}, { passive: true });

lista.addEventListener("touchend", () => {
  if (!swipe) return;
  const s = swipe;
  swipe = null;
  reiniciarTarjeta(s.el);
  delete s.el.dataset.swipe;
  clearTimeout(s.timer);
  if (s.lp) {
    suprimirClic = true;
    setTimeout(() => { suprimirClic = false; }, 400);
    return;
  }
  if (!s.activo) return;
  const p = visibles[s.i];
  if (!p) return;
  if (s.dx <= -90) { marcarVistaGesto(p); return; }
  if (s.dx >= 90) {
    const pendienteActual = estadoDe(p).pendiente;
    const previo = Nucleo.datos.marcas()[p.titulo] ? Object.assign({}, Nucleo.datos.marcas()[p.titulo]) : null;
    cambiarEstado(p.titulo, { pendiente: !pendienteActual, vista: false });
    mostrarDeshacer(pendienteActual
      ? "«" + p.titulo + "» quitada de pendientes."
      : "«" + p.titulo + "» puesta en pendientes.", [{ titulo: p.titulo, previo }]);
    refrescarTodo();
  }
});

lista.addEventListener("touchcancel", () => {
  if (swipe) { clearTimeout(swipe.timer); reiniciarTarjeta(swipe.el); delete swipe.el.dataset.swipe; }
  swipe = null;
});

const zonaClas = $("clasZona");

// Arrastrar la tarjeta: con el dedo o con el mouse (eventos de puntero)
const umbralClas = 100;
function direccionGesto(dx, dy) {
  if (dy <= -umbralClas && Math.abs(dy) > Math.abs(dx)) return "arriba";
  if (dx >= umbralClas && Math.abs(dx) >= Math.abs(dy)) return "der";
  if (dx <= -umbralClas && Math.abs(dx) >= Math.abs(dy)) return "izq";
  return "";
}
function soltarTarjeta(card) {
  card.style.transition = "transform .3s var(--ease)";
  card.style.transform = "";
  moverSellos(0, 0);
  const atras = document.querySelector("#clasZona .clas-atras");
  if (atras) atras.style.transform = "";
}

zonaClas.addEventListener("pointerdown", e => {
  const card = e.target.closest("#clasCard");
  if (!card || cls.saliendo || (e.pointerType === "mouse" && e.button !== 0)) return;
  cls.gesto = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  try { card.setPointerCapture(e.pointerId); } catch (err) {}
  card.style.transition = "none";
});

zonaClas.addEventListener("pointermove", e => {
  const g = cls.gesto;
  if (!g || e.pointerId !== g.id) return;
  const card = $("clasCard");
  if (!card) return;
  g.dx = e.clientX - g.x;
  g.dy = e.clientY - g.y;
  // Hacia abajo apenas se mueve (no hay decisión hacia abajo)
  const y = g.dy < 0 ? g.dy : g.dy * .25;
  card.style.transform = "translate(" + g.dx + "px, " + y + "px) rotate(" + (g.dx / 25) + "deg)";
  moverSellos(g.dx, g.dy);
  const atras = document.querySelector("#clasZona .clas-atras");
  if (atras) {
    const k = Math.min(1, Math.max(Math.abs(g.dx), -Math.min(0, g.dy)) / umbralClas);
    atras.style.transform = "translateY(" + (12 - 12 * k) + "px) scale(" + (.94 + .06 * k) + ")";
  }
});

function finGestoClas(e, cancelado) {
  const g = cls.gesto;
  if (!g || e.pointerId !== g.id) return;
  cls.gesto = null;
  const card = $("clasCard");
  if (!card) return;
  const dir = cancelado ? "" : direccionGesto(g.dx, g.dy);
  if (dir) decidir(dir);
  else soltarTarjeta(card);
}
zonaClas.addEventListener("pointerup", e => finGestoClas(e, false));
zonaClas.addEventListener("pointercancel", e => finGestoClas(e, true));

// Teclado: ← → ↑ deciden, Z o Retroceso deshacen y Esc cierra
document.addEventListener("keydown", e => {
  const ventana = $("clasificador");
  if (!ventana || !ventana.classList.contains("abierto") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && e.target.closest && e.target.closest("input, select, textarea")) return;
  const tecla = { ArrowLeft: "izq", ArrowRight: "der", ArrowUp: "arriba" }[e.key];
  if (tecla) { e.preventDefault(); decidir(tecla); return; }
  if (e.key === "z" || e.key === "Z" || e.key === "Backspace") { e.preventDefault(); clasDeshacer(); return; }
  if (e.key === "Escape") { e.preventDefault(); cerrarClasificador(); }
});


if (window.Nucleo) {
  Nucleo.registrar("clasificador", { version: "1.0", emite: [], escucha: [] });
}

/* Interruptor de Ajustes (modulo_clasificador). Al apagarlo se oculta el botón «Clasificar» y su panel.
   Los gestos de deslizar en la lista (marcar como vista) siguen funcionando: no dependen del botón. */
if (window.Nucleo) {
  const aplicarClasificador = () => document.body.classList.toggle("sin-clasificador", !Nucleo.activo("clasificador"));
  const interruptorClas = document.getElementById("moduloClasificadorOn");
  if (interruptorClas) {
    interruptorClas.checked = Nucleo.activo("clasificador");
    interruptorClas.addEventListener("change", () => {
      Nucleo.activar("clasificador", interruptorClas.checked);
      aplicarClasificador();
    });
  }
  aplicarClasificador();
}
