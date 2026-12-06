/* ===== Fase 0 · Módulo «ficha-series»: ficha como hoja, foco de teclado en la ficha y series en la app ===== */
/* Migrado de app-09 sin cambiar el comportamiento. Son bloques autoejecutables; se registra en el núcleo. */
/* ===== FASE 4: ficha como hoja (comportamiento) ===== */
(function fichaHoja() {
  const modal = document.getElementById("modal");
  if (!modal) return;

  function prepararFicha() {
    const caja = modal.querySelector(".ventana");
    if (!caja) return;
    if (!caja.querySelector(".ficha-compacta")) {
      const barra = document.createElement("div");
      barra.className = "ficha-compacta";
      barra.id = "fichaCompacta";
      caja.insertBefore(barra, caja.firstChild);
    }
    if (!caja.querySelector(".ficha-cerrar-abajo")) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ficha-cerrar-abajo";
      b.id = "fichaCerrarAbajo";
      b.textContent = "Cerrar";
      b.addEventListener("click", () => { const x = document.getElementById("cerrarModal"); if (x) x.click(); });
      caja.appendChild(b);
    }
    if (!caja.dataset.fichaListo) {
      caja.dataset.fichaListo = "1";
      caja.addEventListener("scroll", actualizarCompacta, { passive: true });
      // El color del póster debe ganar a las reglas del tema: se fija como !important
      new MutationObserver(() => {
        const bg = caja.style.getPropertyValue("background");
        if (bg && caja.style.getPropertyPriority("background") !== "important") {
          caja.style.setProperty("background", bg, "important");
        }
      }).observe(caja, { attributes: true, attributeFilter: ["style"] });
    }
  }

  function actualizarCompacta() {
    const caja = modal.querySelector(".ventana");
    const h2 = document.querySelector("#detalle h2");
    const barra = document.getElementById("fichaCompacta");
    if (!caja || !h2 || !barra) return;
    const compacta = h2.getBoundingClientRect().bottom < caja.getBoundingClientRect().top + 56;
    // Solo escribir si cambia: escribir la misma clase dispara el observador otra vez (bucle infinito)
    if (modal.classList.contains("ficha-es-compacta") !== compacta) modal.classList.toggle("ficha-es-compacta", compacta);
    barra.textContent = h2.textContent;
  }

  function colorDelPoster() {
    const caja = modal.querySelector(".ventana");
    if (!caja || typeof detalleActual === "undefined" || !detalleActual) return;
    const c = paletaDeTexto(detalleActual[NOMBRE_PALETA])[0];
    caja.style.setProperty("--acento", c ? "rgb(" + c.join(",") + ")" : "var(--azul)");
  }

  // Al abrir la ficha: prepara la hoja, el color y el encabezado.
  // Reacciona solo al CAMBIO de estado abierto/cerrado, y nunca escribe una clase que ya está como debe.
  let abiertoAntes = null;
  new MutationObserver(() => {
    const abierto = modal.classList.contains("abierto");
    if (abierto === abiertoAntes) return;
    abiertoAntes = abierto;
    if (abierto) {
      prepararFicha();
      colorDelPoster();
      if (modal.classList.contains("ficha-es-compacta")) modal.classList.remove("ficha-es-compacta");
      const caja = modal.querySelector(".ventana");
      if (caja) caja.scrollTop = 0;
      setTimeout(actualizarCompacta, 50);
    } else if (modal.classList.contains("ficha-es-compacta")) {
      modal.classList.remove("ficha-es-compacta");
    }
  }).observe(modal, { attributes: true, attributeFilter: ["class"] });
})();


/* ===== FASE 7: foco de teclado en la ficha ===== */
(function focoFicha() {
  const modal = document.getElementById("modal");
  if (!modal) return;
  let quienAbrio = null;

  // Semántica: la ficha se anuncia como diálogo
  const caja0 = modal.querySelector(".ventana");
  if (caja0) {
    caja0.setAttribute("role", "dialog");
    caja0.setAttribute("aria-modal", "true");
    caja0.setAttribute("aria-label", "Ficha de película");
  }

  function enfocables() {
    const caja = modal.querySelector(".ventana");
    if (!caja) return [];
    return [...caja.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )].filter(el => el.offsetParent !== null || el.getClientRects().length);
  }

  // Al abrir: recordar quién abrió y llevar el foco dentro de la hoja
  let abiertoFoco = null;
  new MutationObserver(() => {
    const abierto = modal.classList.contains("abierto");
    if (abierto === abiertoFoco) return;
    abiertoFoco = abierto;
    if (abierto) {
      quienAbrio = document.activeElement;
      setTimeout(() => {
        const primero = document.getElementById("cerrarModal") || enfocables()[0];
        if (primero) primero.focus({ preventScroll: true });
      }, 60);
    } else if (quienAbrio) {
      // Al cerrar: devolver el foco a quien abrió la ficha, si todavía existe
      const destino = quienAbrio;
      quienAbrio = null;
      if (document.body.contains(destino) && typeof destino.focus === "function") {
        destino.focus({ preventScroll: true });
      }
    }
  }).observe(modal, { attributes: true, attributeFilter: ["class"] });

  // Tab no sale de la ficha mientras está abierta
  document.addEventListener("keydown", e => {
    if (e.key !== "Tab" || !modal.classList.contains("abierto")) return;
    const lista = enfocables();
    if (!lista.length) return;
    const primero = lista[0], ultimo = lista[lista.length - 1];
    const dentro = modal.contains(document.activeElement);
    if (!dentro) {
      e.preventDefault();
      (e.shiftKey ? ultimo : primero).focus();
    } else if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  });
})();


