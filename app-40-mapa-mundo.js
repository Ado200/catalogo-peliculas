/* ===== Mapa del mundo: los países de tus películas, pintados («Mapa de viaje» y el Pasaporte de cine) =====
   Las formas viven en vendor/mapa-mundo.json (≈30 KB; lo genera herramientas/mapa-mundo.mjs con datos de Natural Earth)
   y se descargan la primera vez que abres un mapa, no al abrir la app; luego quedan guardadas y sirven sin conexión.
   Cada país se pinta según su estado: «visto» (viste algo de ahí), «catalogo» (tienes algo por ver) o nada.
   El mapa es una imagen para la vista: la lista de países que lo acompaña es el camino con teclado y lector de pantalla. */
(function () {
  const MAPA_URL = "vendor/mapa-mundo.json?v=eb711d3927";
  const REGIONES = [["mundo", "Mundo"], ["america", "América"], ["europa", "Europa"], ["asia", "Asia"], ["africa", "África"], ["oceania", "Oceanía"]];
  const PUNTO = 4.5, TOQUE = 14, CHICO = 9;   // en píxeles de pantalla: radio del punto, radio del área de toque y tamaño bajo el que un país lleva punto
  let datos = null, carga = null;

  function cargar() {
    if (datos) return Promise.resolve(datos);
    if (!carga) {
      carga = fetch(MAPA_URL)
        .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(j => (datos = j))
        .catch(e => { carga = null; throw e; });
    }
    return carga;
  }

  const reducido = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Lleva un recuadro [x, y, ancho, alto] a la proporción del lienzo, con un poco de aire y sin salirse de él
  function encajar(caja, W, H) {
    let [x, y, w, h] = caja;
    const aire = Math.max(w, h) * 0.04;
    x -= aire; y -= aire; w += 2 * aire; h += 2 * aire;
    const r = W / H;
    if (w / h < r) { const nw = h * r; x -= (nw - w) / 2; w = nw; } else { const nh = w / r; y -= (nh - h) / 2; h = nh; }
    if (w > W || h > H) return [0, 0, W, H];
    return [Math.max(0, Math.min(x, W - w)), Math.max(0, Math.min(y, H - h)), w, h];
  }

  /* dibujar(caja, opciones) pinta el mapa en «caja» y devuelve un control: { seleccionar(código) }.
     opciones:
       estados   { "US": "visto", "FR": "catalogo" }
       nombre(c) el nombre del país (por omisión, nombrePais de app-05a)
       info(c)   la segunda línea del globo («3 películas · 1 vista»)
       alTocar(c) al tocar un país, tenga o no películas
       regiones  muestra los botones para acercar (Mundo · América · …)
       leyenda   [["visto", "Vistas"], ["catalogo", "Por ver"], ["", "Sin películas"]]
       etiqueta  el resumen que lee el lector de pantalla
       seleccion el país marcado al abrir */
  function dibujar(caja, o) {
    o = o || {};
    caja.classList.add("mm");
    caja.innerHTML = '<div class="mm-marco" aria-busy="true"><p class="mm-cargando">Cargando el mapa…</p></div>';
    let armado = null, pendiente = o.seleccion || "";
    const control = {
      seleccionar(c, opciones) { if (armado) armado.seleccionar(c, opciones); else pendiente = c || ""; }
    };
    cargar().then(d => {
      if (!caja.isConnected) return;
      armado = armar(caja, d, o);
      if (pendiente) armado.seleccionar(pendiente, { mover: true });
    }, () => {
      if (!caja.isConnected) return;
      caja.innerHTML = '<p class="meta mm-error">No se pudo cargar el mapa' + (navigator.onLine === false ? " sin conexión" : "") + '. ' + esc(o.sinMapa || "") + '</p>';
    });
    return control;
  }

  function armar(caja, d, o) {
    const W = d.ancho, H = d.alto;
    const estados = o.estados || {};
    const nombre = c => (o.nombre ? o.nombre(c) : (typeof nombrePais === "function" ? nombrePais(c) : c)) || c;
    const datosDe = {};
    d.paises.forEach(([c, trazo, x, y, tam]) => { if (c) datosDe[c] = { trazo, x, y, tam }; });

    const caminos = d.paises.map(([c, trazo]) => trazo
      ? '<path d="' + trazo + '" class="mm-p' + (estados[c] ? " mm-" + estados[c] : "") + '"' + (c ? ' data-c="' + c + '"' : "") + "/>"
      : "").join("");
    const puntos = Object.keys(estados).filter(c => datosDe[c]).map(c => {
      const p = datosDe[c];
      return '<g class="mm-punto mm-' + estados[c] + '" data-c="' + c + '"><circle class="mm-toque" cx="' + p.x + '" cy="' + p.y + '"/>' +
        '<circle class="mm-marca" cx="' + p.x + '" cy="' + p.y + '"/></g>';
    }).join("");
    caja.innerHTML =
      (o.regiones ? '<div class="mm-regiones" role="group" aria-label="Acercar el mapa">' +
        REGIONES.map(([k, t]) => '<button type="button" data-mm-region="' + k + '" aria-pressed="' + (k === "mundo") + '">' + t + "</button>").join("") + "</div>" : "") +
      '<div class="mm-marco" style="aspect-ratio:' + W + " / " + H + '">' +
        '<svg class="mm-lienzo" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(o.etiqueta || "Mapa del mundo") + '">' +
          '<g class="mm-paises">' + caminos + '</g><g class="mm-sel"></g><g class="mm-puntos">' + puntos + "</g></svg>" +
        '<div class="mm-globo" hidden></div></div>' +
      (o.leyenda ? '<ul class="mm-leyenda">' + o.leyenda.map(([clase, texto]) =>
        '<li><i class="mm-muestra' + (clase ? " mm-" + clase : "") + '" aria-hidden="true"></i>' + esc(texto) + "</li>").join("") + "</ul>" : "");

    const svg = caja.querySelector("svg");
    const marco = caja.querySelector(".mm-marco");
    const globo = caja.querySelector(".mm-globo");
    const capaSel = caja.querySelector(".mm-sel");
    let vista = [0, 0, W, H], anim = 0, elegido = "";

    // Los puntos de los países chicos se miden en píxeles de pantalla: se recalculan al acercar
    function ajustarPuntos() {
      const ancho = svg.clientWidth || caja.clientWidth || 340;
      const k = vista[2] / ancho;   // unidades del lienzo por píxel
      caja.querySelectorAll(".mm-punto").forEach(g => {
        const p = datosDe[g.dataset.c];
        const ver = !p.trazo || p.tam / k < CHICO;
        g.style.display = ver ? "" : "none";
        if (!ver) return;
        g.firstChild.setAttribute("r", (TOQUE * k).toFixed(1));
        g.lastChild.setAttribute("r", (PUNTO * k).toFixed(1));
      });
      const anillo = capaSel.querySelector("circle");
      if (anillo) anillo.setAttribute("r", ((PUNTO + 3) * k).toFixed(1));
    }

    function irA(destino) {
      cancelAnimationFrame(anim);
      const inicio = vista.slice(), t0 = performance.now(), dur = reducido() ? 0 : 420;
      const paso = t => {
        const f = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - f, 3);
        vista = inicio.map((v, i) => v + (destino[i] - v) * e);
        svg.setAttribute("viewBox", vista.map(n => n.toFixed(1)).join(" "));
        ajustarPuntos();
        if (f < 1) anim = requestAnimationFrame(paso);
      };
      anim = requestAnimationFrame(paso);
    }

    function region(k) {
      caja.querySelectorAll("[data-mm-region]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mmRegion === k)));
      irA(k === "mundo" || !d.regiones[k] ? [0, 0, W, H] : encajar(d.regiones[k], W, H));
    }

    function seleccionar(c, opciones) {
      elegido = c || "";
      capaSel.innerHTML = "";
      const p = datosDe[elegido];
      if (!p) return;
      if (p.trazo && p.tam / (vista[2] / (svg.clientWidth || 340)) >= CHICO) capaSel.innerHTML = '<path d="' + p.trazo + '"/>';
      else capaSel.innerHTML = '<circle cx="' + p.x + '" cy="' + p.y + '"/>';
      ajustarPuntos();
      // Si el país quedó fuera de lo que se ve, vuelve al mundo entero
      if (opciones && opciones.mover && (p.x < vista[0] || p.x > vista[0] + vista[2] || p.y < vista[1] || p.y > vista[1] + vista[3])) region("mundo");
    }

    // Globo con el nombre: solo con mouse (en el teléfono, tocar el país ya muestra sus películas)
    function mostrarGlobo(e) {
      const g = e.target.closest && e.target.closest("[data-c]");
      if (e.pointerType !== "mouse" || !g) { globo.hidden = true; return; }
      const c = g.dataset.c;
      if (globo.dataset.c !== c) {
        globo.dataset.c = c;
        globo.textContent = "";
        const b = document.createElement("b"); b.textContent = nombre(c);
        const s = document.createElement("span"); s.textContent = o.info ? o.info(c) : "";
        globo.append(b, s);
      }
      globo.hidden = false;
      const r = marco.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const gw = globo.offsetWidth, gh = globo.offsetHeight;
      globo.style.transform = "translate(" + Math.round(x + 14 + gw > r.width ? x - gw - 10 : x + 14) + "px," +
        Math.round(Math.max(4, Math.min(y + 14, r.height - gh - 4))) + "px)";
    }
    svg.addEventListener("pointermove", mostrarGlobo);
    svg.addEventListener("pointerleave", () => { globo.hidden = true; });
    svg.addEventListener("click", e => {
      const g = e.target.closest("[data-c]");
      if (!g) return;
      seleccionar(g.dataset.c);
      if (o.alTocar) o.alTocar(g.dataset.c);
    });
    caja.addEventListener("click", e => {
      const b = e.target.closest("[data-mm-region]");
      if (!b) return;
      region(b.dataset.mmRegion);
      if (b.scrollIntoView) b.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducido() ? "auto" : "smooth" });
    });
    // Botones de región que no caben: se desvanece el lado por el que hay más
    const fila = caja.querySelector(".mm-regiones");
    const bordes = () => {
      if (!fila) return;
      fila.classList.toggle("mas-izq", fila.scrollLeft > 2);
      fila.classList.toggle("mas-der", fila.scrollLeft + fila.clientWidth < fila.scrollWidth - 2);
    };
    if (fila) { fila.addEventListener("scroll", bordes, { passive: true }); bordes(); }

    ajustarPuntos();
    // La ventana puede cambiar de ancho (girar el teléfono): los puntos siguen midiendo lo mismo en pantalla
    if (window.ResizeObserver) new ResizeObserver(() => { ajustarPuntos(); bordes(); }).observe(svg);
    return { seleccionar, region };
  }

  window.MapaMundo = { cargar, dibujar, listo: () => !!datos };
})();
