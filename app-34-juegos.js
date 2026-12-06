/* ===== Fase 6 · Módulo «juegos»: logros con diseño, retos hechos para ti, trivia diaria con racha y seis grados =====
   - Logros: 20 medallas (bronce, plata y oro) con su avance; al desbloquear una nueva aparece un aviso.
   - Retos hechos para ti: cada mes, tres retos que salen de lo que ves (y de lo que no): un rasgo que
     casi no ves, un país que no conoces, una pendiente olvidada, otra de quien más te gusta…
     Reemplazan al «Reto del mes» fijo (app-05e) en Actividad y en Estadísticas.
   - Trivia del día: una pregunta sobre tu propio catálogo (quién la dirigió, en qué año, quién actúa…).
     La misma pregunta todo el día; la racha cuenta los días seguidos que juegas.
   - Seis grados: el camino más corto entre dos títulos a través de su reparto y su dirección.
   Logros, retos y trivia respetan el interruptor «Juegos» de Ajustes (juego_on). Usa la hoja oscura
   y las piezas de app-33 (Memoria). Todo se guarda en este dispositivo. ===== */
(function () {
  "use strict";
  if (!window.Memoria) return;
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []) || [];
  const M = () => (window.Nucleo ? Nucleo.datos.marcas() : {}) || {};
  const marca = t => M()[t] || {};
  const E = s => esc(s);
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : new Date().toISOString().slice(0, 10));
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const juegoOn = () => { try { return localStorage.getItem("juego_on") !== "no"; } catch (e) { return true; } };
  const num = n => Number(n || 0).toLocaleString("es-MX");
  const pl = (n, uno, varios) => num(n) + " " + (n === 1 ? uno : varios);
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const MES = i => MESES_LARGOS[i];
  const isoDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const sumarDias = (iso, n) => { const [a, m, d] = iso.split("-").map(Number); return isoDe(new Date(a, m - 1, d + n, 12)); };
  const lunesDe = iso => { const [a, m, d] = iso.split("-").map(Number); const x = new Date(a, m - 1, d, 12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoDe(x); };
  const fechaCorta = iso => { const d = fechaDeISO(iso); return d ? d.getDate() + " " + MES(d.getMonth()).slice(0, 3) + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "") : ""; };
  const hashTexto = t => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // Azar con semilla: la misma pregunta y los mismos retos todo el día (o todo el mes)
  function azar(semilla) {
    let a = hashTexto(semilla);
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const elegir = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
  const mezclar = (arr, rnd) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const repartoDe = p => String(p.reparto || "").split(",").map(s => s.trim()).filter(Boolean);
  const anoDe = p => { const n = Number(p["año"]); return n > 1880 && n < 2200 ? n : 0; };
  const unir = arr => arr.length <= 1 ? (arr[0] || "") : arr.slice(0, -1).join(", ") + (/^[«"“']?h?[iíIÍ](?![aeouáéóú])/.test(arr[arr.length - 1]) ? " e " : " y ") + arr[arr.length - 1];

  const ICONOS = {
    boleto: '<path d="M3.5 9V6.8a1.3 1.3 0 0 1 1.3-1.3h14.4a1.3 1.3 0 0 1 1.3 1.3V9a3 3 0 0 0 0 6v2.2a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3V15a3 3 0 0 0 0-6z"/><path d="M14.5 6v2.2M14.5 10.9v2.2M14.5 15.8V18"/>',
    butaca: '<rect x="6.5" y="3.8" width="11" height="9.2" rx="2.6"/><path d="M4.5 10.5a1.5 1.5 0 0 1 3 0V14h9v-3.5a1.5 1.5 0 0 1 3 0V16a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/><path d="M7 17v3M17 17v3"/>',
    llama: '<path d="M12 21c-3.7 0-6.3-2.5-6.3-6 0-3.3 2.2-5.1 3.5-7.3.5 1.5 1.2 2.4 2.2 3 .3-2.8 1.4-5.2 3.6-7.2.4 3.2 3.3 5.3 3.3 10 0 4.4-2.6 7.5-6.3 7.5z"/>',
    reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    claqueta: '<rect x="3.5" y="6" width="17" height="14" rx="2.5"/><path d="M3.5 10h17M7 6l2.5 4M12 6l2.5 4M17 6l2.5 4"/>',
    globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5z"/>',
    rollo: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="7.3" r="1.7"/><circle cx="12" cy="16.7" r="1.7"/><circle cx="7.3" cy="12" r="1.7"/><circle cx="16.7" cy="12" r="1.7"/>',
    megafono: '<path d="M4 10v4h3l7 4V6L7 10z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
    adn: '<path d="M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/><path d="M9 6.5h6M9.5 17.5h5M10.5 12h3"/>',
    pluma: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    estrella: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    personas: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M15 14.2a4.6 4.6 0 0 1 5.5 4.8"/>',
    repetir: '<path d="M4.5 11a7 7 0 0 1 12-4.9L18.5 8"/><path d="M18.5 4v4h-4"/><path d="M19.5 13a7 7 0 0 1-12 4.9L5.5 16"/><path d="M5.5 20v-4h4"/>',
    foco: '<path d="M9 17h6M10 20h4"/><path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.6.5 1 1.2 1 2V16h4.4v-.5c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z"/>',
    enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    bandera: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11.5l-2.2 4 2.2 4H5.5"/>',
    medalla: '<circle cx="12" cy="14.5" r="5.5"/><path d="M8.6 10.2 5.5 3.5h4l2.5 5M15.4 10.2l3.1-6.7h-4L12 8.5"/><path d="M12 12.3l.8 1.5 1.6.2-1.2 1.1.3 1.6-1.5-.8-1.5.8.3-1.6-1.2-1.1 1.6-.2z"/>',
    bien: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    mal: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    der: '<path d="M9 5l7 7-7 7"/>',
    cambiar: '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>'
  };
  const svg = (n, px, extra) => '<svg viewBox="0 0 24 24" width="' + (px || 22) + '" height="' + (px || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + '>' + ICONOS[n] + '</svg>';

  /* =================== Logros =================== */
  const LOGROS = [
    { id: "primera", nombre: "Primera función", desc: "Marca tu primer título como visto.", icono: "boleto", nivel: "bronce", meta: 1, valor: s => s.vistas },
    { id: "butaca-bronce", nombre: "Butaca de bronce", desc: "10 títulos vistos.", icono: "butaca", nivel: "bronce", meta: 10, valor: s => s.vistas },
    { id: "butaca-plata", nombre: "Butaca de plata", desc: "50 títulos vistos.", icono: "butaca", nivel: "plata", meta: 50, valor: s => s.vistas },
    { id: "butaca-oro", nombre: "Butaca de oro", desc: "100 títulos vistos.", icono: "butaca", nivel: "oro", meta: 100, valor: s => s.vistas },
    { id: "constancia", nombre: "Constancia", desc: "3 semanas seguidas con alguna función.", icono: "llama", nivel: "bronce", meta: 3, valor: s => s.rachaMax },
    { id: "habito", nombre: "Hábito de cine", desc: "8 semanas seguidas con alguna función.", icono: "llama", nivel: "oro", meta: 8, valor: s => s.rachaMax },
    { id: "maraton", nombre: "Maratón", desc: "5 funciones en un mismo mes.", icono: "reloj", nivel: "bronce", meta: 5, valor: s => s.maxMes },
    { id: "triple", nombre: "Triple función", desc: "3 títulos el mismo día.", icono: "claqueta", nivel: "plata", meta: 3, valor: s => s.maxDia },
    { id: "pasaporte", nombre: "Pasaporte sellado", desc: "Cine de 5 países.", icono: "globo", nivel: "bronce", meta: 5, valor: s => s.paises },
    { id: "trotamundos", nombre: "Trotamundos", desc: "Cine de 15 países.", icono: "globo", nivel: "oro", meta: 15, valor: s => s.paises },
    { id: "pasado", nombre: "Viaje al pasado", desc: "5 títulos de antes de 1980.", icono: "rollo", nivel: "plata", meta: 5, valor: s => s.antiguas },
    { id: "autor", nombre: "Fan de autor", desc: "3 títulos de la misma dirección.", icono: "megafono", nivel: "bronce", meta: 3, valor: s => s.maxDirector },
    { id: "todoterreno", nombre: "Todo terreno", desc: "Algo de cada rasgo de tu ADN: emoción, adrenalina, risa, miedo, imaginación y realidad.", icono: "adn", nivel: "plata", meta: 6, valor: s => s.ejes },
    { id: "pluma", nombre: "Pluma afilada", desc: "10 notas escritas.", icono: "pluma", nivel: "bronce", meta: 10, valor: s => s.notas },
    { id: "voz", nombre: "Voz crítica", desc: "25 títulos calificados.", icono: "estrella", nivel: "plata", meta: 25, valor: s => s.calificadas },
    { id: "compania", nombre: "En buena compañía", desc: "10 funciones con alguien.", icono: "personas", nivel: "bronce", meta: 10, valor: s => s.conAlguien },
    { id: "otra-vez", nombre: "Otra vez, por favor", desc: "Vuelve a ver algo que ya habías visto.", icono: "repetir", nivel: "bronce", meta: 1, valor: s => s.repetidas },
    { id: "elefante", nombre: "Memoria de elefante", desc: "7 días seguidos jugando la trivia.", icono: "foco", nivel: "plata", meta: 7, valor: s => s.triviaMejor },
    { id: "grados", nombre: "Seis grados", desc: "Conecta dos títulos en Seis grados.", icono: "enlace", nivel: "bronce", meta: 1, valor: s => s.grados },
    { id: "retos", nombre: "Mes redondo", desc: "Cumple los 3 retos de un mes.", icono: "bandera", nivel: "oro", meta: 1, valor: s => s.mesesRetos }
  ];
  const NIVEL_NOMBRE = { bronce: "Bronce", plata: "Plata", oro: "Oro" };

  function estadisticas() {
    const vistas = P().filter(p => estadoDe(p).vista);
    const porMes = {}, porDia = {}, semanas = new Set();
    Memoria.registros().forEach(r => r.fechas.forEach(f => {
      porMes[f.slice(0, 7)] = (porMes[f.slice(0, 7)] || 0) + 1;
      (porDia[f] = porDia[f] || new Set()).add(r.p.titulo);
      semanas.add(lunesDe(f));
    }));
    let rachaMax = 0, actual = 0, previa = null;
    [...semanas].sort().forEach(w => { actual = previa && sumarDias(previa, 7) === w ? actual + 1 : 1; rachaMax = Math.max(rachaMax, actual); previa = w; });
    const paises = new Set(), dirs = {};
    vistas.forEach(p => { paisesDe(p).forEach(c => paises.add(c)); directoresDe(p).forEach(d => { dirs[d] = (dirs[d] || 0) + 1; }); });
    const EJES = (window.AdnCinefilo && AdnCinefilo.EJES) || [];
    let notas = 0, calificadas = 0, conAlguien = 0, repetidas = 0;
    P().forEach(p => {
      const m = marca(p.titulo);
      if (String(m.nota || "").trim()) notas++;
      if (Number(m.estrellas) > 0) calificadas++;
      if (m.vista && (m.vistaCon || m.conQuien)) conAlguien++;
      if (m.vista && typeof fechasVistaDe === "function" && fechasVistaDe(m).length > 1) repetidas++;
    });
    return {
      vistas: vistas.length, rachaMax, paises: paises.size, notas, calificadas, conAlguien, repetidas,
      maxMes: Math.max(0, ...Object.values(porMes)),
      maxDia: Math.max(0, ...Object.values(porDia).map(s => s.size)),
      antiguas: vistas.filter(p => anoDe(p) && anoDe(p) < 1980).length,
      maxDirector: Math.max(0, ...Object.values(dirs)),
      ejes: EJES.filter(e => vistas.some(p => e.re.test(String(p.genero || "")))).length,
      triviaMejor: estadoTrivia().mejor || 0,
      grados: Number(leer("grados_conexiones", 0)) || 0,
      mesesRetos: (leer("retos_completos", []) || []).length
    };
  }

  // Los logros se quedan aunque después cambien tus marcas. La primera vez se guardan sin avisar.
  // soloMirar: para pintar (Inicio, la hoja) sin guardar nada; así el aviso de un logro nuevo
  // lo da quien lo guarda (marcas:cambiadas, la trivia o Seis grados), aunque Inicio se pinte antes.
  function evaluarLogros(avisarNuevos, soloMirar) {
    const s = estadisticas();
    const fechas = leer("logros_fechas", {});
    const primeraVez = !leer("logros_inicial", false);
    const nuevos = [];
    const lista = LOGROS.map(l => {
      const v = Math.min(l.meta, Number(l.valor(s)) || 0);
      const alcanzado = v >= l.meta && s.vistas > 0;
      if (alcanzado && !fechas[l.id] && !soloMirar) {
        fechas[l.id] = primeraVez ? "antes" : hoyIso();
        if (!primeraVez) nuevos.push(l);
      }
      const ok = !!fechas[l.id] || alcanzado;
      return Object.assign({}, l, { v: ok ? l.meta : v, ok, fecha: fechas[l.id] && fechas[l.id] !== "antes" ? fechas[l.id] : "" });
    });
    if (s.vistas > 0 && !soloMirar) { guardar("logros_fechas", fechas); if (primeraVez) guardar("logros_inicial", true); }
    if (avisarNuevos && nuevos.length && juegoOn() && typeof avisar === "function") {
      const nombres = nuevos.slice(0, 2).map(l => l.nombre);
      avisar("🏅 Logro desbloqueado: " + unir(nombres) + (nuevos.length > 2 ? " y " + (nuevos.length - 2) + " más" : ""));
    }
    return lista;
  }

  const COLORES_NIVEL = { bronce: ["#f0b27a", "#8d4f22", "#fff"], plata: ["#f4f6f9", "#8e97a5", "#1f2937"], oro: ["#ffe59a", "#d18a0c", "#4a2f00"] };
  function medalla(l, px) {
    // Bloqueada: los colores salen de la hoja (tema claro u oscuro); fuera de la hoja, los oscuros de siempre
    const [c1, c2, tinta] = l.ok ? COLORES_NIVEL[l.nivel] : ["var(--lg-bloq-1, #4b4d5e)", "var(--lg-bloq-2, #262735)", "var(--lg-bloq-tinta, rgba(255,255,255,.55))"];
    const id = "md-" + l.id + (px || 64);
    const pct = l.ok ? 1 : l.v / l.meta;
    const r = 31, circ = 2 * Math.PI * r;
    return '<svg class="lg-svg" viewBox="0 0 68 68" width="' + (px || 64) + '" height="' + (px || 64) + '" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:' + c1 + '"/><stop offset="1" style="stop-color:' + c2 + '"/></linearGradient></defs>' +
      (l.ok ? "" : '<circle cx="34" cy="34" r="' + r + '" fill="none" style="stroke:rgb(var(--or-tinta, 255 255 255) / .12)" stroke-width="3"/>' +
        (pct > 0 ? '<circle cx="34" cy="34" r="' + r + '" fill="none" style="stroke:var(--or-acento-claro, #c9c1ff)" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (circ * pct).toFixed(1) + ' ' + circ.toFixed(1) + '" transform="rotate(-90 34 34)"/>' : "")) +
      '<circle cx="34" cy="34" r="27" fill="url(#' + id + ')"/>' +
      '<circle cx="34" cy="34" r="22.5" fill="none" style="stroke:' + (l.ok ? "rgba(255,255,255,.55)" : "rgb(var(--or-tinta, 255 255 255) / .14)") + '" stroke-width="1.4"/>' +
      '<g transform="translate(22 22)" fill="none" style="stroke:' + tinta + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ICONOS[l.icono] + '</g>' +
    '</svg>';
  }

  /* =================== Retos hechos para ti =================== */
  function vistasDelMes(mes) {
    const out = [];
    Memoria.registros().forEach(r => { if (r.fechas.some(f => f.startsWith(mes))) out.push(r.p); });
    return out;
  }
  // Solo se propone lo que ya se puede ver: nada que todavía no se estrene
  function estrenada(p) {
    const e = String(p.estreno || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(e)) return e <= hoyIso();
    return !anoDe(p) || anoDe(p) <= Number(hoyIso().slice(0, 4));
  }
  function noVistas() { return P().filter(p => !estadoDe(p).vista && !(marca(p.titulo).descartada) && estrenada(p)); }
  const preferirPendientes = arr => { const pend = arr.filter(p => estadoDe(p).pendiente); return pend.length ? pend : arr; };

  function generarRetos(mes) {
    const todos = P();
    if (!todos.length) return [];
    const rnd = azar("retos|" + mes);
    const vistas = todos.filter(p => estadoDe(p).vista);
    const libres = noVistas();
    const retos = [];
    // 1 · Cuántos: tu promedio de los últimos 6 meses, más uno
    const meses = {};
    Memoria.registros().forEach(r => r.fechas.forEach(f => { if (f < mes) meses[f.slice(0, 7)] = (meses[f.slice(0, 7)] || 0) + 1; }));
    const ultimos = Object.keys(meses).sort().slice(-6);
    const prom = ultimos.length ? ultimos.reduce((s, k) => s + meses[k], 0) / ultimos.length : 2;
    retos.push({ tipo: "cantidad", meta: Math.max(2, Math.min(8, Math.round(prom) + 1)) });
    const opciones = [];
    // 2 · El rasgo que menos ves (con algo disponible para verlo)
    const EJES = (window.AdnCinefilo && AdnCinefilo.EJES) || [];
    const ejes = EJES.map(e => ({ e, n: vistas.filter(p => e.re.test(String(p.genero || ""))).length, cand: preferirPendientes(libres.filter(p => e.re.test(String(p.genero || "")))) }))
      .filter(x => x.cand.length).sort((a, b) => a.n - b.n);
    if (ejes.length) { const x = ejes[0]; opciones.push({ tipo: "eje", meta: 1, eje: x.e.id, titulo: elegir(x.cand, rnd).titulo }); }
    // 3 · Un país que todavía no visitas
    const visitados = new Set();
    vistas.forEach(p => paisesDe(p).forEach(c => visitados.add(c)));
    const porPais = {};
    libres.forEach(p => paisesDe(p).forEach(c => { if (!visitados.has(c)) (porPais[c] = porPais[c] || []).push(p); }));
    const paises = Object.keys(porPais).sort();
    if (paises.length) { const c = elegir(paises, rnd); opciones.push({ tipo: "pais", meta: 1, pais: c, titulo: elegir(preferirPendientes(porPais[c]), rnd).titulo }); }
    // 4 · La pendiente que más lleva esperando
    const viejas = todos.filter(p => estadoDe(p).pendiente && !estadoDe(p).vista)
      .map(p => ({ p, d: String(marca(p.titulo).pendienteDesde || "") })).filter(x => /^\d{4}-\d{2}-\d{2}/.test(x.d) && x.d <= sumarDias(hoyIso(), -30))
      .sort((a, b) => a.d.localeCompare(b.d));
    if (viejas.length) opciones.push({ tipo: "pendiente", meta: 1, titulo: viejas[0].p.titulo, desde: viejas[0].d.slice(0, 10) });
    // 5 · Otra de quien más te gusta
    const dirs = {};
    vistas.forEach(p => { const e = Number(marca(p.titulo).estrellas) || 0; directoresDe(p).forEach(d => { const o = dirs[d] = dirs[d] || { n: 0, s: 0 }; o.n++; o.s += e; }); });
    const fav = Object.keys(dirs).filter(d => dirs[d].n >= 2 && dirs[d].s / dirs[d].n >= 3.5)
      .map(d => ({ d, cand: preferirPendientes(libres.filter(p => directoresDe(p).includes(d))) })).filter(x => x.cand.length)
      .sort((a, b) => dirs[b.d].s - dirs[a.d].s)[0];
    if (fav) opciones.push({ tipo: "autor", meta: 1, director: fav.d, titulo: elegir(fav.cand, rnd).titulo });
    // 6 · Un clásico
    const clasicos = libres.filter(p => anoDe(p) && anoDe(p) < 1980);
    if (clasicos.length) opciones.push({ tipo: "clasico", meta: 1, titulo: elegir(preferirPendientes(clasicos), rnd).titulo });
    mezclar(opciones, rnd).slice(0, 2).forEach(o => retos.push(o));
    return retos;
  }

  function retosDelMes() {
    const mes = hoyIso().slice(0, 7);
    let st = leer("retos_mes", null);
    if (!st || st.mes !== mes || !Array.isArray(st.retos) || !st.retos.length) {
      st = { mes, retos: generarRetos(mes) };
      if (st.retos.length) guardar("retos_mes", st);
    }
    const delMes = vistasDelMes(mes);
    const EJES = (window.AdnCinefilo && AdnCinefilo.EJES) || [];
    const porTitulo = t => P().find(p => p.titulo === t) || null;
    const lista = st.retos.map(r => {
      const sug = r.titulo ? porTitulo(r.titulo) : null;
      let texto = "", sub = "", hechos = 0, icono = "bandera";
      if (r.tipo === "cantidad") {
        texto = "Ve " + pl(r.meta, "título", "títulos") + " este mes"; icono = "claqueta";
        hechos = delMes.length; sub = "Uno más que tu promedio de los últimos meses.";
      } else if (r.tipo === "eje") {
        const e = EJES.find(x => x.id === r.eje);
        if (!e) return null;
        texto = "Sal de tu zona: algo de " + e.nombre.toLowerCase(); icono = "adn";
        hechos = delMes.filter(p => e.re.test(String(p.genero || ""))).length; sub = "Es el rasgo que menos ves.";
      } else if (r.tipo === "pais") {
        // normPais: un reto guardado antes con el nombre en inglés («Belgium») cuenta igual que «Bélgica»
        const destino = typeof normPais === "function" ? normPais(r.pais) : r.pais;
        texto = "Viaja a " + destino; icono = "globo";
        hechos = delMes.filter(p => paisesDe(p).includes(destino)).length; sub = "Todavía no tienes su sello en tu pasaporte.";
      } else if (r.tipo === "pendiente") {
        if (!sug) return null;
        const dias = Math.max(30, Math.round((fechaDeISO(hoyIso()) - fechaDeISO(r.desde)) / 864e5));
        texto = "Rescata «" + r.titulo + "»"; icono = "reloj";
        hechos = delMes.some(p => p.titulo === r.titulo) ? 1 : 0; sub = "Lleva " + dias + " días en tus pendientes.";
      } else if (r.tipo === "autor") {
        texto = "Otra de " + r.director; icono = "megafono";
        hechos = delMes.filter(p => directoresDe(p).includes(r.director)).length; sub = "Es de quien mejor calificas.";
      } else if (r.tipo === "clasico") {
        texto = "Un clásico de antes de 1980"; icono = "rollo";
        hechos = delMes.filter(p => anoDe(p) && anoDe(p) < 1980).length; sub = "Lo de antes también cuenta.";
      } else return null;
      hechos = Math.min(r.meta, hechos);
      const hecho = hechos >= r.meta;
      // La sugerencia solo si sigue sin verse
      const propuesta = sug && !estadoDe(sug).vista && estrenada(sug) ? sug : null;
      return Object.assign({}, r, { texto, sub, hechos, hecho, icono, propuesta });
    }).filter(Boolean);
    if (lista.length && lista.every(r => r.hecho)) {
      const completos = leer("retos_completos", []);
      if (!completos.includes(mes)) { completos.push(mes); guardar("retos_completos", completos); }
    }
    return lista;
  }

  function htmlRetos(r, claseBase) {
    return '<li class="rt-item' + (r.hecho ? " hecho" : "") + '">' +
      '<span class="rt-ico" aria-hidden="true">' + svg(r.hecho ? "bien" : r.icono, 20) + '</span>' +
      '<div class="rt-texto"><b>' + E(r.texto) + '</b>' +
        '<small>' + (r.hecho ? "¡Cumplido!" : E(r.sub)) + (r.meta > 1 ? " · " + r.hechos + " de " + r.meta : "") + '</small>' +
        (r.meta > 1 ? '<span class="rt-barra" aria-hidden="true"><i style="--v:' + (r.hechos / r.meta).toFixed(3) + '"></i></span>' : "") +
        (!r.hecho && r.propuesta ? '<button type="button" class="rt-sug" data-me="abrir-titulo" data-titulo="' + E(r.propuesta.titulo) + '">' + (r.tipo === "pendiente" ? "Ver la ficha" : "Te propongo «" + E(r.propuesta.titulo) + "»") + svg("der", 14) + '</button>' : "") +
      '</div></li>';
  }

  /* =================== Trivia del día =================== */
  function estadoTrivia() { return Object.assign({ racha: 0, mejor: 0, ultima: "", aciertos: 0, jugadas: 0, dia: null }, leer("trivia_estado", {})); }
  function rachaVisible(st) { const hoy = hoyIso(); return st.ultima === hoy || st.ultima === sumarDias(hoy, -1) ? st.racha : 0; }

  const GEN = {
    director(base, todos, rnd) {
      const cand = base.filter(p => directoresDe(p).length);
      if (!cand.length) return null;
      const x = elegir(cand, rnd), ok = directoresDe(x)[0];
      const otros = [...new Set(todos.flatMap(p => directoresDe(p)))].filter(d => !directoresDe(x).includes(d));
      if (otros.length < 3) return null;
      const serie = esSerie(x);
      return armar(rnd, (serie ? "¿Quién creó «" : "¿Quién dirigió «") + x.titulo + "»?", ok, mezclar(otros, rnd).slice(0, 3), x,
        "«" + x.titulo + "» " + (serie ? "la creó " : "la dirigió ") + unir(directoresDe(x).slice(0, 2)) + (anoDe(x) ? " (" + anoDe(x) + ")." : "."));
    },
    ano(base, todos, rnd) {
      const cand = base.filter(p => anoDe(p));
      if (!cand.length) return null;
      const x = elegir(cand, rnd), a = anoDe(x), tope = new Date().getFullYear() + 2;
      const otros = mezclar([-7, -5, -3, -2, -1, 1, 2, 3, 5, 8], rnd).map(d => a + d).filter(v => v <= tope && v > 1880).slice(0, 3);
      if (otros.length < 3) return null;
      return armar(rnd, "¿En qué año se estrenó «" + x.titulo + "»?", String(a), otros.map(String), x, "«" + x.titulo + "» se estrenó en " + a + ".");
    },
    actor(base, todos, rnd) {
      const cand = base.filter(p => repartoDe(p).length);
      if (!cand.length) return null;
      const x = elegir(cand, rnd), actor = elegir(repartoDe(x).slice(0, 3), rnd);
      const otros = todos.filter(p => p !== x && !repartoDe(p).includes(actor) && !directoresDe(p).includes(actor)).map(p => p.titulo);
      if (otros.length < 3) return null;
      return armar(rnd, "¿En cuál de estas actúa " + actor + "?", x.titulo, mezclar(otros, rnd).slice(0, 3), x,
        actor + " actúa en «" + x.titulo + "»" + (anoDe(x) ? " (" + anoDe(x) + ")." : "."), true);
    },
    pais(base, todos, rnd) {
      const cand = base.filter(p => paisesDe(p).length);
      if (!cand.length) return null;
      const x = elegir(cand, rnd), ok = paisesDe(x)[0];
      const otros = [...new Set(todos.flatMap(p => paisesDe(p)))].filter(c => !paisesDe(x).includes(c));
      ["Francia", "Japón", "Reino Unido", "Corea del Sur", "Italia", "Argentina", "España", "México", "Alemania", "Estados Unidos"].forEach(c => { if (!otros.includes(c) && !paisesDe(x).includes(c)) otros.push(c); });
      return armar(rnd, "¿De qué país es «" + x.titulo + "»?", ok, mezclar(otros, rnd).slice(0, 3), x, "«" + x.titulo + "» es de " + unir(paisesDe(x)) + ".");
    },
    primero(base, todos, rnd) {
      const conAno = mezclar((base.length >= 4 ? base : todos).filter(p => anoDe(p)), rnd);
      const elegidas = [], anos = new Set();
      conAno.forEach(p => { if (elegidas.length < 4 && !anos.has(anoDe(p))) { elegidas.push(p); anos.add(anoDe(p)); } });
      if (elegidas.length < 4) return null;
      const x = elegidas.slice().sort((a, b) => anoDe(a) - anoDe(b))[0];
      return armar(rnd, "¿Cuál se estrenó primero?", x.titulo, elegidas.filter(p => p !== x).map(p => p.titulo), x,
        elegidas.slice().sort((a, b) => anoDe(a) - anoDe(b)).map(p => "«" + p.titulo + "» (" + anoDe(p) + ")").join(", ") + ".", true);
    },
    duracion(base, todos, rnd) {
      const cand = base.filter(p => !esSerie(p) && minutos(p) >= 60);
      if (!cand.length) return null;
      const x = elegir(cand, rnd), m = minutos(x);
      const otros = mezclar([-35, -20, -10, 10, 15, 25, 40], rnd).map(d => m + d).filter(v => v >= 60).slice(0, 3);
      if (otros.length < 3) return null;
      return armar(rnd, "¿Cuánto dura «" + x.titulo + "»?", duracionTexto(m), otros.map(duracionTexto), x, "«" + x.titulo + "» dura " + duracionTexto(m) + ".");
    }
  };
  function armar(rnd, texto, ok, otros, p, explica, sonTitulos) {
    const opciones = mezclar([ok].concat(otros), rnd);
    return { texto, opciones, correcta: opciones.indexOf(ok), titulo: p.titulo, explica, sonTitulos: !!sonTitulos };
  }
  function preguntaDe(fecha) {
    const todos = P().filter(p => p.titulo);
    if (todos.length < 6) return null;
    const rnd = azar("trivia|" + fecha);
    const vistos = todos.filter(p => estadoDe(p).vista);
    const base = vistos.length >= 4 ? vistos : todos;
    for (const t of mezclar(Object.keys(GEN), rnd)) {
      const q = GEN[t](base, todos, rnd);
      if (q) return Object.assign({ tipo: t, fecha }, q);
    }
    return null;
  }
  function responderTrivia(i) {
    const hoy = hoyIso(), q = preguntaDe(hoy), st = estadoTrivia();
    if (!q || (st.dia && st.dia.fecha === hoy)) return;
    const ok = i === q.correcta;
    st.racha = st.ultima === sumarDias(hoy, -1) ? st.racha + 1 : 1;
    st.mejor = Math.max(st.mejor || 0, st.racha);
    st.ultima = hoy;
    st.jugadas = (st.jugadas || 0) + 1;
    if (ok) st.aciertos = (st.aciertos || 0) + 1;
    // La pregunta se guarda con la respuesta: si el catálogo cambia durante el día, lo que ves no cambia
    st.dia = { fecha: hoy, elegida: i, ok, q: { texto: q.texto, opciones: q.opciones, correcta: q.correcta, titulo: q.titulo, explica: q.explica, sonTitulos: q.sonTitulos } };
    guardar("trivia_estado", st);
  }

  /* =================== Seis grados =================== */
  function grafo() {
    const porPersona = new Map(), personas = new Map();
    P().forEach(p => {
      const lista = [];
      directoresDe(p).forEach(n => lista.push({ k: n.toLowerCase(), nombre: n, rol: "dir" }));
      repartoDe(p).slice(0, 10).forEach(n => lista.push({ k: n.toLowerCase(), nombre: n, rol: "act" }));
      personas.set(p.titulo, lista);
      lista.forEach(x => { if (!porPersona.has(x.k)) porPersona.set(x.k, []); porPersona.get(x.k).push(p); });
    });
    return { porPersona, personas };
  }
  // Recorrido por anchura: devuelve las distancias desde «a» y cómo se llegó a cada título
  function recorrer(g, a, b) {
    const previo = new Map([[a.titulo, null]]), dist = new Map([[a.titulo, 0]]);
    const cola = [a];
    for (let k = 0; k < cola.length; k++) {
      const x = cola[k];
      for (const per of g.personas.get(x.titulo) || []) {
        for (const y of g.porPersona.get(per.k) || []) {
          if (previo.has(y.titulo)) continue;
          previo.set(y.titulo, { desde: x, k: per.k });
          dist.set(y.titulo, dist.get(x.titulo) + 1);
          if (b && y.titulo === b.titulo) return { previo, dist };
          cola.push(y);
        }
      }
    }
    return { previo, dist };
  }
  function camino(a, b) {
    if (a.titulo === b.titulo) return [];
    const g = grafo(), { previo } = recorrer(g, a, b);
    if (!previo.has(b.titulo)) return null;
    const pasos = [];
    let t = b;
    while (previo.get(t.titulo)) {
      const { desde, k } = previo.get(t.titulo);
      const enA = (g.personas.get(desde.titulo) || []).find(x => x.k === k), enB = (g.personas.get(t.titulo) || []).find(x => x.k === k);
      pasos.unshift({ de: desde, a: t, nombre: (enA || enB).nombre, rolA: enA ? enA.rol : "act", rolB: enB ? enB.rol : "act" });
      t = desde;
    }
    return pasos;
  }
  function parSorpresa() {
    const todos = P();
    if (todos.length < 3) return null;
    const g = grafo();
    const base = todos.filter(p => estadoDe(p).vista);
    const desde = mezclar(base.length >= 2 ? base : todos, Math.random);
    for (const a of desde.slice(0, 14)) {
      const { dist } = recorrer(g, a, null);
      const lejos = [...dist.entries()].filter(([, d]) => d >= 2).sort((x, y) => y[1] - x[1]);
      const pool = lejos.filter(([, d]) => d <= 4);
      const elegido = (pool.length ? pool : lejos)[0];
      if (elegido) {
        const candidatos = (pool.length ? pool : lejos).filter(([, d]) => d === elegido[1]);
        const t = candidatos[Math.floor(Math.random() * candidatos.length)][0];
        return [a, todos.find(p => p.titulo === t)];
      }
    }
    const a = desde[0];
    const { dist } = recorrer(g, a, null);
    const uno = [...dist.entries()].find(([t, d]) => d === 1);
    return uno ? [a, todos.find(p => p.titulo === uno[0])] : null;
  }
  function fotoDe(nombre) {
    for (const p of P()) {
      if (!p.fotos_reparto) continue;
      try { const m = JSON.parse(p.fotos_reparto); if (m && m[nombre]) return m[nombre]; } catch (e) {}
    }
    return "";
  }
  const ROL = (a, b) => a === "dir" && b === "dir" ? "dirigió las dos" : a === "act" && b === "act" ? "actúa en las dos" : a === "dir" ? "dirigió la primera y actúa en la segunda" : "actúa en la primera y dirigió la segunda";

  /* =================== Hojas =================== */
  const { hoja, abrirHoja, cerrarHoja, imgPoster } = Memoria;

  function abrirLogros() {
    const el = hoja("logrosHoja", "Logros y retos");
    pintarLogros(el);
    abrirHoja(el);
    const t = el.querySelector(".or-titulo");
    if (t) t.focus({ preventScroll: true });
  }
  function pintarLogros(el) {
    const lista = evaluarLogros(false, true);
    const hechos = lista.filter(l => l.ok).length;
    const retos = retosDelMes();
    const orden = lista.slice().sort((a, b) => (b.ok - a.ok) || (a.ok ? (b.fecha || "").localeCompare(a.fecha || "") : (b.v / b.meta) - (a.v / a.meta)));
    const mes = MES(new Date().getMonth());
    el.querySelector(".or-cuerpo").innerHTML =
      '<h2 class="or-titulo" id="logrosHojaTitulo" tabindex="-1">Tus logros</h2>' +
      '<p class="or-sub lg-sub">' + hechos + ' de ' + lista.length + ' medallas</p>' +
      '<span class="lg-total" aria-hidden="true"><i style="--v:' + (hechos / lista.length).toFixed(3) + '"></i></span>' +
      (retos.length ? '<h3 class="or-sub-chico">Tus retos de ' + E(mes) + '</h3>' +
        '<p class="lg-ayuda">Hechos para ti con lo que ves (y lo que no). Cambian cada mes.</p>' +
        '<ul class="rt-lista">' + retos.map(r => htmlRetos(r)).join("") + '</ul>' : "") +
      '<h3 class="or-sub-chico">Medallas</h3>' +
      '<ul class="lg-grid">' + orden.map(l =>
        '<li class="lg-item' + (l.ok ? " ok nivel-" + l.nivel : "") + '">' +
          medalla(l, 64) +
          '<b>' + E(l.nombre) + '</b>' +
          '<small>' + E(l.desc) + '</small>' +
          '<span class="lg-estado">' + (l.ok ? NIVEL_NOMBRE[l.nivel] + (l.fecha ? " · " + E(fechaCorta(l.fecha)) : "") : l.v + " de " + l.meta) + '</span>' +
        '</li>').join("") + '</ul>';
  }

  function abrirTrivia() {
    const el = hoja("triviaHoja", "Trivia del día");
    pintarTrivia(el);
    abrirHoja(el);
    const t = el.querySelector(".or-titulo");
    if (t) t.focus({ preventScroll: true });
  }
  function pintarTrivia(el, recien) {
    const hoy = hoyIso(), st = estadoTrivia();
    const q = st.dia && st.dia.fecha === hoy && st.dia.q ? st.dia.q : preguntaDe(hoy);
    const cuerpo = el.querySelector(".or-cuerpo");
    if (!q) {
      cuerpo.innerHTML = '<h2 class="or-titulo" id="triviaHojaTitulo" tabindex="-1">Trivia del día</h2><p class="or-sub">Cuando tu catálogo tenga unos cuantos títulos más, aquí tendrás una pregunta nueva cada día.</p>';
      return;
    }
    const resp = st.dia && st.dia.fecha === hoy ? st.dia : null;
    const racha = rachaVisible(st);
    const opciones = q.opciones.map((o, i) => {
      let clase = "tv-op", icono = "";
      if (resp) {
        if (i === q.correcta) { clase += " correcta"; icono = svg("bien", 18); }
        else if (i === resp.elegida) { clase += " incorrecta"; icono = svg("mal", 18); }
      }
      const etiqueta = resp && i === q.correcta ? ", respuesta correcta" : resp && i === resp.elegida ? ", tu respuesta" : "";
      return '<button type="button" class="' + clase + '" data-me="trivia-op" data-i="' + i + '"' + (resp ? ' aria-disabled="true"' : "") + ' aria-label="' + E(o + etiqueta) + '">' +
        '<span class="tv-letra" aria-hidden="true">' + "ABCD"[i] + '</span><span class="tv-texto">' + E(q.sonTitulos ? "«" + o + "»" : o) + '</span>' + icono + '</button>';
    }).join("");
    cuerpo.innerHTML =
      '<p class="tv-fecha">' + E(cap(new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }))) + ' · de tu catálogo</p>' +
      '<h2 class="or-titulo tv-pregunta" id="triviaHojaTitulo" tabindex="-1">' + E(q.texto) + '</h2>' +
      '<div class="tv-opciones" role="group" aria-labelledby="triviaHojaTitulo">' + opciones + '</div>' +
      '<div class="tv-resultado" aria-live="polite">' + (resp ?
        '<p class="tv-veredicto ' + (resp.ok ? "si" : "no") + '">' + svg(resp.ok ? "bien" : "mal", 20) + '<b>' + (resp.ok ? "¡Correcto!" : "Esta vez no.") + '</b></p>' +
        '<p class="tv-explica">' + E(q.explica) + '</p>' +
        '<button type="button" class="or-secundario tv-ficha" data-me="abrir-titulo" data-titulo="' + E(q.titulo) + '">Ver la ficha de «' + E(q.titulo) + '»</button>' +
        '<p class="tv-manana">Vuelve mañana por otra pregunta.</p>' : "") + '</div>' +
      '<div class="tv-racha"><span class="tv-llama' + (racha ? " viva" : "") + '" aria-hidden="true">' + svg("llama", 22) + '</span>' +
        '<span><b>' + (racha ? "Racha de " + pl(racha, "día", "días") : "Empieza tu racha hoy") + '</b>' +
        '<small>' + (st.jugadas ? pl(st.aciertos || 0, "acierto", "aciertos") + " de " + pl(st.jugadas, "pregunta", "preguntas") + " · tu mejor racha: " + pl(st.mejor || 0, "día", "días") : "Una pregunta al día sobre tu propio catálogo.") + '</small></span></div>';
    if (recien) {
      const v = cuerpo.querySelector(".tv-veredicto");
      if (v) { v.setAttribute("tabindex", "-1"); v.focus({ preventScroll: true }); v.scrollIntoView({ block: "nearest" }); }
    }
  }

  function abrirGrados(a, b) {
    const el = hoja("gradosHoja", "Seis grados");
    const todos = P();
    const par = a && b ? [a, b] : parSorpresa();
    el.querySelector(".or-cuerpo").innerHTML =
      '<h2 class="or-titulo" id="gradosHojaTitulo" tabindex="-1">¿Cómo se conectan?</h2>' +
      '<p class="or-sub">Elige dos títulos de tu catálogo y te muestro el camino más corto entre ellos a través de su reparto y su dirección.</p>' +
      '<div class="seis-campos">' +
        '<label class="seis-campo"><span>Desde</span><input type="text" id="seisDesde" list="seisTitulos" autocomplete="off" enterkeyhint="go" value="' + E(par ? par[0].titulo : "") + '"></label>' +
        '<button type="button" class="seis-cambiar" data-me="grados-cambiar" aria-label="Intercambiar los títulos">' + svg("cambiar", 18) + '</button>' +
        '<label class="seis-campo"><span>Hasta</span><input type="text" id="seisHasta" list="seisTitulos" autocomplete="off" enterkeyhint="go" value="' + E(par ? par[1].titulo : "") + '"></label>' +
        '<datalist id="seisTitulos">' + todos.map(p => '<option value="' + E(p.titulo) + '">').join("") + '</datalist>' +
      '</div>' +
      '<div class="or-pie"><button type="button" class="or-empezar" data-me="grados-conectar">Conectar</button>' +
        '<button type="button" class="or-secundario" data-me="grados-azar">Sorpréndeme</button></div>' +
      '<div class="seis-resultado" aria-live="polite"></div>';
    abrirHoja(el);
    if (par) conectar(el, true);
    const t = el.querySelector(".or-titulo");
    if (t) t.focus({ preventScroll: true });
  }
  function buscarTitulo(texto) {
    const n = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
    const t = n(texto);
    if (!t) return null;
    const todos = P();
    return todos.find(p => n(p.titulo) === t) || todos.find(p => n(p.titulo).startsWith(t)) || todos.find(p => n(p.titulo).includes(t)) || null;
  }
  function conectar(el, inicial) {
    const res = el.querySelector(".seis-resultado");
    const a = buscarTitulo(el.querySelector("#seisDesde").value), b = buscarTitulo(el.querySelector("#seisHasta").value);
    if (!a || !b) { res.innerHTML = '<p class="seis-nada">' + (!a ? "No encuentro el primer título en tu catálogo." : "No encuentro el segundo título en tu catálogo.") + '</p>'; return; }
    el.querySelector("#seisDesde").value = a.titulo;
    el.querySelector("#seisHasta").value = b.titulo;
    if (a.titulo === b.titulo) { res.innerHTML = '<p class="seis-nada">Es el mismo título: elige dos distintos.</p>'; return; }
    const pasos = camino(a, b);
    if (!pasos) {
      res.innerHTML = '<p class="seis-grados"><b>∞</b> Sin conexión</p><p class="seis-nada">En tu catálogo nadie une «' + E(a.titulo) + '» con «' + E(b.titulo) + '» (todavía). Cada título nuevo agrega caminos.</p>';
      return;
    }
    const peli = p => '<li class="seis-peli"><button type="button" data-me="abrir-titulo" data-titulo="' + E(p.titulo) + '">' + imgPoster(p, "w92", "seis-poster") +
      '<span><b>' + E(p.titulo) + '</b><small>' + E([anoDe(p) || "", esSerie(p) ? "Serie" : "Película"].filter(Boolean).join(" · ")) + '</small></span></button></li>';
    const enlace = s => {
      const foto = typeof datosLimitados === "function" && datosLimitados() ? "" : fotoDe(s.nombre);
      return '<li class="seis-enlace"><span class="seis-avatar" aria-hidden="true">' + (foto ? '<img src="' + E(foto) + '" alt="" loading="lazy">' : E(typeof inicialesDe === "function" ? inicialesDe(s.nombre) : s.nombre.slice(0, 2))) + '</span>' +
        '<span><b>' + E(s.nombre) + '</b><small>' + ROL(s.rolA, s.rolB) + '</small></span></li>';
    };
    let html = peli(a);
    pasos.forEach(s => { html += enlace(s) + peli(s.a); });
    res.innerHTML = '<p class="seis-grados"><b>' + pasos.length + '</b> ' + (pasos.length === 1 ? "grado de separación" : "grados de separación") + '</p><ol class="seis-cadena">' + html + '</ol>';
    if (!inicial) guardar("grados_conexiones", (Number(leer("grados_conexiones", 0)) || 0) + 1);
  }

  /* =================== En Inicio: mosaicos y aviso =================== */
  function tiles() {
    if (!P().length) return "";
    const tile = (clase, accion, icono, titulo, sub) =>
      '<button type="button" class="me-tile ' + clase + '" data-me="' + accion + '"><span class="me-ico" aria-hidden="true">' + svg(icono, 22) + '</span>' +
      '<span class="me-tile-texto"><strong>' + titulo + '</strong><span class="me-sub">' + sub + '</span></span></button>';
    let html = "";
    if (juegoOn()) {
      const lista = evaluarLogros(false, true), hechos = lista.filter(l => l.ok).length;
      const retos = retosDelMes(), retosHechos = retos.filter(r => r.hecho).length;
      const st = estadoTrivia(), racha = rachaVisible(st), jugadaHoy = st.dia && st.dia.fecha === hoyIso();
      html += tile("me-tile-logros", "logros", "medalla", "Logros", E(hechos + " de " + lista.length + " medallas"));
      if (retos.length) html += tile("me-tile-retos", "logros", "bandera", "Retos de " + E(MES(new Date().getMonth())), E(retosHechos + " de " + retos.length + " cumplidos"));
      html += tile("me-tile-trivia", "trivia", "foco", "Trivia del día", jugadaHoy ? E("Racha de " + pl(racha, "día", "días")) : racha ? E("Racha de " + pl(racha, "día", "días") + " · ¡juega hoy!") : "Una pregunta nueva");
    }
    html += tile("me-tile-grados", "grados", "enlace", "Seis grados", "¿Cómo se conectan dos títulos?");
    return html;
  }

  function avisos() {
    if (!juegoOn()) return [];
    const hoy = hoyIso(), st = estadoTrivia();
    if (st.dia && st.dia.fecha === hoy) return [];
    const q = preguntaDe(hoy);
    if (!q) return [];
    const racha = rachaVisible(st);
    return [{ id: "trivia:" + hoy, tipo: "trivia", prioridad: 24, trivia: true, hasta: hoy,
      html: "<b>Trivia del día</b> · " + E(q.texto) + (racha ? " Llevas " + E(pl(racha, "día", "días")) + " de racha." : ""), accion: "Jugar" }];
  }

  function accion(b, hojaEl) {
    const a = b.dataset.me;
    if (a === "logros") { abrirLogros(); return true; }
    if (a === "trivia") { abrirTrivia(); return true; }
    if (a === "grados") { abrirGrados(); return true; }
    if (a === "abrir-titulo") {
      const p = P().find(x => x.titulo === b.dataset.titulo);
      if (hojaEl) cerrarHoja(hojaEl, true);
      // Desde Estadísticas (Año y reto): cierra el panel antes de abrir la ficha
      else if (b.closest("#statsModal") && typeof cerrarEstadisticas === "function") cerrarEstadisticas();
      if (p && typeof abrirDetalle === "function") { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); }
      return true;
    }
    if (!hojaEl) return false;
    if (a === "trivia-op") {
      if (b.getAttribute("aria-disabled") === "true") return true;
      responderTrivia(Number(b.dataset.i));
      pintarTrivia(hojaEl, true);
      evaluarLogros(true);
      if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }
      Memoria.pintar();
      return true;
    }
    if (a === "grados-conectar") { conectar(hojaEl); evaluarLogros(true); return true; }
    if (a === "grados-azar") {
      const par = parSorpresa();
      if (par) { hojaEl.querySelector("#seisDesde").value = par[0].titulo; hojaEl.querySelector("#seisHasta").value = par[1].titulo; conectar(hojaEl, true); }
      return true;
    }
    if (a === "grados-cambiar") {
      const x = hojaEl.querySelector("#seisDesde"), y = hojaEl.querySelector("#seisHasta");
      [x.value, y.value] = [y.value, x.value];
      return true;
    }
    return false;
  }
  // Enter en los campos de Seis grados conecta
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.closest || !e.target.closest("#gradosHoja .seis-campo input")) return;
    e.preventDefault();
    const el = document.getElementById("gradosHoja");
    conectar(el);
    evaluarLogros(true);
  });

  // El «Reto del mes» de Actividad y de Estadísticas (app-05e) muestra ahora los retos hechos para ti
  if (typeof window.renderRetoMes === "function") {
    const original = window.renderRetoMes;
    window.renderRetoMes = function () {
      const sec = document.getElementById("retoMes");
      let retos = [];
      try { if (juegoOn()) retos = retosDelMes(); } catch (e) { retos = []; }
      if (!sec || !retos.length || !juegoOn()) return original.apply(this, arguments);
      const hechos = retos.filter(r => r.hecho).length;
      sec.style.display = "block";
      sec.innerHTML = '<div class="reto-caja rt-caja' + (hechos === retos.length ? " listo" : "") + '">' +
        '<div class="reto-titulo">🏆 Tus retos de ' + E(MES(new Date().getMonth())) + '</div>' +
        '<div class="meta">' + hechos + ' de ' + retos.length + ' cumplidos · hechos para ti con lo que ves</div>' +
        '<ul class="rt-lista rt-claro">' + retos.map(r => htmlRetos(r)).join("") + '</ul>' +
        '<button type="button" class="pildora" data-me="logros">Ver tus logros</button></div>';
    };
  }
  // Al prender o apagar «Juegos» en Ajustes, Inicio y la bandeja se actualizan al momento
  const interruptor = document.getElementById("juegoOn");
  if (interruptor) interruptor.addEventListener("change", () => setTimeout(() => {
    Memoria.pintar();
    if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }
  }, 0));

  if (window.Nucleo && Nucleo.on) Nucleo.on("marcas:cambiadas", () => {
    try { evaluarLogros(true); } catch (e) {}
    const el = document.getElementById("logrosHoja");
    if (el && !el.hidden) pintarLogros(el);
  });
  // Al entrar: guarda los logros que ya tenías (sin avisar) cuando llegan los datos
  let listo = false;
  const intentar = () => { if (listo || !P().length) return; listo = true; try { evaluarLogros(false); } catch (e) {} };
  const pintarOriginal = window.pintar;
  if (typeof pintarOriginal === "function") {
    window.pintar = function () { const r = pintarOriginal.apply(this, arguments); intentar(); return r; };
  }
  intentar();

  window.MemoriaExtra = { tiles, accion };
  window.Juegos = { abrirLogros, abrirTrivia, abrirGrados, evaluarLogros, retosDelMes, preguntaDe, avisos, camino, estadoTrivia };
  Memoria.pintar();
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("juegos", { version: "1.0", emite: [], escucha: ["marcas:cambiadas"] });
})();