/* ===== FASE 8 · PARTE 3: Series en la app (Fase 4: fechas de estreno, próximos capítulos y avisos) =====
   Lee las pestañas «series» y «episodios» de tu hoja, que llena Datos.gs (Apps Script), y guarda una copia
   para abrir sin conexión. Cada capítulo sabe si ya salió por su fecha de estreno: los que aún no salen no
   cuentan en tu avance ni se pueden marcar. Las series que sigues avisan en la bandeja de Inicio (app-27) y
   en el teléfono (app-36): siempre que llega una temporada nueva y, si vas al día, con cada capítulo.
   «Sigues» una serie si marcaste algún capítulo o la tienes vista, o si encendiste 🔔 «Avísame»; apagarlo
   la silencia. La copia se refresca al abrir la ventana y sola cada 6 horas (no con el ahorro de datos). */
(function seriesApp() {
  const CACHE = "series_cache";
  const SEIS_HORAS = 6 * 60 * 60 * 1000;
  const DOS_MINUTOS = 2 * 60 * 1000;
  const DIAS_NUEVO = 7;          // «Ya salió»: hasta 7 días después
  const DIAS_PRONTO = 7;         // «Llega el viernes»: capítulos de la semana que viene…
  const DIAS_PRONTO_TEMP = 14;   // …y estrenos de temporada de las próximas dos
  let seriesCat = [];
  let episodiosCat = {};
  let serieActual = null;
  let hecha = 0;                 // cuándo se leyó la hoja (ms); 0 = nunca, o una copia de antes de la Fase 4
  let cargando = null;           // la lectura en curso, para no pedirla dos veces
  let diaCalculo = "";           // el día con el que se calculó qué capítulos ya salieron
  let abiertas = null;           // temporadas desplegadas en el detalle de la serie
  let yLista = 0;                // dónde ibas en la lista al abrir una serie
  let deDonde = null;            // el botón que abrió la ventana, para volver a él al cerrarla

  const ventana = document.getElementById("seriesModal");
  const boton = document.getElementById("verSeries");
  const lista = document.getElementById("seriesLista");

  const claveCap = e => e.temporada + "x" + e.episodio;
  const marcaDe = titulo => Nucleo.datos.marcas()[titulo] || {};
  const capsDe = titulo => marcaDe(titulo).capitulos || {};
  const sumarDias = (iso, n) => { const d = fechaDeISO(iso); d.setDate(d.getDate() + n); return isoDeFecha(d); };
  const diasEntre = (a, b) => Math.round((fechaDeISO(b) - fechaDeISO(a)) / 864e5);
  const miniatura = url => String(url || "").replace(/\/t\/p\/(?:w\d+|original)\//, "/t/p/w185/");
  const abierta = () => !!ventana && ventana.classList.contains("abierto");
  const buscar = titulo => seriesCat.find(x => x.titulo === titulo) || seriesCat.find(x => norm(x.titulo) === norm(titulo));
  const nombreCap = e => "T" + e.temporada + " E" + e.episodio;

  // Las fechas llegan como texto: «2026-12-15» (Datos.gs) o «15/12/2026» (fecha con el formato de México)
  function fechaHoja(v) {
    const s = String(v || "").trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), y, mes, d;
    if (m) { y = +m[1]; mes = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { y = +m[3]; mes = +m[2]; d = +m[1]; }
    else return "";
    const f = new Date(y, mes - 1, d, 12);
    return f.getFullYear() === y && f.getMonth() === mes - 1 && f.getDate() === d ? isoDeFecha(f) : "";
  }

  // «T3 E1 · Nombre» (así lo anota Datos.gs) → { temporada: "3", episodio: "1", titulo: "Nombre" }
  function leerInfo(txt) {
    const m = /^T(\d+)\s*E(\d+)(?:\s*·\s*(.*))?$/.exec(String(txt || "").trim());
    return m ? { temporada: String(+m[1]), episodio: String(+m[2]), titulo: (m[3] || "").trim() } : null;
  }

  function aplicarSeries(copia) {
    const filas = f => {
      const enc = (f[0] || []).map(h => String(h).trim());
      return f.slice(1).map(r => Object.fromEntries(enc.map((h, i) => [h, r[i] == null ? "" : String(r[i])])));
    };
    seriesCat = filas(copia.series || []).filter(s => s.titulo);
    episodiosCat = {};
    filas(copia.episodios || []).forEach(e => {
      if (!e.serie || !(Number(e.temporada) > 0) || !(Number(e.episodio) > 0)) return;   // sin especiales (temporada 0)
      e.temporada = String(Number(e.temporada));
      e.episodio = String(Number(e.episodio));
      e.fecha = fechaHoja(e.estreno);
      (episodiosCat[e.serie] = episodiosCat[e.serie] || []).push(e);
    });
    Object.values(episodiosCat).forEach(l => l.sort((a, b) => (a.temporada - b.temporada) || (a.episodio - b.episodio)));
    hecha = Number(copia.hecha) || 0;
    diaCalculo = "";
  }

  function leerCache() {
    try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) { return null; }
  }
  function usarCache() {
    try { const c = leerCache(); if (c) aplicarSeries(c); } catch (e) {}
  }

  // Lo que cambia en la pestaña series cuando hay capítulos nuevos que leer
  function firmaDe(filas) {
    const enc = (filas && filas[0]) || [];
    const cols = ["titulo", "temporadas", "episodios_total", "estado_carga", "ultimo_episodio", "proximo_episodio"].map(n => enc.indexOf(n));
    return (filas || []).slice(1).map(r => cols.map(i => (i < 0 ? "" : r[i] || "")).join("|")).join("\n");
  }

  // Lee la hoja. «completa» (al abrir la ventana): series y capítulos. Si no (la revisión de fondo): la pestaña
  // series, y los capítulos solo si algo cambió en ella. Devuelve true si leyó algo nuevo.
  function cargarSeriesApp(completa) {
    if (cargando) return cargando;
    if (!accessToken || !navigator.onLine || !HOJA_ID) {
      if (!seriesCat.length) usarCache();
      return Promise.resolve(false);
    }
    const cab = { headers: { Authorization: "Bearer " + accessToken } };
    const leer = async rango => {
      const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${HOJA_ID}/values/${rango}`, cab);
      if (!r.ok) throw new Error("Sheets respondió " + r.status + " al leer " + rango);
      return (await r.json()).values || [];
    };
    cargando = (async () => {
      try {
        let series, episodios;
        if (completa) {
          [series, episodios] = await Promise.all([leer("series!A:Z"), leer("episodios!A:F")]);
        } else {
          series = await leer("series!A:Z");
          const previa = leerCache();
          episodios = previa && Array.isArray(previa.episodios) && previa.episodios.length > 1 && firmaDe(previa.series) === firmaDe(series)
            ? previa.episodios : await leer("episodios!A:F");
        }
        const copia = { series: series, episodios: episodios, hecha: Date.now() };
        aplicarSeries(copia);
        try { localStorage.setItem(CACHE, JSON.stringify(copia)); } catch (e) { /* sin espacio: queda solo en memoria */ }
        return true;
      } catch (e) {
        if (!seriesCat.length) usarCache();
        return false;
      } finally {
        cargando = null;
      }
    })();
    return cargando;
  }

  // Qué capítulos ya salieron: los que tienen fecha de hoy o antes. Uno sin fecha cuenta si ya salió alguno
  // posterior (TMDB deja sin fecha los que aún no se anuncian); si la serie no trae ninguna fecha, cuentan todos.
  function alDia() {
    const hoy = hoyLocalISO();
    if (hoy === diaCalculo) return hoy;
    diaCalculo = hoy;
    Object.values(episodiosCat).forEach(l => {
      const conFecha = l.some(e => e.fecha);
      let despuesSalio = false;
      for (let i = l.length - 1; i >= 0; i--) {
        const e = l[i];
        if (!conFecha) e.salio = true;
        else if (e.fecha) { e.salio = e.fecha <= hoy; despuesSalio = despuesSalio || e.salio; }
        else e.salio = despuesSalio;
      }
    });
    return hoy;
  }

  // { total: capítulos que ya salieron, vistos, siguiente: el primero que salió y no has visto,
  //   proximo: el primero que aún no sale }. Un capítulo que marcaste cuenta como salido.
  function progresoSerie(s) {
    alDia();
    const caps = capsDe(s.titulo);
    let total = 0, vistos = 0, siguiente = null, proximo = null;
    (episodiosCat[s.titulo] || []).forEach(e => {
      const visto = !!caps[claveCap(e)];
      if (e.salio || visto) {
        total++;
        if (visto) vistos++;
        else if (!siguiente) siguiente = e;
      } else if (!proximo) proximo = e;
    });
    return { total: total, vistos: vistos, siguiente: siguiente, proximo: proximo };
  }

  // Los capítulos con fecha, en orden de estreno: los de la pestaña episodios y, si aún no están ahí, el último
  // y el próximo que anota Datos.gs en la pestaña series (así avisa una temporada nueva aunque falten sus capítulos)
  function fechados(s) {
    const lista = (episodiosCat[s.titulo] || []).filter(e => e.fecha);
    [[s.ultimo_episodio, s.ultimo_episodio_info], [s.proximo_episodio, s.proximo_episodio_info]].forEach(([f, info]) => {
      const fecha = fechaHoja(f), e = leerInfo(info);
      if (fecha && e && !lista.some(x => claveCap(x) === claveCap(e))) lista.push(Object.assign(e, { fecha: fecha }));
    });
    return lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.temporada - b.temporada) || (a.episodio - b.episodio));
  }

  const proximoDe = (s, hoy) => fechados(s).find(e => e.fecha > hoy && !capsDe(s.titulo)[claveCap(e)]) || null;

  // ¿La sigues? Con 🔔 encendida, o si marcaste algún capítulo o la tienes vista (y no la apagaste)
  function siguiendo(s) {
    const m = marcaDe(s.titulo);
    if (m.avisarSerie === true || m.avisarSerie === false) return m.avisarSerie;
    if (m.descartada) return false;
    return !!m.vista || Object.keys(m.capitulos || {}).length > 0;
  }

  // Lo nuevo de una serie: lo que salió en los últimos 7 días y no has visto («nuevo»), o lo que llega pronto
  // («pronto»). Un estreno de temporada siempre cuenta; un capítulo suelto, solo si vas al día.
  function novedad(s, hoy, pr) {
    pr = pr || progresoSerie(s);
    const caps = capsDe(s.titulo);
    const lista = fechados(s).filter(e => !caps[claveCap(e)]);
    const vasAlDia = e => !pr.siguiente || claveCap(pr.siguiente) === claveCap(e);
    const recientes = lista.filter(e => e.fecha <= hoy && diasEntre(e.fecha, hoy) <= DIAS_NUEVO);
    if (recientes.length) {
      const estreno = recientes.find(e => e.episodio === "1");
      if (estreno || vasAlDia(recientes[0])) {
        return { tipo: "nuevo", e: estreno || recientes[0], n: recientes.length, ultima: recientes[recientes.length - 1], temporadaNueva: !!estreno };
      }
    }
    const prox = lista.find(e => e.fecha > hoy);
    if (prox) {
      const estreno = prox.episodio === "1";
      if (diasEntre(hoy, prox.fecha) <= (estreno ? DIAS_PRONTO_TEMP : DIAS_PRONTO) && (estreno || !pr.siguiente)) {
        return { tipo: "pronto", e: prox, n: 1, ultima: prox, temporadaNueva: estreno };
      }
    }
    return null;
  }

  // «Llegó la temporada 3», «Sale hoy: T3 E4», «2 capítulos nuevos», «T3 E5 llega el viernes»…
  function textoNovedad(nov, hoy, conNombre) {
    const e = nov.e;
    const nombre = conNombre && e.titulo && (nov.n === 1 || nov.temporadaNueva) ? " · «" + e.titulo + "»" : "";
    if (nov.tipo === "pronto") {
      return (nov.temporadaNueva ? "La temporada " + e.temporada : nombreCap(e)) + " llega " + fechaRelativa(e.fecha) + nombre;
    }
    if (nov.temporadaNueva) return (e.fecha === hoy ? "Hoy llega la temporada " : "Llegó la temporada ") + e.temporada + nombre;
    if (nov.n > 1) return nov.n + " capítulos nuevos" + (conNombre ? " · desde " + nombreCap(e) : "");
    return (e.fecha === hoy ? "Sale hoy: " : "Nuevo capítulo: ") + nombreCap(e) + nombre;
  }

  const ESTADOS = { "en emisión": "emision", "terminada": "terminada", "cancelada": "cancelada", "en producción": "proxima", "planeada": "proxima", "piloto": "proxima" };
  const claseEstado = t => ESTADOS[String(t || "").trim().toLowerCase()] || "otro";

  const svg = (d, tam) => '<svg viewBox="0 0 24 24" width="' + (tam || 18) + '" height="' + (tam || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICONO_NUEVO = '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>';
  const ICONO_FECHA = '<path d="M7 3v3M17 3v3M4 9h16"/><rect x="4" y="5" width="16" height="15" rx="2.5"/>';
  const ICONO_CAMPANA = '<path d="M6 16.5v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>';
  const ICONO_SIN_CAMPANA = ICONO_CAMPANA + '<path d="M4 3.5l16 17"/>';

  /* ---------- La lista ---------- */
  function lineaSerie(s, pr, nov, hoy) {
    if (nov && nov.tipo === "nuevo") return '<span class="serie-linea serie-nuevo">' + svg(ICONO_NUEVO, 15) + esc(textoNovedad(nov, hoy)) + '</span>';
    const partes = [];
    if (s.estado_serie) partes.push(s.estado_serie);
    const prox = proximoDe(s, hoy);
    if (pr.siguiente && pr.vistos > 0) partes.push("Sigue: T" + pr.siguiente.temporada + " · E" + pr.siguiente.episodio);
    else if (nov) partes.push(textoNovedad(nov, hoy));
    else if (prox) partes.push((prox.episodio === "1" ? "Temporada " + prox.temporada : nombreCap(prox)) + ": " + fechaCorta(prox.fecha));
    else if (pr.siguiente) partes.push(marcaDe(s.titulo).vista ? "Ya la viste" : "Empieza: T" + pr.siguiente.temporada + " · E" + pr.siguiente.episodio);
    else if (pr.total) partes.push("¡Al día!");
    else partes.push("Sin capítulos cargados");
    return '<span class="serie-linea meta">' + esc(partes.join(" · ")) + '</span>';
  }

  function tarjeta(s, x, hoy) {
    const pr = x.pr;
    const pct = pr.total ? Math.round(pr.vistos / pr.total * 100) : 0;
    const meta = [s.año, s.temporadas ? s.temporadas + " temp." : "", pr.total ? pr.vistos + "/" + pr.total + " capítulos" : ""].filter(Boolean).join(" · ");
    return '<button type="button" class="serie-card" data-serie="' + esc(s.titulo) + '" data-foco="s:' + esc(s.titulo) + '">' +
      (s.portada ? '<img src="' + esc(miniatura(s.portada)) + '" alt="" loading="lazy" decoding="async">' : '<span class="serie-sin-portada" aria-hidden="true">' + svg('<rect x="3" y="7" width="18" height="12.5" rx="2.5"/><path d="M8.5 3.5L12 7l3.5-3.5"/>', 22) + '</span>') +
      '<span class="serie-info"><strong>' + esc(s.titulo) + '</strong>' +
      '<span class="meta">' + esc(meta) + '</span>' +
      '<span class="serie-barra"><span style="width:' + pct + '%"></span></span>' +
      lineaSerie(s, pr, x.nov, hoy) + '</span></button>';
  }

  function renderSeriesLista() {
    if (!lista) return;
    if (!seriesCat.length) {
      lista.innerHTML = cargando
        ? '<p class="meta serie-vacio" role="status">Cargando tus series…</p>'
        : '<p class="meta serie-vacio">Aún no hay series cargadas. La app las lee de la pestaña «series» de tu hoja, que Datos.gs (en Apps Script) mantiene al día.</p>';
      return;
    }
    const hoy = alDia();
    const info = new Map(seriesCat.map(s => { const pr = progresoSerie(s); return [s, { pr: pr, nov: novedad(s, hoy, pr) }]; }));
    // «Sigues viendo»: las que sigues y siguen vivas (a medias, con algo nuevo o por salir, o aún en emisión)
    const viva = s => {
      const x = info.get(s);
      return (x.pr.siguiente && x.pr.vistos > 0) || x.nov || proximoDe(s, hoy) || ["emision", "proxima"].includes(claseEstado(s.estado_serie));
    };
    const peso = s => {
      const x = info.get(s);
      if (x.nov && x.nov.tipo === "nuevo") return 0;
      if (x.pr.siguiente && x.pr.vistos > 0) return 1;
      return x.nov ? 2 : 3;
    };
    const sigues = seriesCat.filter(s => siguiendo(s) && viva(s)).sort((a, b) => (peso(a) - peso(b)) || a.titulo.localeCompare(b.titulo, "es"));
    const resto = seriesCat.filter(s => !sigues.includes(s));
    const grupos = {};
    resto.forEach(s => { const g = s.genero_principal || "Otros"; (grupos[g] = grupos[g] || []).push(s); });
    const sinCapitulos = !Object.keys(episodiosCat).length;
    lista.innerHTML =
      (sinCapitulos ? '<p class="serie-nota">Aún no hay capítulos en tu hoja. Cuando instales Datos.gs en Apps Script (los pasos están en apps-script/LEEME.md), se cargan solos cada hora.</p>' : '') +
      (sigues.length ? '<div class="serie-grupo serie-sigues"><h3>Sigues viendo</h3>' +
        '<p class="meta serie-ayuda">Te aviso en Inicio cuando llega una temporada nueva y, si vas al día, cada capítulo.</p>' +
        sigues.map(s => tarjeta(s, info.get(s), hoy)).join("") + '</div>' : '') +
      Object.keys(grupos).map(g => '<div class="serie-grupo"><h3>' + esc(g) + '</h3>' +
        grupos[g].map(s => tarjeta(s, info.get(s), hoy)).join("") + '</div>').join("");
  }

  /* ---------- El detalle de una serie ---------- */
  function capHtml(e, caps, hoy) {
    const visto = !!caps[claveCap(e)];
    const salio = e.salio || visto;
    let fecha = "";
    if (salio) fecha = e.fecha ? fechaCorta(e.fecha) : "";
    else if (e.fecha) fecha = "Sale " + (diasEntre(hoy, e.fecha) <= 6 ? fechaRelativa(e.fecha) : "el " + fechaCorta(e.fecha));
    else fecha = "Próximamente";
    return '<button type="button" class="cap' + (visto ? ' visto' : '') + (salio ? '' : ' futuro') + '" data-cap="' + esc(claveCap(e)) + '" data-foco="c:' + esc(claveCap(e)) + '"' +
      (salio ? ' aria-pressed="' + visto + '"' : ' disabled') + '>' +
      '<span class="cap-check" aria-hidden="true">' + (visto ? "✓" : "") + '</span>' +
      '<span class="cap-nombre">' + esc(e.episodio) + '. ' + esc(e.titulo || "Capítulo " + e.episodio) + '</span>' +
      '<span class="meta">' + esc(fecha) + '</span></button>';
  }

  function abrirSerieDetalle(titulo) {
    const s = seriesCat.find(x => x.titulo === titulo);
    if (!s || !lista) return;
    if (serieActual !== titulo) abiertas = null;
    serieActual = titulo;
    const hoy = alDia();
    const caps = capsDe(titulo);
    const pr = progresoSerie(s);
    const nov = novedad(s, hoy, pr);
    const prox = proximoDe(s, hoy);
    const avisa = siguiendo(s);
    const porTemp = {};
    (episodiosCat[titulo] || []).forEach(e => { (porTemp[e.temporada] = porTemp[e.temporada] || []).push(e); });
    const temps = Object.keys(porTemp).sort((a, b) => a - b);
    // Desplegadas: la del capítulo que sigue (o la del próximo); si son 2 o menos, todas
    if (!abiertas) {
      const foco = pr.siguiente || pr.proximo;
      abiertas = new Set(temps.length <= 2 ? temps : [foco ? foco.temporada : temps[temps.length - 1]]);
    }
    let aviso = "";
    if (nov) {
      aviso = '<p class="serie-aviso' + (nov.tipo === "nuevo" ? ' nuevo' : '') + '">' + svg(nov.tipo === "nuevo" ? ICONO_NUEVO : ICONO_FECHA) +
        '<span>' + esc(textoNovedad(nov, hoy, true)) + '</span></p>';
    } else if (prox) {
      aviso = '<p class="serie-aviso">' + svg(ICONO_FECHA) + '<span>' +
        esc((prox.episodio === "1" ? "La temporada " + prox.temporada : nombreCap(prox)) + " llega " + fechaRelativa(prox.fecha)) + '</span></p>';
    }
    const meta = [s.año, s.genero || s.genero_principal, s.temporadas ? plural(Number(s.temporadas) || 0, "temporada", "temporadas") : ""].filter(Boolean).join(" · ");
    const htmlTemps = temps.map(t => {
      const eps = porTemp[t];
      const salidos = eps.filter(e => e.salio || caps[claveCap(e)]);
      const v = salidos.filter(e => caps[claveCap(e)]).length;
      const desplegada = abiertas.has(t);
      const porSalir = eps.length - salidos.length;
      let cuenta;
      if (!salidos.length) cuenta = eps[0].fecha ? "Llega " + fechaRelativa(eps[0].fecha) : "Próximamente";
      else cuenta = v + "/" + salidos.length + (porSalir ? " · " + plural(porSalir, "por salir", "por salir") : "");
      const marcar = v === salidos.length ? "Desmarcar" : "Marcar todo";
      return '<section class="temp">' +
        '<div class="temp-h">' +
          '<button type="button" class="temp-abrir" data-abrir-temp="' + esc(t) + '" data-foco="t:' + esc(t) + '" aria-expanded="' + desplegada + '" aria-controls="serieTemp' + esc(t) + '">' +
            '<span class="temp-flecha" aria-hidden="true"></span><strong>Temporada ' + esc(t) + '</strong></button>' +
          '<span class="meta">' + esc(cuenta) + '</span>' +
          (salidos.length ? '<button type="button" class="pildora" data-marcar-temp="' + esc(t) + '" data-foco="m:' + esc(t) + '" aria-label="' + marcar + ': temporada ' + esc(t) + '">' + marcar + '</button>' : '') +
        '</div>' +
        '<div class="temp-caps" id="serieTemp' + esc(t) + '"' + (desplegada ? '' : ' hidden') + '>' + eps.map(e => capHtml(e, caps, hoy)).join("") + '</div>' +
      '</section>';
    });
    lista.innerHTML =
      '<button type="button" class="pildora" id="serieVolver" data-foco="volver">← Series</button>' +
      '<div class="serie-cabeza">' +
        (s.portada ? '<img class="serie-poster" src="' + esc(miniatura(s.portada)) + '" alt="" decoding="async">' : '') +
        '<div class="serie-cabeza-texto"><h2 class="serie-titulo">' + esc(s.titulo) + '</h2>' +
          (meta ? '<p class="meta">' + esc(meta) + '</p>' : '') +
          (s.estado_serie ? '<span class="serie-estado" data-estado="' + claseEstado(s.estado_serie) + '">' + esc(s.estado_serie) + '</span>' : '') +
        '</div></div>' +
      aviso +
      '<button type="button" class="serie-campana" data-avisar data-foco="avisar" aria-pressed="' + avisa + '" aria-describedby="serieCampanaNota">' +
        svg(avisa ? ICONO_CAMPANA : ICONO_SIN_CAMPANA, 20) + '<span>Avísame de capítulos nuevos</span>' +
        '<span class="serie-campana-estado" aria-hidden="true">' + (avisa ? "Sí" : "No") + '</span></button>' +
      '<p class="meta serie-campana-nota" id="serieCampanaNota">' + (avisa
        ? "Te aviso en Inicio, y en el teléfono si lo activaste en Ajustes, cuando llega una temporada nueva y, si vas al día, cada capítulo."
        : "Sin avisos de esta serie.") + '</p>' +
      (s.sinopsis ? '<p class="serie-sinopsis">' + esc(s.sinopsis) + '</p>' : '') +
      (temps.length ? htmlTemps.join("") : '<p class="meta">Esta serie todavía no tiene capítulos cargados. Datos.gs los carga solo, cada hora.</p>');
  }

  function guardarCaps(titulo, caps) {
    cambiarEstado(titulo, { capitulos: caps });
  }

  function alternarCapitulo(clave) {
    const titulo = serieActual;
    alDia();
    const e = (episodiosCat[titulo] || []).find(x => claveCap(x) === clave);
    const caps = Object.assign({}, capsDe(titulo));
    if (!e || (!e.salio && !caps[clave])) return;   // aún no sale
    if (caps[clave]) delete caps[clave]; else caps[clave] = true;
    guardarCaps(titulo, caps);
    recargar();
  }

  // «Marcar todo» marca solo lo que ya salió
  function alternarTemporada(t) {
    const titulo = serieActual;
    alDia();
    const caps = Object.assign({}, capsDe(titulo));
    const eps = (episodiosCat[titulo] || []).filter(e => String(e.temporada) === String(t) && (e.salio || caps[claveCap(e)]));
    if (!eps.length) return;
    const todoVisto = eps.every(e => caps[claveCap(e)]);
    eps.forEach(e => { if (todoVisto) delete caps[claveCap(e)]; else caps[claveCap(e)] = true; });
    guardarCaps(titulo, caps);
    recargar();
  }

  function alternarAviso() {
    const s = seriesCat.find(x => x.titulo === serieActual);
    if (!s) return;
    const activar = !siguiendo(s);
    cambiarEstado(s.titulo, { avisarSerie: activar });
    recargar();
    if (typeof avisar === "function") avisar(activar ? "Te aviso de lo nuevo de «" + s.titulo + "»." : "Ya no te aviso de «" + s.titulo + "».");
  }

  function desplegar(b) {
    const t = b.dataset.abrirTemp;
    const abrir = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(abrir));
    const caps = document.getElementById("serieTemp" + t);
    if (caps) caps.hidden = !abrir;
    if (abiertas) { if (abrir) abiertas.add(t); else abiertas.delete(t); }
  }

  // Vuelve a pintar lo que se ve sin perder el lugar ni el foco
  function recargar() {
    if (!lista) return;
    const caja = lista.parentElement, y = caja.scrollTop;
    const foco = lista.contains(document.activeElement) ? document.activeElement.getAttribute("data-foco") : null;
    if (serieActual && seriesCat.some(x => x.titulo === serieActual)) abrirSerieDetalle(serieActual);
    else { serieActual = null; renderSeriesLista(); }
    caja.scrollTop = y;
    if (foco) {
      const n = lista.querySelector('[data-foco="' + CSS.escape(foco) + '"]');
      if (n) n.focus({ preventScroll: true });
    }
  }

  /* ---------- Avisos: la bandeja de Inicio (app-27) y el teléfono (app-36) ---------- */
  function avisosBandeja() {
    const hoy = alDia();
    const out = [];
    seriesCat.forEach(s => {
      if (!siguiendo(s)) return;
      const nov = novedad(s, hoy);
      if (!nov) return;
      const nuevo = nov.tipo === "nuevo";
      out.push({
        id: (nuevo ? "serie-nuevo:" : "serie-pronto:") + s.titulo + "|" + claveCap(nov.ultima),
        tipo: "serie",
        prioridad: nuevo ? (nov.ultima.fecha === hoy ? 75 : 65) : 45,
        html: "<b>" + esc(textoNovedad(nov, hoy)) + "</b> · «" + esc(s.titulo) + "»",
        accion: "Ver",
        serie: true,
        serieTitulo: s.titulo,
        hasta: nuevo ? sumarDias(nov.ultima.fecha, DIAS_NUEVO) : nov.e.fecha   // «×»: no vuelve mientras siga igual
      });
    });
    return out.sort((a, b) => b.prioridad - a.prioridad).slice(0, 4);
  }

  // Para la agenda del teléfono: el día que sale cada capítulo de las series que sigues (si vas al día) y,
  // si estrena temporada, también el día antes. Mismo formato que los demás avisos de app-36.
  function agendaTelefono(desde, hasta) {
    alDia();
    const items = [];
    seriesCat.forEach(s => {
      if (!siguiendo(s)) return;
      const caps = capsDe(s.titulo);
      const pr = progresoSerie(s);
      const porDia = new Map();
      fechados(s).forEach(e => {
        if (e.fecha < desde || e.fecha > hasta || caps[claveCap(e)]) return;
        if (!porDia.has(e.fecha)) porDia.set(e.fecha, []);
        porDia.get(e.fecha).push(e);
      });
      [...porDia.keys()].sort().slice(0, 8).forEach(dia => {
        const eps = porDia.get(dia);
        const estreno = eps.find(e => e.episodio === "1");
        const vasAlDia = !pr.siguiente || eps.some(e => claveCap(e) === claveCap(pr.siguiente));
        if (!estreno && !vasAlDia) return;
        const primero = estreno || eps[0];
        const titulo = estreno ? "Hoy llega la temporada " + estreno.temporada + " de «" + s.titulo + "»"
          : eps.length > 1 ? "Hoy salen " + eps.length + " capítulos de «" + s.titulo + "»"
          : "Hoy sale un capítulo de «" + s.titulo + "»";
        const cuerpo = nombreCap(primero) + (primero.titulo ? " «" + primero.titulo + "»" : "") +
          (eps.length > 1 ? " y " + plural(eps.length - 1, "capítulo más", "capítulos más") : "") + ".";
        items.push({ id: "serie:" + s.titulo + "|" + dia, dia: dia, prioridad: 75, titulo: titulo, cuerpo: cuerpo, accion: "serie", ver: s.titulo });
        const antes = sumarDias(dia, -1);
        if (estreno && antes >= desde) {
          items.push({ id: "serie-antes:" + s.titulo + "|" + dia, dia: antes, prioridad: 65,
            titulo: "Mañana llega la temporada " + estreno.temporada + " de «" + s.titulo + "»",
            cuerpo: "Toca para ver sus capítulos en Series.", accion: "serie", ver: s.titulo });
        }
      });
    });
    return items;
  }

  // Lo que depende de las series (la bandeja y la agenda del teléfono) se pone al día
  function avisarCambios() {
    try { if (window.TuHoy && TuHoy.pintar) TuHoy.pintar(); } catch (e) {}
    try { if (window.AvisosTelefono && AvisosTelefono.guardarAgenda) AvisosTelefono.guardarAgenda().catch(() => {}); } catch (e) {}
  }

  // Cada 6 horas, en silencio: lee la pestaña series (y los capítulos, si cambió). No con el ahorro de datos.
  async function refrescarFondo() {
    if (!seriesCat.length && !hecha) usarCache();
    if (document.hidden || cargando || datosLimitados() || Date.now() - hecha < SEIS_HORAS) return;
    if (!document.body.classList.contains("con-sesion")) return;
    if (!(await cargarSeriesApp(false))) return;
    if (abierta()) recargar();
    avisarCambios();
  }

  /* ---------- La ventana ---------- */
  if (!ventana || !boton || !lista) return;

  function abrirVentana(titulo) {
    if (!seriesCat.length) usarCache();
    if (!abierta()) deDonde = document.activeElement;
    ventana.classList.add("abierto");
    serieActual = null;
    abiertas = null;
    const s = titulo ? buscar(titulo) : null;
    if (s) abrirSerieDetalle(s.titulo); else renderSeriesLista();
    lista.parentElement.scrollTop = 0;
    if (Date.now() - hecha > DOS_MINUTOS || !seriesCat.length) {
      const pintada = cargarSeriesApp(true).then(ok => {
        if (!ok || !abierta()) { if (!seriesCat.length && abierta()) recargar(); return; }
        const t = titulo && !serieActual ? buscar(titulo) : null;
        if (t) abrirSerieDetalle(t.titulo); else recargar();
        avisarCambios();
      });
      if (!seriesCat.length) renderSeriesLista();   // «Cargando tus series…»
      pintada.catch(() => {});
    }
    setTimeout(() => { const c = document.getElementById("cerrarSeries"); if (c) c.focus(); }, 60);
  }

  function cerrarVentana() {
    if (!abierta()) return;
    ventana.classList.remove("abierto");
    if (deDonde && document.contains(deDonde) && typeof deDonde.focus === "function") deDonde.focus({ preventScroll: true });
    deDonde = null;
  }

  boton.addEventListener("click", () => abrirVentana(null));
  document.getElementById("cerrarSeries").addEventListener("click", cerrarVentana);
  ventana.addEventListener("click", e => { if (e.target === ventana) cerrarVentana(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && abierta()) cerrarVentana();
  });

  lista.addEventListener("click", e => {
    const tarjetaSerie = e.target.closest("[data-serie]");
    if (tarjetaSerie) {
      yLista = lista.parentElement.scrollTop;
      abiertas = null;
      abrirSerieDetalle(tarjetaSerie.dataset.serie);
      lista.parentElement.scrollTop = 0;
      const v = document.getElementById("serieVolver");
      if (v) v.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("#serieVolver")) {
      const previa = serieActual;
      serieActual = null;
      renderSeriesLista();
      lista.parentElement.scrollTop = yLista;
      const t = previa && lista.querySelector('[data-foco="' + CSS.escape("s:" + previa) + '"]');
      if (t) t.focus({ preventScroll: true });
      return;
    }
    const cap = e.target.closest("[data-cap]");
    if (cap) { if (!cap.disabled) alternarCapitulo(cap.dataset.cap); return; }
    const temp = e.target.closest("[data-marcar-temp]");
    if (temp) { alternarTemporada(temp.dataset.marcarTemp); return; }
    const desp = e.target.closest("[data-abrir-temp]");
    if (desp) { desplegar(desp); return; }
    if (e.target.closest("[data-avisar]")) alternarAviso();
  });

  // Al arrancar: la copia guardada (sin estorbar la carga de la app) y, ya con tu catálogo, la revisión de fondo
  setTimeout(() => { usarCache(); if (seriesCat.length) avisarCambios(); }, 6000);
  cuandoHayCatalogo(() => setTimeout(refrescarFondo, 8000));
  setInterval(refrescarFondo, 30 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(refrescarFondo, 2000); });

  window.seriesApi = {
    lista: () => seriesCat,
    // La ficha de una serie puede abrirse antes de la carga diferida: lee la copia guardada al momento
    asegurar: () => { if (!seriesCat.length) usarCache(); },
    progreso: progresoSerie,
    proximo: s => proximoDe(s, alDia()),
    siguiendo: siguiendo,
    avisos: avisosBandeja,
    agenda: agendaTelefono,
    abrir: titulo => abrirVentana(titulo)
  };
})();

if (window.Nucleo) {
  Nucleo.registrar("ficha-series", { version: "2.0", emite: [], escucha: [] });
}
