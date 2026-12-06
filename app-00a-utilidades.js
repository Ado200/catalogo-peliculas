/* ===== Fase 0 · Utilidad «modoGuardado»: lectura segura de preferencias guardadas. Se carga antes que todos los módulos porque app-02 la usa al cargar. ===== */
function modoGuardado(clave, defecto) {
  try { return localStorage.getItem(clave) || defecto; } catch (e) { return defecto; }
}

/* ---------- Fechas legibles: una sola forma de mostrarlas en toda la app ---------- */
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// «2026-12-05» (o «2026-12-05T…») → fecha local a mediodía, para no saltar de día por la zona horaria
function fechaDeISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return isNaN(d) ? null : d;
}

// Días entre hoy y la fecha (negativo = pasado)
function diasDesdeHoy(iso) {
  const d = fechaDeISO(iso);
  if (!d) return null;
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0);
  return Math.round((d - hoy) / 864e5);
}

// Para listas y etiquetas: «5 dic» (este año) o «5 dic 2025»
function fechaCorta(iso) {
  const d = fechaDeISO(iso);
  if (!d) return "";
  const base = d.getDate() + " " + MESES_CORTOS[d.getMonth()];
  return d.getFullYear() === new Date().getFullYear() ? base : base + " " + d.getFullYear();
}

// Para frases: «hoy», «ayer», «mañana», «el martes», «el 5 de diciembre», «el 5 de diciembre de 2025»
function fechaRelativa(iso) {
  const d = fechaDeISO(iso);
  if (!d) return "";
  const dias = diasDesdeHoy(iso);
  if (dias === 0) return "hoy";
  if (dias === -1) return "ayer";
  if (dias === 1) return "mañana";
  if (dias > -7 && dias < 7) return "el " + DIAS_SEMANA[d.getDay()];
  const base = "el " + d.getDate() + " de " + MESES_LARGOS[d.getMonth()];
  return d.getFullYear() === new Date().getFullYear() ? base : base + " de " + d.getFullYear();
}

// «2026-12» → «Diciembre de 2026» (solo la primera letra en mayúscula)
function mesBonito(clave) {
  const m = /^(\d{4})-(\d{2})/.exec(String(clave || ""));
  if (!m) return String(clave || "");
  const nombre = MESES_LARGOS[Number(m[2]) - 1] || "";
  return nombre.charAt(0).toUpperCase() + nombre.slice(1) + " de " + m[1];
}

// Una sola respuesta a «¿cuándo la vi?»: las fechas del historial y, si falta, vistaDesde (marcas antiguas)
function fechasVistaDe(m) {
  if (!m) return [];
  const fechas = (m.historial || [])
    .filter(e => e && e.a === "vista" && /^\d{4}-\d{2}-\d{2}/.test(e.f))
    .map(e => String(e.f).slice(0, 10));
  if (/^\d{4}-\d{2}-\d{2}$/.test(m.vistaDesde || "") && !fechas.includes(m.vistaDesde)) fechas.push(m.vistaDesde);
  return fechas.sort();
}

// La fecha más reciente en que se marcó como vista ("" si no está vista o no hay fecha)
function fechaVistaDe(m) {
  if (!m || !m.vista) return "";
  const f = fechasVistaDe(m);
  return f.length ? f[f.length - 1] : "";
}

// ¿Se vio en ese periodo? prefijo «2026» (año) o «2026-12» (mes); cuenta también las vueltas a verla
function vistaEnPeriodo(m, prefijo) {
  return !!(m && m.vista) && fechasVistaDe(m).some(f => f.startsWith(prefijo));
}

// Date → «2026-12-05» en tu zona horaria
function isoDeFecha(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Termina una frase con punto sin duplicarlo: «Se produjo en EE. UU.» (no «EE. UU..»)
function cerrarFrase(texto) {
  const t = String(texto || "").trim();
  return !t || /[.!?…]$/.test(t) ? t : t + ".";
}

/* ---------- Gráficas (Chart.js): se descargan la primera vez que hacen falta, no al abrir la app ---------- */
const CHART_URL = "vendor/chart.umd.js?v=4.4.1";
let cargaChart = null;
function cargarChart() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (!cargaChart) {
    cargaChart = new Promise((listo, falla) => {
      const s = document.createElement("script");
      s.src = CHART_URL;
      s.async = true;
      s.onload = () => {
        if (!window.Chart) { cargaChart = null; falla(new Error("Chart.js no quedó disponible")); return; }
        // Movimiento reducido: las gráficas se dibujan sin animación
        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) Chart.defaults.animation = false;
        listo(window.Chart);
      };
      s.onerror = () => { cargaChart = null; s.remove(); falla(new Error("No se pudo descargar Chart.js")); };
      document.head.appendChild(s);
    });
  }
  return cargaChart;
}

/* Lo que llega de fuera de la app (algo compartido en app-35, un aviso del teléfono en app-36) espera a que
   entres y cargue tu catálogo; luego se atiende. Revisa cada medio segundo, hasta 15 minutos. */
function cuandoHayCatalogo(fn) {
  let intentos = 0;
  const revisar = () => {
    if (document.body.classList.contains("con-sesion") && Nucleo.datos.peliculas().length) { fn(); return; }
    if (++intentos < 1800) setTimeout(revisar, 500);
  };
  setTimeout(revisar, 600);
}
