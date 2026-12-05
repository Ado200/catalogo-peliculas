/* ===== Fase 3 · Módulo «cerebro»: un solo modelo de tus gustos =====
   Recomendaciones, el Oráculo, Tu Hoy y la ficha leen de aquí qué tanto va contigo cada título.

   Cómo aprende (todo en tu navegador, con tus marcas):
   - Tus estrellas cuentan respecto a TU promedio: si sueles dar 4★, un 3★ resta y un 5★ suma mucho.
   - Vistas sin calificar suman poquito; descartadas restan; «Otra» (rechazos recientes) resta un poco.
   - Señales: género, director, reparto principal, década, país, duración y tipo (película o serie).
   - Lo muy común pesa menos («Drama» está en casi todo); lo raro y repetido pesa más.
   - Con pocos datos se es prudente: cada rasgo necesita varias películas para pesar de verdad.

   Interfaz: Cerebro.afinidad(p) → { pct, puntaje, razones, contra, desglose } · Cerebro.recomendaciones(n)
             Cerebro.modelo() · Cerebro.listo() · Cerebro.invalidar()
   Reemplaza el cálculo de calcularRecomendaciones (app-02b) y conserva su forma y sus exclusiones. ===== */
(function () {
  const PESO_TIPO = { director: 1, actor: .55, genero: .8, decada: .3, pais: .35, duracion: .25, tipo: .2 };
  const ETIQUETA = { director: "Director", actor: "Actor", genero: "Género", decada: "Década", pais: "País", duracion: "Duración", tipo: "Tipo" };
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []) || [];
  const M = () => (window.Nucleo ? Nucleo.datos.marcas() : {}) || {};
  const limpiar = s => String(s || "").trim();
  const lista = s => String(s || "").split(",").map(limpiar).filter(Boolean);

  function minutos(p) {
    const s = String((p && p.duracion) || "");
    const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*min/i);
    if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    const n = s.match(/^\s*(\d+)\s*$/);
    return n ? Number(n[1]) : 0;
  }
  const serie = p => (typeof esSerie === "function" ? esSerie(p) : /serie/i.test(String(p.tipo || "")));
  function paises(p) {
    if (typeof paisesDe === "function") { try { return paisesDe(p); } catch (e) {} }
    return String(p.pais || "").split(/[,\/]/).map(limpiar).filter(Boolean);
  }

  // Rasgos de un título: [tipo, valor]
  function rasgos(p) {
    const out = [];
    lista(p.genero).forEach(g => out.push(["genero", g]));
    lista(p.director).forEach(d => out.push(["director", d]));
    lista(p.reparto).slice(0, 4).forEach(a => out.push(["actor", a]));
    const anio = parseInt(p["año"] || p.anio, 10);
    if (anio > 1900) out.push(["decada", Math.floor(anio / 10) * 10 + ""]);
    paises(p).slice(0, 2).forEach(c => out.push(["pais", c]));
    if (serie(p)) out.push(["tipo", "serie"]);
    else {
      out.push(["tipo", "película"]);
      const min = minutos(p);
      if (min) out.push(["duracion", min < 100 ? "corta" : min <= 140 ? "media" : "larga"]);
    }
    return out;
  }
  const clave = (t, v) => t + "|" + v;

  function rechazos() {
    try {
      const r = JSON.parse(localStorage.getItem("rechazos_otra") || "{}");
      const limite = Date.now() - 30 * 864e5;
      return new Set(Object.keys(r).filter(t => r[t] >= limite));
    } catch (e) { return new Set(); }
  }

  /* ---------- Modelo (se recalcula solo si cambian tus marcas o el catálogo) ---------- */
  let cache = null, firmaCache = "";
  function firma() {
    const m = M();
    let s = P().length + ":";
    for (const t in m) { const o = m[t]; s += t.length + (o.vista ? "v" : "") + (o.estrellas || 0) + (o.descartada ? "d" : "") + ","; }
    try { s += localStorage.getItem("rechazos_otra") || ""; } catch (e) {}
    return s;
  }

  function construir(hastaIso) {
    const pelis = P(), marcas = M();
    const N = pelis.length || 1;
    const df = {};
    pelis.forEach(p => new Set(rasgos(p).map(([t, v]) => clave(t, v))).forEach(k => { df[k] = (df[k] || 0) + 1; }));

    // Tu promedio y su dispersión
    const notas = [];
    pelis.forEach(p => {
      const o = marcas[p.titulo] || {};
      if (!o.estrellas) return;
      if (hastaIso && (typeof fechaVistaDe === "function" ? (fechaVistaDe(o) || "") : "") > hastaIso) return;
      notas.push(Number(o.estrellas));
    });
    const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 3.5;
    const sd = notas.length > 1 ? Math.sqrt(notas.reduce((a, b) => a + (b - media) ** 2, 0) / notas.length) : 1;
    const escala = Math.max(.75, sd);

    const rech = hastaIso ? new Set() : rechazos();
    const suma = {}, cuenta = {}, fuentes = {};
    let senales = 0;
    pelis.forEach(p => {
      const o = marcas[p.titulo] || {};
      let w = 0, estrellas = Number(o.estrellas) || 0;
      if (hastaIso && o.vista) {
        const f = typeof fechaVistaDe === "function" ? fechaVistaDe(o) : "";
        if (f && f > hastaIso) return;
      }
      if (estrellas) w = Math.max(-2, Math.min(2, (estrellas - media) / escala)) + .15;
      else if (o.vista) w = .25;
      else if (o.descartada) w = -1;
      else if (rech.has(p.titulo) && !o.pendiente) w = -.35;
      if (!w) return;
      senales++;
      rasgos(p).forEach(([t, v]) => {
        const k = clave(t, v);
        suma[k] = (suma[k] || 0) + w;
        cuenta[k] = (cuenta[k] || 0) + 1;
        (fuentes[k] = fuentes[k] || []).push({ titulo: p.titulo, estrellas, w });
      });
    });

    const perfil = {};
    Object.keys(suma).forEach(k => {
      const rareza = Math.log((N + 1) / ((df[k] || 0) + 1)) / Math.log(N + 1);   // 0 = está en todo, 1 = única
      const fuerza = suma[k] / (cuenta[k] + 1.5);                                    // prudente con pocos datos
      perfil[k] = { valor: fuerza, rareza: .35 + .65 * rareza, n: cuenta[k], fuentes: fuentes[k].sort((a, b) => b.w - a.w) };
    });

    // Duración típica de lo que más te gustó
    const largas = pelis.filter(p => (Number((marcas[p.titulo] || {}).estrellas) || 0) >= Math.max(4, Math.round(media)) && !serie(p)).map(minutos).filter(Boolean);
    const durFavorita = largas.length ? largas.reduce((a, b) => a + b, 0) / largas.length : 0;

    // Lo que ya conoces (para «salir de tu zona»)
    const conocidos = { pais: new Set(), decada: new Set() };
    pelis.forEach(p => {
      if (!(marcas[p.titulo] || {}).vista) return;
      rasgos(p).forEach(([t, v]) => { if (conocidos[t]) conocidos[t].add(v); });
    });

    return { media, sd, calificadas: notas.length, senales, perfil, durFavorita, conocidos };
  }

  function modelo() {
    const f = firma();
    if (!cache || f !== firmaCache) { cache = construir(); firmaCache = f; }
    return cache;
  }
  const listo = () => { const m = modelo(); return m.calificadas >= 3 || m.senales >= 6; };

  /* ---------- Afinidad de un título ---------- */
  function fuenteTexto(f) {
    if (!f) return "";
    return f.estrellas ? "le diste " + f.estrellas + "★ a «" + f.titulo + "»" : "viste «" + f.titulo + "»";
  }
  function razonDe(t, v, info, p, mod) {
    const f = info.fuentes[0];
    switch (t) {
      case "director": return "dirige " + v + " (" + fuenteTexto(f) + ")";
      case "actor": return "con " + v + " (" + fuenteTexto(f) + ")";
      case "genero": {
        const est = info.fuentes.filter(x => x.estrellas);
        const prom = est.length ? est.reduce((a, b) => a + b.estrellas, 0) / est.length : 0;
        return prom ? v + ": tu promedio " + prom.toFixed(1) + " ★" : v + ", como «" + f.titulo + "»";
      }
      case "decada": return "de los " + (v >= 2000 ? v : String(v).slice(2)) + ", una década que te gusta";
      case "pais": return "de " + v + ", como «" + f.titulo + "»";
      case "duracion": {
        const min = minutos(p);
        if (mod.durFavorita && min) return min < mod.durFavorita - 10 ? "dura menos que tu promedio" : min > mod.durFavorita + 10 ? "larga, como las que más te gustan" : "dura lo que te gusta";
        return "";
      }
      default: return "";
    }
  }
  function contraDe(t, v, info) {
    const f = info.fuentes[info.fuentes.length - 1];
    if (!f) return "";
    if (t === "director") return v + " no te convenció en «" + f.titulo + "»";
    if (t === "actor") return v + " no te convenció en «" + f.titulo + "»";
    if (t === "genero") return "el " + v.toLowerCase() + " no suele gustarte";
    return "";
  }

  function afinidad(p) {
    const mod = modelo();
    if (!p) return null;
    const aportes = [];
    let total = 0, nRasgos = 0;
    rasgos(p).forEach(([t, v]) => {
      nRasgos++;
      const info = mod.perfil[clave(t, v)];
      if (!info) return;
      const a = info.valor * info.rareza * PESO_TIPO[t];
      total += a;
      aportes.push({ t, v, a, info });
    });
    const puntaje = total / Math.sqrt(Math.max(1, nRasgos / 6));
    const pct = Math.max(5, Math.min(99, Math.round(50 + 49 * Math.tanh(puntaje * 4))));
    aportes.sort((x, y) => y.a - x.a);
    const razones = [], tiposUsados = new Set();
    aportes.filter(x => x.a > .04).forEach(x => {
      if (razones.length >= 2 || tiposUsados.has(x.t)) return;
      const r = razonDe(x.t, x.v, x.info, p, mod);
      if (r) { razones.push(r); tiposUsados.add(x.t); }
    });
    const peor = aportes.slice().reverse().find(x => x.a < -.06);
    const contra = peor ? contraDe(peor.t, peor.v, peor.info) : "";
    const desglose = aportes.filter(x => Math.abs(x.a) > .02).map(x => ({
      etiqueta: ETIQUETA[x.t] + " " + x.v,
      puntos: Math.round(x.a * 10) || (x.a > 0 ? 1 : -1),
      fuentes: x.a > 0
        ? x.info.fuentes.filter(f => f.w > 0).map(f => ({ titulo: f.titulo, estrellas: f.estrellas || 0 }))
        : x.info.fuentes.filter(f => f.w < 0).map(f => ({ titulo: f.titulo, estrellas: f.estrellas || 0 }))
    })).filter(d => d.fuentes.length);
    return { pct, puntaje, razones, contra, desglose };
  }

  // «92 % para ti: dirige Villeneuve (le diste 5★ a «Dune») y dura menos que tu promedio»
  function frase(p) {
    const a = afinidad(p);
    if (!a || !listo()) return null;
    const txt = a.razones.length ? a.razones.join(" y ") : "";
    return { pct: a.pct, texto: txt, contra: a.contra };
  }

  /* ---------- Recomendaciones (misma forma que app-02b) ---------- */
  function recomendaciones(n) {
    n = n || 6;
    const mod = modelo();
    if (!mod.senales) return [];
    const marcas = M();
    const candidatas = [];
    P().forEach(p => {
      const o = marcas[p.titulo] || {};
      if (o.vista || o.pendiente || o.descartada || o.estrellas) return;
      const a = afinidad(p);
      if (!a) return;
      candidatas.push({ p, a });
    });
    candidatas.sort((x, y) => y.a.puntaje - x.a.puntaje || String(x.p.titulo).localeCompare(String(y.p.titulo), "es"));
    const buenas = candidatas.filter(c => c.a.puntaje > .02);
    const elegidas = buenas.slice(0, n);
    // Diversidad: de cada 5, una te saca de tu zona (un país o una década que no has visto)
    if (elegidas.length >= 4) {
      const nueva = candidatas.find(c => !elegidas.includes(c) && c.a.puntaje > -.05 && rasgos(c.p).some(([t, v]) => (t === "pais" || t === "decada") && mod.conocidos[t] && !mod.conocidos[t].has(v)));
      if (nueva) {
        const r = rasgos(nueva.p).find(([t, v]) => (t === "pais" || t === "decada") && !mod.conocidos[t].has(v));
        nueva.zona = r[0] === "pais" ? "Para salir de tu zona: nunca has visto algo de " + r[1] : "Para salir de tu zona: una década que no has explorado (" + r[1] + "s)";
        elegidas.splice(Math.min(4, elegidas.length), elegidas.length >= n ? 1 : 0, nueva);
      }
    }
    return elegidas.slice(0, n).map(c => {
      const pos = c.a.desglose.filter(d => d.puntos > 0);
      const razon = c.zona || (c.a.razones[0] ? c.a.pct + " % para ti: " + c.a.razones[0] : c.a.pct + " % para ti");
      return {
        p: c.p, puntaje: Math.round(c.a.puntaje * 100) / 10, razon, pct: c.a.pct, razones: c.a.razones, zona: !!c.zona,
        desglose: c.a.desglose.length ? c.a.desglose : pos
      };
    });
  }

  // Sustituye el cálculo de app-02b, conservando los criterios excluidos («No me interesa»)
  if (typeof calcularRecomendaciones === "function") {
    const anterior = calcularRecomendaciones;
    calcularRecomendaciones = function () {
      let lista;
      try { lista = recomendaciones(10); } catch (e) { return anterior(); }
      if (!lista.length) return anterior();
      try {
        if (typeof TIPOS_EXCL !== "undefined" && typeof excluidos === "function" && typeof valoresDe === "function") {
          const ex = {};
          TIPOS_EXCL.forEach(t => { ex[t] = excluidos(t); });
          lista = lista.filter(r => !TIPOS_EXCL.some(t => valoresDe(r.p, t).some(v => ex[t].has(v))));
        }
      } catch (e) {}
      return lista.slice(0, 6);
    };
  }
  // La frase de «¿Por qué?» entiende también las razones nuevas
  if (typeof fraseRecomendacion === "function") {
    const fraseAnterior = fraseRecomendacion;
    fraseRecomendacion = function (r) {
      if (r && r.zona) return r.razon + ". Una sugerencia distinta para ampliar tu mapa.";
      if (r && r.razones && r.razones.length) {
        const t = "Coincide " + r.pct + " % con tus gustos: " + r.razones.join(" y ") + ".";
        return t.charAt(0).toUpperCase() + t.slice(1);
      }
      return fraseAnterior(r);
    };
  }

  // El desglose de «¿Por qué?»: con o sin estrellas
  if (typeof lineasPorQue === "function") {
    const lineasAnterior = lineasPorQue;
    lineasPorQue = function (desglose) {
      if (!desglose || !desglose.some(d => d.puntos > 0 && d.fuentes.some(f => !f.estrellas))) return lineasAnterior(desglose);
      return desglose.map(d => {
        const fs = d.fuentes.slice().sort((a, b) => b.estrellas - a.estrellas);
        const f = fs[0], otras = fs.length - 1;
        const mas = otras > 0 ? " y " + otras + " más" : "";
        if (d.puntos < 0) return d.etiqueta + " (" + d.puntos + ", por " + (f.estrellas ? "tu " + f.estrellas + "★ en " : "") + f.titulo + mas + ")";
        return d.etiqueta + " (+" + d.puntos + ", " + (f.estrellas ? "por tu " + f.estrellas + "★ en " : "porque viste ") + f.titulo + mas + ")";
      });
    };
  }

  function invalidar() { cache = null; }
  if (window.Nucleo && Nucleo.on) Nucleo.on("marcas:cambiadas", invalidar, "cerebro");

  window.Cerebro = { afinidad, frase, recomendaciones, modelo, listo, invalidar, rasgos, construir };
  if (window.Nucleo) Nucleo.registrar("cerebro", { version: "1.0", emite: [], escucha: ["marcas:cambiadas"] });
})();
