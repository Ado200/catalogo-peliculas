/* ===== Fase 6 · Módulo «memoria»: Tu año en cine, el diario visual y «Tu memoria de cine» en Inicio =====
   - Tu año en cine: historias a pantalla completa con tus números del año, tu mes más cinéfilo, de quién
     viste más, la que más te movió, con quién compartiste más funciones, los países que recorriste y tu
     personalidad cinéfila. Al final, una imagen para compartir (1080 × 1920).
   - Diario visual: un calendario por mes pintado con los pósters de lo que viste, «tu año en colores»
     (un punto por día con el color del póster) y la lista del mes con tus notas.
   - En Inicio: la sección «Tu memoria de cine», la tarjeta «Tu huella» abre tu año y, de diciembre a
     mediados de enero, un aviso en la bandeja.
   Solo lee tus marcas (fechas de «vista», estrellas, notas y con quién). No envía nada. ===== */
(function () {
  "use strict";
  const P = () => (window.Nucleo ? Nucleo.datos.peliculas() : []) || [];
  const M = () => (window.Nucleo ? Nucleo.datos.marcas() : {}) || {};
  const marca = t => M()[t] || {};
  const E = s => esc(s);
  const ahorro = () => typeof datosLimitados === "function" && datosLimitados();
  const reducido = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : new Date().toISOString().slice(0, 10));
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  // «A, B y C»; antes de un sonido «i» la «y» se vuelve «e» («Oppenheimer» e «Interestelar»)
  const unir = arr => {
    if (arr.length <= 1) return arr[0] || "";
    const ult = arr[arr.length - 1];
    return arr.slice(0, -1).join(", ") + (/^[«"“']?h?[iíIÍ](?![aeouáéóú])/.test(ult) ? " e " : " y ") + ult;
  };
  const num = n => Number(n || 0).toLocaleString("es-MX");
  const pl = (n, uno, varios) => num(n) + " " + (n === 1 ? uno : varios);
  const RE_TMDB = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.+)$/;
  const tam = (url, t) => { const m = RE_TMDB.exec(String(url || "")); return m ? m[1] + t + m[3] : String(url || ""); };
  const hashTexto = t => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const nombreUsuario = () => { try { return String(localStorage.getItem("nombre_usuario") || "").trim().split(/\s+/)[0]; } catch (e) { return ""; } };
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const iniciales = t => (typeof inicialesDe === "function" ? inicialesDe(t) : String(t || "?").slice(0, 2).toUpperCase());
  const MES = i => (typeof MESES_LARGOS !== "undefined" ? MESES_LARGOS : ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"])[i];
  const fechaBonita = iso => { const d = fechaDeISO(iso); return d ? d.getDate() + " de " + MES(d.getMonth()) : ""; };
  const sinEtiquetas = t => String(t || "").replace(/#[\p{L}\p{N}_-]+/gu, "").replace(/\s{2,}/g, " ").trim();

  const ESTRELLA = '<path fill="currentColor" d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2l-5.8 3.2 1.2-6.5L2.6 9.4l6.5-.8z"/>';
  function estrellas(n, px) {
    let s = '<span class="me-estrellas" role="img" aria-label="' + n + (n === 1 ? " estrella" : " estrellas") + ' de 5">';
    for (let i = 1; i <= 5; i++) s += '<svg viewBox="0 0 24 24" width="' + px + '" height="' + px + '" aria-hidden="true"' + (i <= n ? ' class="on"' : "") + '>' + ESTRELLA + '</svg>';
    return s + '</span>';
  }
  const ICONO = {
    calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17.2h2"/>',
    globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5z"/>',
    adn: '<path d="M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/><path d="M9 6.5h6M9.5 17.5h5M10.5 12h3"/>',
    brillo: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    pausa: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="2.6"/>',
    play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
    izq: '<path d="M15 5l-7 7 7 7"/>',
    der: '<path d="M9 5l7 7-7 7"/>',
    compartir: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v5.5A2 2 0 0 0 7 20h10a2 2 0 0 0 2-2v-5.5"/>'
  };
  const svg = (n, px, extra) => '<svg viewBox="0 0 24 24" width="' + (px || 22) + '" height="' + (px || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + '>' + ICONO[n] + '</svg>';

  function imgPoster(p, ancho, clase) {
    if (!p || !p.portada || ahorro()) {
      return '<span class="' + clase + ' me-sin-poster" style="--h:' + (hashTexto(p ? p.titulo : "?") % 360) + '" aria-hidden="true">' + E(iniciales(p ? p.titulo : "?")) + '</span>';
    }
    return '<img class="' + clase + '" src="' + E(tam(p.portada, ancho)) + '" alt="" loading="lazy" decoding="async">';
  }

  /* =================== Datos =================== */
  // Todo lo visto con fecha: { p, m, fechas: ["2026-11-23", …] } (cuenta también las veces que la volviste a ver)
  function registros() {
    const out = [];
    P().forEach(p => {
      const m = marca(p.titulo);
      if (!m.vista) return;
      const fechas = typeof fechasVistaDe === "function" ? fechasVistaDe(m) : (m.vistaDesde ? [m.vistaDesde] : []);
      if (fechas.length) out.push({ p, m, fechas });
    });
    return out;
  }

  function anosDisponibles() {
    const s = new Set();
    registros().forEach(r => r.fechas.forEach(f => s.add(f.slice(0, 4))));
    return [...s].sort().reverse();
  }

  // En enero todavía se festeja el año que terminó
  function anoPorDefecto() {
    const hoy = new Date(), actual = String(hoy.getFullYear()), anos = anosDisponibles();
    if (hoy.getMonth() === 0 && anos.includes(String(hoy.getFullYear() - 1))) return String(hoy.getFullYear() - 1);
    return anos.includes(actual) || !anos.length ? actual : anos[0];
  }

  const EEUU = /estados unidos|ee\.?\s?uu|usa|united states/i;
  const LLORAR = /#llor|llor[eé]|lagrim|lágrim/i;

  function datosAno(ano) {
    ano = String(ano);
    const items = [];
    registros().forEach(r => {
      const f = r.fechas.filter(x => x.startsWith(ano));
      if (f.length) items.push({ p: r.p, m: r.m, fechas: f, f: f[f.length - 1], serie: esSerie(r.p), est: Number(r.m.estrellas) || 0 });
    });
    const d = { ano, items, titulos: items.length, vacio: !items.length, enCurso: ano === String(new Date().getFullYear()) };
    if (d.vacio) return d;
    const pelis = items.filter(x => !x.serie);
    d.pelis = pelis.length;
    d.series = items.length - pelis.length;
    d.funciones = items.reduce((s, x) => s + x.fechas.length, 0);
    d.min = pelis.reduce((s, x) => s + minutos(x.p) * x.fechas.length, 0);
    // Meses (cada función cuenta en su mes). En empate gana el más reciente.
    d.porMes = Array(12).fill(0);
    items.forEach(x => x.fechas.forEach(f => d.porMes[Number(f.slice(5, 7)) - 1]++));
    d.maxMes = Math.max(...d.porMes);
    d.mesTop = d.porMes.lastIndexOf(d.maxMes);
    // Cronología
    const orden = [];
    items.forEach(x => x.fechas.forEach(f => orden.push({ f, x })));
    orden.sort((a, b) => a.f.localeCompare(b.f) || a.x.p.titulo.localeCompare(b.x.p.titulo, "es"));
    d.primera = orden[0];
    d.ultima = orden[orden.length - 1];
    // De quién viste más (dirección o creación)
    const prom = arr => { const c = arr.filter(x => x.est); return c.length ? c.reduce((s, x) => s + x.est, 0) / c.length : 0; };
    const dirs = new Map();
    items.forEach(x => directoresDe(x.p).forEach(n => {
      const k = n.toLowerCase();
      if (!dirs.has(k)) dirs.set(k, { nombre: n, items: [] });
      dirs.get(k).items.push(x);
    }));
    d.director = [...dirs.values()].filter(o => o.items.length >= 2)
      .sort((a, b) => b.items.length - a.items.length || prom(b.items) - prom(a.items))[0] || null;
    if (d.director) d.director.prom = prom(d.director.items);
    // La que más te movió: estrellas, una nota, lágrimas confesadas y volver a verla
    const puntos = x => x.est * 2 + (x.m.nota ? 1 : 0) + (LLORAR.test(x.m.nota || "") ? 1.5 : 0) + (x.fechas.length > 1 ? 1 : 0);
    d.mejor = items.filter(x => x.est >= 4).sort((a, b) => puntos(b) - puntos(a) || b.f.localeCompare(a.f))[0] || null;
    // Con quién compartiste más funciones
    const con = new Map();
    items.forEach(x => {
      const q = String(x.m.vistaCon || x.m.conQuien || "").trim();
      if (!q) return;
      q.split(/\s*(?:,|\by\b|&)\s*/i).map(s => s.trim()).filter(Boolean).forEach(n => {
        const k = n.toLowerCase();
        if (!con.has(k)) con.set(k, { nombre: cap(n), items: [] });
        con.get(k).items.push(x);
      });
    });
    d.compania = [...con.values()].filter(o => o.items.length >= 2).sort((a, b) => b.items.length - a.items.length)[0] || null;
    // Países
    d.paises = new Map();
    let conPais = 0, fuera = 0;
    items.forEach(x => {
      const ps = paisesDe(x.p);
      if (!ps.length) return;
      conPais++;
      if (!ps.some(c => EEUU.test(c))) fuera++;
      ps.forEach(c => d.paises.set(c, (d.paises.get(c) || 0) + 1));
    });
    d.conPais = conPais;
    d.fuera = fuera;
    // Rasgos del ADN (los mismos seis ejes de app-30) contados solo con este año
    const EJES = (window.AdnCinefilo && AdnCinefilo.EJES) || [];
    d.ejes = EJES.map(e => ({ id: e.id, nombre: e.nombre, n: items.filter(x => e.re.test(String(x.p.genero || ""))).length }))
      .sort((a, b) => b.n - a.n);
    const calif = items.filter(x => x.est);
    d.calificadas = calif.length;
    d.promedio = calif.length ? calif.reduce((s, x) => s + x.est, 0) / calif.length : 0;
    d.antiguas = items.filter(x => Number(x.p["año"]) && Number(x.p["año"]) < 1990).length;
    d.lagrimas = items.filter(x => LLORAR.test(x.m.nota || "")).length;
    d.repetidas = items.filter(x => x.fechas.length > 1);
    d.personalidad = personalidad(d);
    return d;
  }

  const PERSONALIDADES = [
    { id: "viajera", nombre: "Alma viajera", frase: d => "Tu pasaporte no para: este año el cine te llevó a " + pl(d.paises.size, "país", "países") + ".",
      puntos: d => d.paises.size >= 3 && d.conPais >= 3 ? (d.fuera / d.conPais) * 1.1 + Math.min(.3, d.paises.size * .04) : 0 },
    { id: "emocion", nombre: "Corazón sensible", frase: () => "Lloraste, sentiste y lo volverías a hacer.", puntos: (d, r) => r("emocion") + d.lagrimas * .1 },
    { id: "imaginacion", nombre: "Mente en otra galaxia", frase: () => "Tu cabeza vive entre naves, sueños y otros mundos.", puntos: (d, r) => r("imaginacion") * 1.15 },
    { id: "adrenalina", nombre: "Pulso de acero", frase: () => "Persecuciones, golpes y suspenso: tu ritmo es otro.", puntos: (d, r) => r("adrenalina") },
    { id: "risa", nombre: "Risa fácil", frase: () => "Para ti, una buena película es la que te hace reír.", puntos: (d, r) => r("risa") },
    { id: "miedo", nombre: "Valor a oscuras", frase: () => "Ves terror con la luz apagada. Respeto.", puntos: (d, r) => r("miedo") * 1.3 },
    { id: "realidad", nombre: "Ojo documental", frase: () => "Te atrapan las historias reales y las vidas de verdad.", puntos: (d, r) => r("realidad") * 1.1 },
    { id: "exigente", nombre: "Ojo crítico", frase: d => "No regalas estrellas: das " + d.promedio.toFixed(1).replace(".", ",") + " ★ en promedio.", puntos: d => d.calificadas >= 5 && d.promedio < 3.4 ? .95 : 0 },
    { id: "fan", nombre: "Fan de corazón", frase: () => "Cuando algo te gusta, lo dices con cinco estrellas.", puntos: d => d.calificadas >= 5 && d.promedio >= 4.5 ? .72 : 0 },
    { id: "maraton", nombre: "Espíritu maratonista", frase: d => "En " + MES(d.mesTop) + " viste " + pl(d.maxMes, "título", "títulos") + ". ¿Dormiste?", puntos: d => d.maxMes >= 5 && d.maxMes / d.funciones >= .3 ? .85 : 0 },
    { id: "clasicos", nombre: "Memoria de clásicos", frase: d => "Lo de antes también es tuyo: " + pl(d.antiguas, "título", "títulos") + " de antes de 1990.", puntos: d => d.antiguas >= 2 ? (d.antiguas / d.titulos) * 1.4 : 0 }
  ];
  function personalidad(d) {
    const r = id => { const e = d.ejes.find(x => x.id === id); return e && d.titulos ? e.n / d.titulos : 0; };
    let mejor = null, max = 0;
    PERSONALIDADES.forEach(o => { const v = o.puntos(d, r); if (v > max) { max = v; mejor = o; } });
    if (!mejor || max < .3) return { id: "curiosa", nombre: "Curiosidad sin límites", frase: "Ves de todo un poco, y eso también es un estilo." };
    return { id: mejor.id, nombre: mejor.nombre, frase: mejor.frase(d) };
  }

  // Comparaciones para las horas (duraciones conocidas: trilogía extendida de El Señor de los Anillos ≈ 12 h; Titanic, 3 h 15 min)
  function comparacion(min) {
    const h = min / 60;
    if (h >= 12) {
      const n = Math.floor(h / 12);
      return n === 1 ? "Te alcanzaba para ver la trilogía extendida de El Señor de los Anillos (unas 12 horas)."
        : "Te alcanzaba para ver " + n + " veces seguidas la trilogía extendida de El Señor de los Anillos.";
    }
    const n = Math.round(min / 195);
    return n >= 2 ? "Es como ver «Titanic» " + n + " veces seguidas." : "";
  }
  const horasTexto = min => min >= 60 ? pl(Math.round(min / 60), "hora", "horas") : pl(min, "minuto", "minutos");

  /* =================== Colores de los pósters =================== */
  // Color dominante de cada póster (tamaño w92 por el proxy), guardado para no volver a calcularlo
  const CLAVE_COLORES = "memoria_colores";
  let colores = leer(CLAVE_COLORES, {});
  let guardarColoresT = null;
  const cola = [];
  let activos = 0;
  function colorRespaldo(p) {
    const h = hashTexto(p.titulo) % 360;
    return hslARgb(h / 360, .45, .5);
  }
  function hslARgb(h, s, l) {
    if (window.ColorPoster && ColorPoster.deHsl) return ColorPoster.deHsl(h, s, l);
    const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  function colorConocido(p) {
    const hoja = typeof paletaDeTexto === "function" && typeof NOMBRE_PALETA !== "undefined" ? paletaDeTexto(p[NOMBRE_PALETA]) : [];
    if (hoja.length) return hoja[0];
    const c = colores[p.titulo];
    return Array.isArray(c) ? c : null;
  }
  function colorDe(p) {
    const ya = colorConocido(p);
    if (ya) return Promise.resolve(ya);
    if (!p.portada || ahorro() || typeof paletaDePoster !== "function") return Promise.resolve(colorRespaldo(p));
    return new Promise(res => { cola.push({ p, res }); bombear(); });
  }
  function bombear() {
    while (activos < 4 && cola.length) {
      const { p, res } = cola.shift();
      activos++;
      paletaDePoster(tam(p.portada, "w92")).then(pal => {
        const c = pal && pal.length ? pal[0] : null;
        if (c) {
          colores[p.titulo] = c;
          clearTimeout(guardarColoresT);
          guardarColoresT = setTimeout(() => guardar(CLAVE_COLORES, colores), 600);
        }
        res(c || colorRespaldo(p));
      }).catch(() => res(colorRespaldo(p))).finally(() => { activos--; bombear(); });
    }
  }
  // Un color que brille sobre el fondo oscuro (como el tema de la película de app-31)
  function brillo(c) {
    const CP = window.ColorPoster;
    if (!CP || !CP.aHsl) return c;
    const [h, s, l] = CP.aHsl(c);
    return CP.deHsl(h, Math.max(s, .5), Math.min(.62, Math.max(.45, l)));
  }

  /* =================== Tu año en cine (historias) =================== */
  const PRESETS = {
    portada: [[102, 85, 245], [34, 211, 238]],
    numeros: [[255, 176, 32], [236, 72, 153]],
    meses: [[34, 211, 238], [59, 130, 246]],
    cronologia: [[45, 212, 191], [244, 114, 182]],
    director: [[251, 146, 60], [168, 85, 247]],
    mejor: [[244, 63, 94], [251, 191, 36]],
    compania: [[244, 114, 182], [251, 146, 60]],
    mundo: [[52, 211, 153], [56, 189, 248]],
    personalidad: [[168, 85, 247], [236, 72, 153]],
    cierre: [[102, 85, 245], [255, 176, 32]],
    vacio: [[102, 85, 245], [34, 211, 238]]
  };
  const DUR = 6500;
  let ta = null;

  function mosaico(items) {
    const lista = items.slice().sort((a, b) => b.est - a.est || b.f.localeCompare(a.f)).slice(0, 15);
    if (!lista.length) return "";
    const llenos = [];
    while (llenos.length < 20) llenos.push(...lista);
    return '<div class="ta-mosaico" aria-hidden="true">' + llenos.slice(0, 20).map((x, i) => imgPoster(x.p, "w185", "ta-mos-poster")).join("") + '</div>';
  }

  function abanico(items, n) {
    return '<div class="ta-abanico ta-anim" style="--d:2" aria-hidden="true">' +
      items.slice(0, n || 4).map((x, i, arr) => '<span class="ta-ab-item" style="--k:' + (i - (arr.length - 1) / 2) + '">' + imgPoster(x.p, "w185", "ta-ab-poster") + '</span>').join("") + '</div>';
  }

  function construirHistorias(d) {
    const S = [];
    const nombre = nombreUsuario();
    const anos = anosDisponibles();
    if (d.vacio) {
      S.push({ id: "vacio", sinAuto: true, alt: "Aún no hay funciones en " + d.ano,
        html: '<div class="ta-contenido ta-centro">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Tu año en cine</p>' +
          '<h2 class="ta-ano ta-anim" style="--d:1" tabindex="-1">' + E(d.ano) + '</h2>' +
          '<p class="ta-lead ta-anim" style="--d:2">Tu año en cine se arma solo cuando marcas lo que ves. Marca tus películas como vistas y aquí aparecerá tu historia.</p>' +
          '<div class="ta-acciones ta-anim" style="--d:3"><button type="button" class="ta-primario" data-ta="cerrar">Entendido</button></div>' +
        '</div>' });
      return S;
    }
    // 1 · Portada
    const chips = anos.length > 1 ? '<div class="ta-anos ta-anim" style="--d:3" role="group" aria-label="Elegir año">' + anos.slice(0, 5).map(a =>
      '<button type="button" class="ta-chip" data-ta="ano" data-ano="' + a + '" aria-pressed="' + (a === d.ano) + '">' + a + '</button>').join("") + '</div>' : "";
    S.push({ id: "portada", dur: 5200, alt: "Tu año en cine " + d.ano,
      html: mosaico(d.items) + '<div class="ta-contenido ta-centro">' +
        '<p class="ta-kicker ta-anim" style="--d:0">Tu año en cine</p>' +
        '<h2 class="ta-ano ta-anim" style="--d:1" tabindex="-1">' + E(d.ano) + '</h2>' +
        '<p class="ta-lead ta-anim" style="--d:2">' + (nombre ? E(nombre) + ", así " : "Así ") + (d.enCurso ? "va tu año frente a la pantalla." : "fue tu año frente a la pantalla.") + '</p>' +
        chips +
        '<p class="ta-pista ta-anim" style="--d:4">Toca para avanzar</p>' +
      '</div>' });
    // 2 · Los números
    const partes = [d.pelis ? pl(d.pelis, "película", "películas") : "", d.series ? pl(d.series, "serie", "series") : ""].filter(Boolean);
    const extra = d.funciones > d.titulos ? " · " + pl(d.funciones, "función", "funciones") + " contando las que repetiste" : "";
    const comp = d.min ? comparacion(d.min) : "";
    S.push({ id: "numeros", alt: "Este año viste " + pl(d.titulos, "título", "títulos") + (d.min ? ", " + horasTexto(d.min) + " de películas" : ""),
      html: '<div class="ta-contenido">' +
        '<p class="ta-kicker ta-anim" style="--d:0">' + (d.enCurso ? "Este año llevas" : "Ese año viste") + '</p>' +
        '<h2 class="ta-titulo ta-anim" style="--d:1" tabindex="-1"><span class="ta-gigante" data-contar="' + d.titulos + '">' + num(d.titulos) + '</span><span class="ta-unidad">' + (d.titulos === 1 ? "título" : "títulos") + '</span></h2>' +
        '<p class="ta-lead ta-anim" style="--d:2">' + E(unir(partes) + extra) + '</p>' +
        (d.min ? '<div class="ta-dato ta-anim" style="--d:3"><b data-contar="' + (d.min >= 60 ? Math.round(d.min / 60) : d.min) + '">' + num(d.min >= 60 ? Math.round(d.min / 60) : d.min) + '</b><span>' + (d.min >= 60 ? "horas de películas" : "minutos de películas") + '</span></div>' : "") +
        (comp ? '<p class="ta-nota ta-anim" style="--d:4">' + E(comp) + '</p>' : "") +
      '</div>' });
    // 3 · Tu mes más cinéfilo
    if (d.titulos >= 2) {
      const ultimoMes = d.enCurso ? new Date().getMonth() : 11;
      const barras = d.porMes.map((n, i) =>
        '<div class="ta-mes' + (i === d.mesTop ? " top" : "") + (i > ultimoMes ? " futuro" : "") + '" style="--v:' + (d.maxMes ? (n / d.maxMes).toFixed(3) : 0) + ';--i:' + i + '">' +
          '<span class="ta-mes-n">' + (n || "") + '</span><span class="ta-barra"></span><small>' + MES(i).charAt(0).toUpperCase() + '</small></div>').join("");
      S.push({ id: "meses", alt: "Tu mes más cinéfilo fue " + MES(d.mesTop) + ", con " + pl(d.maxMes, "función", "funciones"),
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Tu mes más cinéfilo</p>' +
          '<h2 class="ta-titulo ta-anim" style="--d:1" tabindex="-1">' + E(cap(MES(d.mesTop))) + '</h2>' +
          '<p class="ta-lead ta-anim" style="--d:2">' + E(pl(d.maxMes, "función", "funciones")) + ' en un solo mes.</p>' +
          '<div class="ta-meses ta-anim" style="--d:3" role="img" aria-label="' + E("Funciones por mes: " + d.porMes.map((n, i) => MES(i) + " " + n).join(", ")) + '">' + barras + '</div>' +
        '</div>' });
    }
    // 4 · Del primer al último título
    if (d.titulos >= 2 && d.primera.x !== d.ultima.x) {
      const a = d.primera, b = d.ultima;
      S.push({ id: "cronologia", poster: a.x.p, alt: "Empezaste con " + a.x.p.titulo + " y " + (d.enCurso ? "vas cerrando" : "cerraste") + " con " + b.x.p.titulo,
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">' + (d.enCurso ? "De enero a hoy" : "De enero a diciembre") + '</p>' +
          '<h2 class="ta-titulo ta-titulo-medio ta-anim" style="--d:1" tabindex="-1">Empezaste con «' + E(a.x.p.titulo) + '»</h2>' +
          '<div class="ta-par ta-anim" style="--d:2" aria-hidden="true">' +
            '<figure>' + imgPoster(a.x.p, "w342", "ta-par-poster") + '<figcaption>' + E(fechaBonita(a.f)) + '</figcaption></figure>' +
            '<span class="ta-par-linea"></span>' +
            '<figure>' + imgPoster(b.x.p, "w342", "ta-par-poster") + '<figcaption>' + E(fechaBonita(b.f)) + '</figcaption></figure>' +
          '</div>' +
          '<p class="ta-lead ta-anim" style="--d:3">…y ' + (d.enCurso ? "lo vas cerrando" : "lo cerraste") + ' con «' + E(b.x.p.titulo) + '».</p>' +
        '</div>' });
    }
    // 5 · Detrás de la cámara
    if (d.director) {
      const o = d.director, todasPelis = o.items.every(x => !x.serie);
      const tits = o.items.map(x => x.p.titulo);
      S.push({ id: "director", poster: o.items[0].p, alt: "Detrás de la cámara: " + o.nombre + ", " + pl(o.items.length, "título", "títulos"),
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Detrás de la cámara</p>' +
          '<h2 class="ta-titulo ta-titulo-medio ta-anim" style="--d:1" tabindex="-1">' + E(o.nombre) + '</h2>' +
          abanico(o.items, 4) +
          '<p class="ta-lead ta-anim" style="--d:3">Viste ' + E(pl(o.items.length, todasPelis ? "de sus películas" : "de sus títulos", todasPelis ? "de sus películas" : "de sus títulos")) + ': ' + E(unir(tits.slice(0, 3).map(t => "«" + t + "»"))) + (tits.length > 3 ? " y más" : "") + '.</p>' +
          (o.prom ? '<div class="ta-anim" style="--d:4">' + estrellas(Math.round(o.prom), 22) + '<span class="ta-mini">en promedio</span></div>' : "") +
        '</div>' });
    }
    // 6 · La que más te movió
    if (d.mejor) {
      const x = d.mejor, nota = sinEtiquetas(x.m.nota);
      const con = String(x.m.vistaCon || x.m.conQuien || "").trim();
      S.push({ id: "mejor", poster: x.p, alt: "La que más te movió: " + x.p.titulo + ", " + x.est + " estrellas",
        html: '<div class="ta-contenido ta-centro">' +
          '<p class="ta-kicker ta-anim" style="--d:0">La que más te movió</p>' +
          '<div class="ta-poster-grande ta-anim" style="--d:1" aria-hidden="true">' + imgPoster(x.p, "w342", "ta-pg") + '</div>' +
          '<h2 class="ta-titulo ta-titulo-medio ta-anim" style="--d:2" tabindex="-1">' + E(x.p.titulo) + '</h2>' +
          '<div class="ta-anim" style="--d:3">' + estrellas(x.est, 26) + '</div>' +
          (nota ? '<blockquote class="ta-cita ta-anim" style="--d:4">«' + E(nota.length > 140 ? nota.slice(0, 137).replace(/\s+\S*$/, "") + "…" : nota) + '»</blockquote>' : "") +
          '<p class="ta-mini ta-anim" style="--d:5">La viste el ' + E(fechaBonita(x.f)) + (con ? " con " + E(con) : "") + '.</p>' +
        '</div>' });
    }
    // 7 · Tu compañía favorita
    if (d.compania) {
      const o = d.compania;
      S.push({ id: "compania", alt: "Tu compañía favorita: " + o.nombre + ", " + pl(o.items.length, "función", "funciones"),
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Tu compañía favorita</p>' +
          '<h2 class="ta-titulo ta-anim" style="--d:1" tabindex="-1">' + E(o.nombre) + '</h2>' +
          '<p class="ta-lead ta-anim" style="--d:2">Compartieron ' + E(pl(o.items.length, "función", "funciones")) + ' este año.</p>' +
          abanico(o.items, 4) +
        '</div>' });
    }
    // 8 · Viajaste sin salir de casa
    if (d.paises.size >= 2) {
      const lista = [...d.paises.entries()].sort((a, b) => b[1] - a[1]);
      const pct = d.conPais ? Math.round(100 * d.fuera / d.conPais) : 0;
      S.push({ id: "mundo", alt: "Viajaste a " + pl(d.paises.size, "país", "países") + " sin salir de casa",
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Viajaste sin salir de casa</p>' +
          '<h2 class="ta-titulo ta-anim" style="--d:1" tabindex="-1"><span class="ta-gigante" data-contar="' + d.paises.size + '">' + d.paises.size + '</span><span class="ta-unidad">países</span></h2>' +
          '<div class="ta-sellos ta-anim" style="--d:2">' + lista.slice(0, 9).map(([c, n], i) =>
            '<span class="ta-sello" style="--giro:' + ((hashTexto(c) % 13) - 6) + 'deg;--tono:' + (hashTexto(c) % 360) + ';--i:' + i + '">' + E(c) + '<small>' + E(pl(n, "función", "funciones")) + '</small></span>').join("") + '</div>' +
          (d.conPais >= 3 && pct > 0 ? '<p class="ta-lead ta-anim" style="--d:3">El ' + pct + ' % de lo que viste no fue de Estados Unidos.</p>' : "") +
        '</div>' });
    }
    // 9 · Tu personalidad cinéfila
    if (d.titulos >= 4) {
      const per = d.personalidad;
      const top = d.ejes.filter(e => e.n).slice(0, 3);
      S.push({ id: "personalidad", alt: "Tu personalidad cinéfila: " + per.nombre + ". " + per.frase,
        html: '<div class="ta-contenido">' +
          '<p class="ta-kicker ta-anim" style="--d:0">Tu personalidad cinéfila</p>' +
          '<div class="ta-insignia ta-anim" style="--d:1" aria-hidden="true">' + svg("brillo", 34) + '</div>' +
          '<h2 class="ta-titulo ta-titulo-medio ta-anim" style="--d:2" tabindex="-1">' + E(per.nombre) + '</h2>' +
          '<p class="ta-lead ta-anim" style="--d:3">' + E(per.frase) + '</p>' +
          (top.length ? '<ul class="ta-ejes ta-anim" style="--d:4">' + top.map((e, i) =>
            '<li style="--v:' + (e.n / d.titulos).toFixed(3) + ';--i:' + i + '"><span>' + E(e.nombre) + '</span><b>' + Math.round(100 * e.n / d.titulos) + ' %</b><i></i></li>').join("") + '</ul>' : "") +
        '</div>' });
    }
    // 10 · Cierre
    S.push({ id: "cierre", sinAuto: true, alt: "Tu año en cine " + d.ano + ": resumen y compartir",
      html: '<div class="ta-contenido">' +
        '<p class="ta-kicker ta-anim" style="--d:0">Tu año en cine ' + E(d.ano) + '</p>' +
        '<h2 class="ta-titulo ta-titulo-medio ta-anim" style="--d:1" tabindex="-1">' + (d.enCurso ? "Y todavía quedan funciones" : "Gracias por un año de funciones") + '</h2>' +
        '<div class="ta-resumen ta-anim" style="--d:2">' +
          '<div><b>' + num(d.titulos) + '</b><span>' + (d.titulos === 1 ? "título" : "títulos") + '</span></div>' +
          '<div><b>' + (d.min >= 60 ? num(Math.round(d.min / 60)) + " h" : num(d.min) + " min") + '</b><span>de películas</span></div>' +
          '<div><b>' + num(d.paises.size) + '</b><span>' + (d.paises.size === 1 ? "país" : "países") + '</span></div>' +
          '<div><b' + (MES(d.mesTop).length > 6 ? ' class="largo"' : "") + '>' + E(cap(MES(d.mesTop))) + '</b><span>tu mes</span></div>' +
        '</div>' +
        (d.titulos >= 4 ? '<p class="ta-lead ta-anim" style="--d:3">Tu personalidad: <b>' + E(d.personalidad.nombre) + '</b></p>' : "") +
        '<div class="ta-acciones ta-anim" style="--d:4">' +
          '<button type="button" class="ta-primario" data-ta="compartir">' + svg("compartir", 20) + '<span>Compartir mi año</span></button>' +
          '<button type="button" class="ta-sec" data-ta="diario">Ver mi diario</button>' +
          '<button type="button" class="ta-sec" data-ta="otra">Ver otra vez</button>' +
        '</div>' +
      '</div>' });
    return S;
  }

  function crearRaiz() {
    let el = document.getElementById("tuAno");
    if (el) return el;
    el = document.createElement("div");
    el.id = "tuAno";
    el.className = "ta";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    document.body.appendChild(el);
    el.addEventListener("click", clicHistoria);
    el.addEventListener("pointerdown", presionar);
    el.addEventListener("pointerup", soltar);
    el.addEventListener("pointercancel", () => { clearTimeout(ta && ta.toque); if (ta) { ta.retenido = false; actualizarPausa(); } });
    el.addEventListener("animationend", e => {
      if (!ta || !e.target.matches || !e.target.matches(".ta-barras .actual i")) return;
      siguiente();
    });
    return el;
  }

  function abrirAno(ano) {
    const d = datosAno(ano || anoPorDefecto());
    if (!d.vacio) guardar("memoria_ano_visto", d.ano);
    const raiz = crearRaiz();
    const previo = ta && !raiz.hidden ? ta.focoPrevio : document.activeElement;
    const historias = construirHistorias(d);
    ta = { d, historias, i: 0, pausado: false, retenido: false, teclado: false, raiz, focoPrevio: previo, toque: null, arrastre: null };
    raiz.setAttribute("aria-label", "Tu año en cine " + d.ano);
    raiz.classList.toggle("sin-auto", reducido());
    raiz.innerHTML =
      '<div class="ta-luz ta-luz-1" aria-hidden="true"></div><div class="ta-luz ta-luz-2" aria-hidden="true"></div>' +
      '<div class="ta-marco">' +
        '<div class="ta-barras" aria-hidden="true">' + historias.map(() => '<span><i></i></span>').join("") + '</div>' +
        '<div class="ta-controles">' +
          '<button type="button" class="ta-ctl" data-ta="pausa" aria-label="Pausar">' + svg("pausa", 20) + '</button>' +
          '<button type="button" class="ta-ctl ta-x" data-ta="cerrar" aria-label="Cerrar">×</button>' +
        '</div>' +
        '<div class="ta-escenario">' + historias.map((s, i) =>
          '<section class="ta-slide" data-id="' + s.id + '" aria-roledescription="historia" aria-label="' + (i + 1) + ' de ' + historias.length + '" hidden>' + s.html + '</section>').join("") + '</div>' +
      '</div>' +
      '<button type="button" class="ta-flecha ta-ant" data-ta="anterior" aria-label="Historia anterior">' + svg("izq", 26) + '</button>' +
      '<button type="button" class="ta-flecha ta-sig" data-ta="siguiente" aria-label="Historia siguiente">' + svg("der", 26) + '</button>' +
      '<p class="ta-sr" aria-live="polite"></p>';
    raiz.hidden = false;
    document.body.classList.add("ta-abierto");
    requestAnimationFrame(() => raiz.classList.add("abierto"));
    mostrar(0, true);
  }

  function cerrarAno() {
    if (!ta) return;
    const { raiz, focoPrevio } = ta;
    raiz.classList.remove("abierto");
    document.body.classList.remove("ta-abierto");
    ta = null;
    setTimeout(() => { raiz.hidden = true; raiz.innerHTML = ""; }, 240);
    if (window.TuHoy && TuHoy.pintar) { try { TuHoy.pintar(); } catch (e) {} }   // el aviso de diciembre ya se vio
    if (focoPrevio && focoPrevio.focus && document.contains(focoPrevio)) focoPrevio.focus({ preventScroll: true });
  }

  function mostrar(i, enfocar) {
    if (!ta) return;
    const n = ta.historias.length;
    i = Math.max(0, Math.min(n - 1, i));
    ta.i = i;
    const s = ta.historias[i];
    const slides = ta.raiz.querySelectorAll(".ta-slide");
    slides.forEach((el, k) => { el.hidden = k !== i; el.classList.toggle("activa", k === i); });
    ta.raiz.querySelectorAll(".ta-barras span").forEach((b, k) => {
      b.className = k < i ? "hecho" : k === i ? "actual" : "";
      b.style.setProperty("--dur", (s.dur || DUR) + "ms");
    });
    // Reinicia la animación de la barra actual
    const barra = ta.raiz.querySelector(".ta-barras .actual i");
    if (barra) { barra.style.animation = "none"; void barra.offsetWidth; barra.style.animation = ""; }
    ta.raiz.classList.toggle("final", !!s.sinAuto);
    ta.raiz.dataset.historia = s.id;
    pintarColores(s, slides[i]);
    contar(slides[i]);
    ta.raiz.querySelector(".ta-ant").disabled = i === 0;
    ta.raiz.querySelector(".ta-sig").disabled = i === n - 1;
    const sr = ta.raiz.querySelector(".ta-sr");
    if (sr) sr.textContent = (i + 1) + " de " + n + ". " + (s.alt || "");
    // El foco pasa al título de la historia nueva, salvo que estés en un control (pausa, cerrar, flechas)
    const ae = document.activeElement;
    const enControl = ae && ta.raiz.contains(ae) && !ae.closest(".ta-slide");
    if (enfocar || ta.teclado || !enControl) {
      const t = slides[i].querySelector("[tabindex='-1']");
      if (t) t.focus({ preventScroll: true });
    }
    actualizarPausa();
  }

  function pintarColores(s, el) {
    const base = PRESETS[s.id] || PRESETS.portada;
    const poner = (a, b) => {
      if (!ta) return;
      ta.raiz.style.setProperty("--ta-1", a.join(","));
      ta.raiz.style.setProperty("--ta-2", b.join(","));
      const acento = window.ColorPoster ? ColorPoster.mezcla(a, [255, 255, 255], .42) : [255, 255, 255];
      ta.raiz.style.setProperty("--ta-acento", "rgb(" + acento.map(Math.round).join(",") + ")");
    };
    poner(base[0], base[1]);
    if (s.poster && s.poster.portada && !ahorro() && typeof paletaDePoster === "function") {
      const id = s.id;
      paletaDePoster(tam(s.poster.portada, "w92")).then(pal => {
        if (!ta || ta.historias[ta.i].id !== id || !pal || !pal.length) return;
        const a = brillo(pal[0]), b = brillo(pal[1] || pal[0]);
        poner(a, b);
      }).catch(() => {});
    }
  }

  // Los números grandes cuentan desde cero
  function contar(el) {
    el.querySelectorAll("[data-contar]").forEach(n => {
      const fin = Number(n.dataset.contar) || 0;
      if (reducido() || fin < 3) { n.textContent = num(fin); return; }
      const t0 = performance.now(), dur = 900;
      const paso = t => {
        const k = Math.min(1, (t - t0) / dur), v = Math.round(fin * (1 - Math.pow(1 - k, 3)));
        n.textContent = num(v);
        if (k < 1 && ta) requestAnimationFrame(paso);
      };
      n.textContent = "0";
      requestAnimationFrame(paso);
    });
  }

  function siguiente() { if (ta && ta.i < ta.historias.length - 1) mostrar(ta.i + 1); }
  function anterior() { if (ta) mostrar(ta.i - 1); }

  function actualizarPausa() {
    if (!ta) return;
    const quieto = ta.pausado || ta.retenido || document.hidden;
    ta.raiz.classList.toggle("pausado", quieto);
    const b = ta.raiz.querySelector('[data-ta="pausa"]');
    if (b) {
      b.innerHTML = svg(ta.pausado ? "play" : "pausa", 20);
      b.setAttribute("aria-label", ta.pausado ? "Reanudar" : "Pausar");
    }
  }

  function presionar(e) {
    if (!ta || e.button > 0 || (e.target.closest && e.target.closest("button, a"))) return;
    ta.arrastre = { x: e.clientX, y: e.clientY, t: Date.now() };
    clearTimeout(ta.toque);
    ta.toque = setTimeout(() => { if (ta) { ta.retenido = true; actualizarPausa(); } }, 240);
  }
  function soltar(e) {
    if (!ta || !ta.arrastre) return;
    clearTimeout(ta.toque);
    const a = ta.arrastre;
    ta.arrastre = null;
    if (ta.retenido) { ta.retenido = false; actualizarPausa(); return; }
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { cerrarAno(); return; }          // deslizar hacia abajo cierra
    if (Math.abs(dx) > 50) { dx < 0 ? siguiente() : anterior(); return; }         // deslizar de lado
    const r = ta.raiz.querySelector(".ta-marco").getBoundingClientRect();
    if (e.clientX < r.left + r.width * .3) anterior(); else siguiente();
  }

  async function clicHistoria(e) {
    const b = e.target.closest && e.target.closest("[data-ta]");
    if (!b || !ta) return;
    const accion = b.dataset.ta;
    if (accion === "cerrar") { cerrarAno(); return; }
    if (accion === "pausa") { ta.pausado = !ta.pausado; actualizarPausa(); return; }
    if (accion === "anterior") { anterior(); return; }
    if (accion === "siguiente") { siguiente(); return; }
    if (accion === "otra") { mostrar(0, true); return; }
    if (accion === "ano") { const foco = ta.focoPrevio; abrirAno(b.dataset.ano); if (ta) ta.focoPrevio = foco; return; }
    if (accion === "diario") { cerrarAno(); setTimeout(() => abrirDiario(), 120); return; }
    if (accion === "compartir") {
      if (b.disabled) return;
      const etiqueta = b.querySelector("span");
      b.disabled = true;
      if (etiqueta) etiqueta.textContent = "Preparando tu imagen…";
      try {
        const cv = await lienzoAno(ta.d);
        if (cv && window.Lienzo) await Lienzo.compartir(cv, "mi-ano-en-cine-" + ta.d.ano + ".png", "Mi año en cine " + ta.d.ano);
        else if (typeof avisar === "function") avisar("No pude crear la imagen.");
      } catch (err) {
        if (typeof avisar === "function") avisar("No pude crear la imagen.");
      }
      b.disabled = false;
      if (etiqueta) etiqueta.textContent = "Compartir mi año";
    }
  }

  function teclaHistoria(e) {
    if (!ta) return;
    const enBoton = e.target.closest && e.target.closest("button");
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); cerrarAno(); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); marcarTeclado(); siguiente(); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); marcarTeclado(); anterior(); return; }
    if (e.key === " " && !enBoton) { e.preventDefault(); ta.pausado = !ta.pausado; actualizarPausa(); return; }
    if (e.key === "Tab") {
      marcarTeclado();
      const f = [...ta.raiz.querySelectorAll("button:not([disabled])")].filter(x => x.getClientRects().length);
      if (!f.length) return;
      const dentro = ta.raiz.contains(document.activeElement);
      if (!dentro) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); return; }
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  }
  // Con el teclado las historias no avanzan solas: cada quien va a su ritmo
  function marcarTeclado() { if (ta && !ta.teclado) { ta.teclado = true; ta.pausado = true; actualizarPausa(); } }
  document.addEventListener("visibilitychange", () => actualizarPausa());
  // El teclado se escucha en todo el documento: el foco puede quedar fuera al cambiar de historia
  document.addEventListener("keydown", e => { if (ta && !ta.raiz.hidden) teclaHistoria(e); }, true);

  /* ---------- Imagen para compartir (1080 × 1920) ---------- */
  async function lienzoAno(d) {
    const L = window.Lienzo;
    if (!L || d.vacio) return null;
    const W = 1080, H = 1920, F = L.FUENTE;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#0a0a12";
    ctx.fillRect(0, 0, W, H);
    const luz = (x, y, r, c, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(" + c + "," + a + ")");
      g.addColorStop(1, "rgba(" + c + ",0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    };
    luz(150, 120, 950, "102,85,245", .6);
    luz(1000, 520, 760, "34,211,238", .26);
    luz(560, 1950, 980, "236,72,153", .28);
    const espaciar = px => { try { ctx.letterSpacing = px + "px"; } catch (e) {} };
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.font = "700 34px " + F;
    espaciar(8);
    ctx.fillText("MI AÑO EN CINE", W / 2, 168);
    espaciar(-6);
    ctx.fillStyle = "#fff";
    ctx.font = "800 240px " + F;
    ctx.fillText(d.ano, W / 2, 400);
    espaciar(0);
    // Pósters: la que más te movió primero y luego tus mejor calificadas
    const elegidos = [];
    if (d.mejor) elegidos.push(d.mejor);
    d.items.slice().sort((a, b) => b.est - a.est || b.f.localeCompare(a.f)).forEach(x => { if (elegidos.length < 5 && !elegidos.includes(x)) elegidos.push(x); });
    const imgs = await Promise.all(elegidos.map(x => L.imagenCors(x.p.portada)));
    const pw = 172, ph = 258, gap = 18, total = elegidos.length * pw + (elegidos.length - 1) * gap;
    let px = (W - total) / 2;
    const py = 470;
    elegidos.forEach((x, i) => {
      const giro = (i - (elegidos.length - 1) / 2) * .045;
      const dy = Math.abs(i - (elegidos.length - 1) / 2) * 16;
      ctx.save();
      ctx.translate(px + pw / 2, py + ph / 2 + dy);
      ctx.rotate(giro);
      ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 34; ctx.shadowOffsetY = 16;
      L.caminoRedondo(ctx, -pw / 2, -ph / 2, pw, ph, 18);
      const c = colorConocido(x.p) || colorRespaldo(x.p);
      ctx.fillStyle = "rgb(" + c.join(",") + ")";
      ctx.fill();
      ctx.shadowColor = "transparent";
      if (imgs[i]) {
        ctx.save();
        L.caminoRedondo(ctx, -pw / 2, -ph / 2, pw, ph, 18);
        ctx.clip();
        ctx.drawImage(imgs[i], -pw / 2, -ph / 2, pw, ph);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(255,255,255,.9)";
        ctx.font = "800 64px " + F;
        ctx.fillText(iniciales(x.p.titulo), 0, 22);
      }
      ctx.restore();
      px += pw + gap;
    });
    // Cuatro números
    const cajas = [
      [num(d.titulos), d.titulos === 1 ? "título" : "títulos"],
      [d.min >= 60 ? num(Math.round(d.min / 60)) + " h" : num(d.min) + " min", "de películas"],
      [num(d.paises.size), d.paises.size === 1 ? "país" : "países"],
      [cap(MES(d.mesTop)), "mi mes más cinéfilo"]
    ];
    const bx = 70, bw = (W - bx * 2 - 24) / 2, bh = 196;
    cajas.forEach(([v, t], i) => {
      const x = bx + (i % 2) * (bw + 24), y = 830 + Math.floor(i / 2) * (bh + 24);
      L.caminoRedondo(ctx, x, y, bw, bh, 30);
      ctx.fillStyle = "rgba(255,255,255,.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.14)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "800 " + (String(v).length > 7 ? 64 : 84) + "px " + F;
      ctx.fillText(v, x + bw / 2, y + 108);
      ctx.fillStyle = "rgba(255,255,255,.7)";
      ctx.font = "600 30px " + F;
      ctx.fillText(t, x + bw / 2, y + 158);
    });
    // Frases
    let y = 1330;
    const linea = (kicker, texto) => {
      ctx.fillStyle = "rgba(255,255,255,.62)";
      ctx.font = "700 26px " + F;
      espaciar(4);
      ctx.fillText(kicker.toUpperCase(), W / 2, y);
      espaciar(0);
      ctx.fillStyle = "#fff";
      ctx.font = "750 46px " + F;
      L.partirTexto(ctx, texto, W - 160, 2).forEach(l => { y += 60; ctx.fillText(l, W / 2, y); });
      y += 66;
    };
    if (d.mejor) {
      // El título en blanco y las estrellas en dorado (en la misma línea si caben)
      ctx.fillStyle = "rgba(255,255,255,.62)";
      ctx.font = "700 26px " + F;
      espaciar(4);
      ctx.fillText("LA QUE MÁS ME MOVIÓ", W / 2, y);
      espaciar(0);
      ctx.font = "750 46px " + F;
      const est = "★".repeat(d.mejor.est), t = d.mejor.p.titulo + "  ";
      const wt = ctx.measureText(t).width, we = ctx.measureText(est).width;
      if (wt + we <= W - 160) {
        const x0 = W / 2 - (wt + we) / 2;
        y += 60;
        ctx.textAlign = "left";
        ctx.fillStyle = "#fff";
        ctx.fillText(t, x0, y);
        ctx.fillStyle = "#ffcc00";
        ctx.fillText(est, x0 + wt, y);
        ctx.textAlign = "center";
      } else {
        ctx.fillStyle = "#fff";
        L.partirTexto(ctx, d.mejor.p.titulo, W - 160, 2).forEach(l => { y += 60; ctx.fillText(l, W / 2, y); });
        y += 56;
        ctx.fillStyle = "#ffcc00";
        ctx.fillText(est, W / 2, y);
      }
      y += 66;
    }
    if (d.director) linea("Detrás de la cámara", d.director.nombre);
    if (d.titulos >= 4 && y < 1640) linea("Mi personalidad cinéfila", d.personalidad.nombre);
    ctx.fillStyle = "rgba(255,255,255,.6)";
    ctx.font = "600 30px " + F;
    ctx.fillText("🎬  Mi catálogo de películas", W / 2, H - 96);
    return cv;
  }

  /* =================== Diario visual =================== */
  const dv = { mes: null, dia: null };
  function hoja(id, marcaTexto) {
    let el = document.getElementById(id);
    if (el) return el;
    el = document.createElement("div");
    el.id = id;
    el.className = "or me";
    el.hidden = true;
    el.innerHTML =
      '<div class="or-fondo" data-me="cerrar-hoja"></div>' +
      '<div class="or-hoja" role="dialog" aria-modal="true" aria-labelledby="' + id + 'Titulo">' +
        '<div class="or-cabeza"><p class="or-marca">' + marcaTexto + '</p>' +
          '<button type="button" class="or-cerrar" data-me="cerrar-hoja" aria-label="Cerrar">×</button></div>' +
        '<div class="or-cuerpo" id="' + id + 'Cuerpo"></div>' +
        '<p class="me-sr" aria-live="polite"></p>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.stopPropagation(); cerrarHoja(el); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]), a[href], [tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return el;
  }
  const focoHoja = new WeakMap();
  function abrirHoja(el) {
    if (el.hidden) focoHoja.set(el, document.activeElement);
    el.hidden = false;
    document.body.classList.add("oraculo-abierto");
    requestAnimationFrame(() => el.classList.add("abierto"));
  }
  function cerrarHoja(el, sinFoco) {
    el.classList.remove("abierto");
    setTimeout(() => {
      el.hidden = true;
      if (!document.querySelector(".or.abierto")) document.body.classList.remove("oraculo-abierto");
    }, 220);
    const previo = focoHoja.get(el);
    if (!sinFoco && previo && previo.focus && document.contains(previo)) previo.focus({ preventScroll: true });
  }

  function porDia() {
    const mapa = new Map();
    registros().forEach(r => r.fechas.forEach(f => {
      if (!mapa.has(f)) mapa.set(f, []);
      mapa.get(f).push(r);
    }));
    return mapa;
  }
  const mesDe = iso => iso.slice(0, 7);
  const sumarMes = (clave, n) => { const d = new Date(Number(clave.slice(0, 4)), Number(clave.slice(5, 7)) - 1 + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const nombreMes = clave => cap(MES(Number(clave.slice(5, 7)) - 1)) + " de " + clave.slice(0, 4);

  function abrirDiario(mes) {
    const mapa = porDia();
    const fechas = [...mapa.keys()].sort();
    const hoyMes = mesDe(hoyIso());
    dv.mes = mes || (fechas.some(f => f.startsWith(hoyMes)) || !fechas.length ? hoyMes : mesDe(fechas[fechas.length - 1]));
    dv.dia = null;
    const el = hoja("diarioVisual", "Diario de cine");
    pintarDiario(el, mapa);
    abrirHoja(el);
    const t = el.querySelector(".or-titulo");
    if (t) t.focus({ preventScroll: true });
  }

  function pintarDiario(el, mapa) {
    mapa = mapa || porDia();
    const cuerpo = el.querySelector(".or-cuerpo");
    const fechas = [...mapa.keys()].sort();
    if (!fechas.length) {
      cuerpo.innerHTML = '<h2 class="or-titulo" id="diarioVisualTitulo" tabindex="-1">Tu diario de cine</h2>' +
        '<p class="or-sub">Tu diario se llena solo: cada vez que marcas algo como visto aparece en su día, con su póster y tu nota.</p>';
      return;
    }
    const hoyMes = mesDe(hoyIso()), primerMes = mesDe(fechas[0]);
    const [a, m] = dv.mes.split("-").map(Number);
    const diasMes = new Date(a, m, 0).getDate();
    const desfase = (new Date(a, m - 1, 1).getDay() + 6) % 7;      // la semana empieza en lunes
    const delMes = fechas.filter(f => f.startsWith(dv.mes));
    let funciones = 0, min = 0;
    delMes.forEach(f => mapa.get(f).forEach(r => { funciones++; if (!esSerie(r.p)) min += minutos(r.p); }));
    const hoy = hoyIso();
    let celdas = "";
    for (let i = 0; i < desfase; i++) celdas += '<span class="dv-dia dv-hueco" aria-hidden="true"></span>';
    for (let dia = 1; dia <= diasMes; dia++) {
      const iso = dv.mes + "-" + String(dia).padStart(2, "0");
      const lista = mapa.get(iso) || [];
      // «dv-hoy» y no «hoy»: .hoy es la tarjeta vieja de Inicio (estilos.css) y encogía la celda
      const esHoy = iso === hoy ? " dv-hoy" : "";
      if (!lista.length) { celdas += '<span class="dv-dia' + esHoy + (iso > hoy ? " futuro" : "") + '" aria-hidden="true"><b>' + dia + '</b></span>'; continue; }
      const r = lista[0];
      celdas += '<button type="button" class="dv-dia con' + esHoy + (dv.dia === iso ? " elegido" : "") + '" data-me="dia" data-f="' + iso + '" aria-pressed="' + (dv.dia === iso) + '"' +
        ' aria-label="' + E(dia + " de " + MES(m - 1) + ": " + unir(lista.map(x => x.p.titulo))) + '">' +
        imgPoster(r.p, "w92", "dv-poster") + '<b>' + dia + '</b>' + (lista.length > 1 ? '<i>+' + (lista.length - 1) + '</i>' : "") + '</button>';
    }
    // Detalle del día elegido
    let detalle = "";
    if (dv.dia && mapa.get(dv.dia)) {
      detalle = '<ul class="dv-lista dv-detalle" id="dvDetalle" aria-label="' + E(fechaBonita(dv.dia)) + '">' + mapa.get(dv.dia).map(r => entrada(r, dv.dia)).join("") + '</ul>';
    }
    // Tu año en colores
    const anoClave = dv.mes.slice(0, 4);
    let filas = "";
    for (let k = 1; k <= 12; k++) {
      const clave = anoClave + "-" + String(k).padStart(2, "0");
      if (clave > hoyMes) break;
      const n = new Date(Number(anoClave), k, 0).getDate();
      let pix = "", cuenta = 0;
      for (let dia = 1; dia <= 31; dia++) {
        if (dia > n) { pix += '<i class="fuera"></i>'; continue; }
        const lista = mapa.get(clave + "-" + String(dia).padStart(2, "0"));
        if (lista) { cuenta += lista.length; pix += '<i class="con" data-t="' + E(lista[0].p.titulo) + '"></i>'; }
        else pix += '<i></i>';
      }
      filas += '<button type="button" class="dv-fila' + (clave === dv.mes ? " actual" : "") + '" data-me="ir-mes" data-mes="' + clave + '" aria-label="' + E(cap(MES(k - 1)) + ": " + pl(cuenta, "función", "funciones")) + '"' + (clave === dv.mes ? ' aria-current="true"' : "") + '>' +
        '<small aria-hidden="true">' + MES(k - 1).charAt(0).toUpperCase() + '</small><span class="dv-pixeles" aria-hidden="true">' + pix + '</span></button>';
    }
    const lista = delMes.slice().reverse().map(f => mapa.get(f).map(r => entrada(r, f)).join("")).join("");
    cuerpo.innerHTML =
      '<div class="dv-cabeza">' +
        '<button type="button" class="dv-nav" data-me="mes-ant" aria-label="Mes anterior"' + (dv.mes <= primerMes ? " disabled" : "") + '>' + svg("izq", 20) + '</button>' +
        '<h2 class="or-titulo dv-titulo" id="diarioVisualTitulo" tabindex="-1" aria-live="polite">' + E(nombreMes(dv.mes)) + '</h2>' +
        '<button type="button" class="dv-nav" data-me="mes-sig" aria-label="Mes siguiente"' + (dv.mes >= hoyMes ? " disabled" : "") + '>' + svg("der", 20) + '</button>' +
      '</div>' +
      '<p class="or-sub dv-sub">' + (funciones ? E(pl(funciones, "función", "funciones") + (min ? " · " + duracionTexto(min) + " de películas" : "")) : "Nada visto este mes.") + '</p>' +
      '<div class="dv-semana" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>' +
      '<div class="dv-cal">' + celdas + '</div>' +
      detalle +
      '<h3 class="or-sub-chico dv-sub-chico">Tu ' + E(anoClave) + ' en colores</h3>' +
      '<p class="dv-ayuda">Cada punto es un día con el color del póster de lo que viste. Toca un mes para verlo.</p>' +
      '<div class="dv-ano">' + filas + '</div>' +
      (lista ? '<h3 class="or-sub-chico dv-sub-chico">Lo que viste en ' + E(MES(m - 1)) + '</h3><ul class="dv-lista">' + lista + '</ul>' : "") +
      '<div class="dv-pie"><button type="button" class="or-empezar dv-ano-btn" data-me="ano" data-ano="' + anoClave + '">' + svg("brillo", 18) + '<span>Ver tu año en cine ' + E(anoClave) + '</span></button></div>';
    colorearPixeles(cuerpo);
  }

  function entrada(r, f) {
    const est = Number(r.m.estrellas) || 0;
    const nota = sinEtiquetas(r.m.nota);
    const con = String(r.m.vistaCon || r.m.conQuien || "").trim();
    return '<li class="dv-entrada"><button type="button" data-me="abrir" data-titulo="' + E(r.p.titulo) + '">' +
      imgPoster(r.p, "w92", "dv-mini") +
      '<span class="dv-texto"><b>' + E(r.p.titulo) + '</b>' +
        '<small>' + E(fechaBonita(f)) + (con ? " · con " + E(con) : "") + '</small>' +
        (est ? estrellas(est, 14) : "") +
        (nota ? '<em>«' + E(nota.length > 120 ? nota.slice(0, 117).replace(/\s+\S*$/, "") + "…" : nota) + '»</em>' : "") +
      '</span></button></li>';
  }

  function colorearPixeles(cuerpo) {
    const porTitulo = new Map(P().map(p => [p.titulo, p]));
    cuerpo.querySelectorAll(".dv-pixeles i.con").forEach(i => {
      const p = porTitulo.get(i.dataset.t);
      if (!p) return;
      const ya = colorConocido(p);
      if (ya) { i.style.setProperty("--c", ya.join(",")); return; }
      colorDe(p).then(c => { if (c) i.style.setProperty("--c", c.join(",")); });
    });
  }

  function accionDiario(b, el) {
    const accion = b.dataset.me;
    if (accion === "mes-ant" || accion === "mes-sig" || accion === "ir-mes") {
      dv.mes = accion === "ir-mes" ? b.dataset.mes : sumarMes(dv.mes, accion === "mes-ant" ? -1 : 1);
      dv.dia = null;
      pintarDiario(el);
      const sr = el.querySelector(".me-sr");
      if (sr) sr.textContent = nombreMes(dv.mes) + ". " + ((el.querySelector(".dv-sub") || {}).textContent || "");
      const foco = accion === "ir-mes" ? el.querySelector(".dv-titulo") : el.querySelector('[data-me="' + accion + '"]:not([disabled])') || el.querySelector(".dv-titulo");
      if (foco) foco.focus({ preventScroll: true });
      if (accion === "ir-mes") { const c = el.querySelector(".dv-cabeza"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start", behavior: reducido() ? "auto" : "smooth" }); }
      return true;
    }
    if (accion === "dia") {
      dv.dia = dv.dia === b.dataset.f ? null : b.dataset.f;
      pintarDiario(el);
      const foco = el.querySelector('[data-me="dia"][data-f="' + b.dataset.f + '"]');
      if (foco) foco.focus({ preventScroll: true });
      const det = el.querySelector("#dvDetalle");
      if (det && det.scrollIntoView) det.scrollIntoView({ block: "nearest", behavior: reducido() ? "auto" : "smooth" });
      return true;
    }
    if (accion === "abrir") {
      const p = P().find(x => x.titulo === b.dataset.titulo);
      cerrarHoja(el, true);
      if (p && typeof abrirDetalle === "function") { if (typeof desdeAleatorio !== "undefined") desdeAleatorio = false; abrirDetalle(p); }
      return true;
    }
    return false;
  }

  /* =================== «Tu memoria de cine» en Inicio =================== */
  function pintarSeccion() {
    const sec = document.getElementById("memoria");
    if (!sec || !P().length) return;
    const d = datosAno(anoPorDefecto());
    const regs = registros();
    if (!regs.length) { sec.hidden = true; return; }
    const hoyMes = mesDe(hoyIso());
    let enMes = 0;
    regs.forEach(r => r.fechas.forEach(f => { if (f.startsWith(hoyMes)) enMes++; }));
    const paises = new Set();
    P().forEach(p => { if (marca(p.titulo).vista) paisesDe(p).forEach(c => paises.add(c)); });
    const adn = window.AdnCinefilo ? AdnCinefilo.calcular() : null;
    const lema = adn ? adn.ejes.slice().sort((a, b) => b.valor - a.valor)[0].lema : "Descubre lo que te define";
    const mos = d.vacio ? "" : d.items.slice().sort((a, b) => b.est - a.est || b.f.localeCompare(a.f)).slice(0, 4)
      .map(x => imgPoster(x.p, "w185", "me-mos")).join("");
    const html =
      '<div class="me-cabeza"><h2 class="me-titulo" id="memoriaTitulo">Tu memoria de cine</h2></div>' +
      '<div class="me-carril">' +
        '<button type="button" class="me-tile me-tile-ano" data-me="ano">' +
          '<span class="me-mosaico" aria-hidden="true">' + mos + '</span>' +
          '<span class="me-tile-texto"><small>Tu año en cine</small><strong>' + E(d.ano) + '</strong>' +
          '<span class="me-sub">' + (d.vacio ? "Se arma con lo que ves" : E(pl(d.titulos, "título", "títulos") + (d.min >= 60 ? " · " + Math.round(d.min / 60) + " h" : ""))) + '</span></span>' +
        '</button>' +
        '<button type="button" class="me-tile me-tile-diario" data-me="diario">' +
          '<span class="me-ico" aria-hidden="true">' + svg("calendario", 22) + '</span>' +
          '<span class="me-tile-texto"><strong>Diario</strong><span class="me-sub">' + (enMes ? E(pl(enMes, "función", "funciones") + " en " + MES(new Date().getMonth())) : "Tu calendario de cine") + '</span></span>' +
        '</button>' +
        '<button type="button" class="me-tile me-tile-pasaporte" data-me="pasaporte">' +
          '<span class="me-ico" aria-hidden="true">' + svg("globo", 22) + '</span>' +
          '<span class="me-tile-texto"><strong>Pasaporte</strong><span class="me-sub">' + (paises.size ? E(pl(paises.size, "país", "países")) : "Tus boletos y sellos") + '</span></span>' +
        '</button>' +
        '<button type="button" class="me-tile me-tile-adn" data-me="adn">' +
          '<span class="me-ico" aria-hidden="true">' + svg("adn", 22) + '</span>' +
          '<span class="me-tile-texto"><strong>ADN cinéfilo</strong><span class="me-sub">' + E(lema) + '</span></span>' +
        '</button>' +
        (window.MemoriaExtra && MemoriaExtra.tiles ? MemoriaExtra.tiles() : "") +
      '</div>';
    if (sec.dataset.html !== html) { sec.dataset.html = html; sec.innerHTML = html; }
    sec.hidden = false;
  }

  // «Tu huella» (app-23) abre tu año en cine
  function prepararHuella() {
    const t = document.getElementById("tuSemana");
    if (!t) return;
    const tarjeta = t.querySelector(".hu-tarjeta");
    if (!tarjeta || tarjeta.querySelector(".hu-ver")) return;
    if (document.body.classList.contains("sin-herramientas")) return;     // Ajustes: herramientas apagadas
    tarjeta.classList.add("hu-boton");
    tarjeta.setAttribute("role", "button");
    tarjeta.setAttribute("tabindex", "0");
    tarjeta.setAttribute("data-me", "ano");
    const titulo = (tarjeta.querySelector(".hu-titulo") || {}).textContent || "Tu huella";
    const n = (tarjeta.querySelector(".hu-anillo span") || {}).textContent || "";
    tarjeta.setAttribute("aria-label", titulo + ": " + n + " vistas. Ver tu año en cine");
    tarjeta.insertAdjacentHTML("beforeend", '<span class="hu-ver" aria-hidden="true">Ver tu año ' + svg("der", 12) + '</span>');
  }

  /* =================== Avisos de la bandeja (Tu Hoy, app-27) =================== */
  function avisos() {
    const hoy = new Date(), mes = hoy.getMonth(), dia = hoy.getDate();
    const temporada = mes === 11 || (mes === 0 && dia <= 15);
    if (!temporada) return [];
    const ano = mes === 11 ? String(hoy.getFullYear()) : String(hoy.getFullYear() - 1);
    if (leer("memoria_ano_visto", "") === ano) return [];          // ya lo viste: el aviso se va solo
    const d = datosAno(ano);
    if (d.vacio || d.titulos < 3) return [];
    const hasta = (mes === 11 ? hoy.getFullYear() + 1 : hoy.getFullYear()) + "-01-15";
    return [{
      id: "ano:" + ano, tipo: "ano", prioridad: 58, memoria: "ano", ano, hasta,
      html: "<b>Tu año en cine " + E(ano) + " está listo</b> · " + E(pl(d.titulos, "título", "títulos")) + (d.min >= 60 ? ", " + E(horasTexto(d.min)) : "") + " y una sorpresa al final",
      accion: "Verlo"
    }];
  }
  function accionAviso(a) { if (a && a.memoria === "ano") abrirAno(a.ano); }

  /* =================== Accesos =================== */
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-me]");
    if (!b) return;
    const hojaMe = b.closest(".or.me");
    const accion = b.dataset.me;
    if (hojaMe) {
      if (accion === "cerrar-hoja") { cerrarHoja(hojaMe); return; }
      if (hojaMe.id === "diarioVisual" && accionDiario(b, hojaMe)) return;
      if (accion === "ano") { cerrarHoja(hojaMe, true); setTimeout(() => abrirAno(b.dataset.ano), 120); return; }
      if (window.MemoriaExtra && MemoriaExtra.accion && MemoriaExtra.accion(b, hojaMe)) return;
      return;
    }
    if (accion === "ano") { e.preventDefault(); abrirAno(b.dataset.ano); return; }
    if (accion === "diario") { e.preventDefault(); abrirDiario(); return; }
    if (accion === "pasaporte") { e.preventDefault(); if (window.FichaCine && FichaCine.abrirPasaporte) FichaCine.abrirPasaporte(); return; }
    if (accion === "adn") { e.preventDefault(); if (window.AdnCinefilo) AdnCinefilo.abrir(); return; }
    if (window.MemoriaExtra && MemoriaExtra.accion) MemoriaExtra.accion(b, null);
  });
  // La tarjeta «Tu huella» también responde a Enter y Espacio
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const t = e.target.closest && e.target.closest(".hu-boton[data-me]");
    if (!t) return;
    e.preventDefault();
    t.click();
  });

  function pintarTodo() {
    try { pintarSeccion(); } catch (e) { console.error("Memoria (Inicio):", e); }
    try { prepararHuella(); } catch (e) {}
  }
  const tuSemana = document.getElementById("tuSemana");
  if (tuSemana) new MutationObserver(() => { try { prepararHuella(); } catch (e) {} }).observe(tuSemana, { childList: true });
  const pintarOriginal = window.pintar;
  if (typeof pintarOriginal === "function") {
    window.pintar = function () {
      const r = pintarOriginal.apply(this, arguments);
      pintarTodo();
      return r;
    };
  }
  if (window.Nucleo && Nucleo.on) Nucleo.on("marcas:cambiadas", () => {
    pintarTodo();
    const el = document.getElementById("diarioVisual");
    if (el && !el.hidden) pintarDiario(el);
  });
  pintarTodo();

  window.Memoria = { abrirAno, cerrarAno, abrirDiario, datosAno, anosDisponibles, avisos, accionAviso, pintar: pintarTodo, colorDe, hoja, abrirHoja, cerrarHoja, imgPoster, estrellas, registros };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("memoria", { version: "1.0", emite: [], escucha: ["marcas:cambiadas"] });
})();
