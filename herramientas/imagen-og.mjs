/* Imagen para compartir (1200×630) de cada ficha pública: la que muestran WhatsApp, Telegram,
   X o Facebook al pegar el enlace. Fondo de la película (o el póster desenfocado), póster,
   título, datos y la marca del catálogo.

   Usa sharp (npm) y las fuentes del sistema: en GitHub Actions el flujo instala sharp y la
   fuente Inter. Si sharp no está disponible, el generador sigue usando el póster como vista previa. */

const W = 1200, H = 630;
const POSTER = { x: 72, y: 90, w: 300, h: 450, r: 20 };
const TEXTO = { x: 432, ancho: 696 };
const FAMILIA = "Inter Display,Inter,DejaVu Sans";
const FAMILIA_TEXTO = "Inter,DejaVu Sans";

// Texto para Pango (lenguaje de marcas parecido a XML)
const marca = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const hexARgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

export function cargarSharp() {
  return import("sharp").then(m => m.default || m).catch(() => null);
}

// Renderiza un texto (con ajuste de línea) y devuelve { buffer, ancho, alto }
async function texto(sharp, contenido, { fuente, color = "#ffffff", ancho = TEXTO.ancho, interlineado = 0, alinear = "left" }) {
  const img = sharp({
    text: {
      text: `<span foreground="${color}">${contenido}</span>`,
      font: fuente,
      width: ancho,
      wrap: "word",
      align: alinear,
      rgba: true,
      spacing: interlineado
    }
  });
  const buffer = await img.png().toBuffer();
  const meta = await sharp(buffer).metadata();
  return { buffer, ancho: meta.width, alto: meta.height };
}

// El título más grande que quepa en 3 renglones
async function tituloAjustado(sharp, titulo) {
  for (const tam of [70, 62, 54, 48, 42]) {
    const t = await texto(sharp, marca(titulo), { fuente: `${FAMILIA} ExtraBold ${tam}` });
    if (t.alto <= tam * 1.28 * 3) return t;
  }
  const corto = titulo.length > 70 ? titulo.slice(0, 68).replace(/\s+\S*$/, "") + "…" : titulo;
  return texto(sharp, marca(corto), { fuente: `${FAMILIA} ExtraBold 42` });
}

function svg(contenido) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${contenido}</svg>`);
}

/* datos: { titulo, tipo, anio, generos[], duracion, director, voto, clasificacion, plataformas[], colores[3 hex] }
   imagenes: { poster: Buffer|null, fondo: Buffer|null } */
export async function crearImagenOg(sharp, datos, imagenes) {
  const colores = (datos.colores || []).map(hexARgb).filter(Boolean);
  const [c1, c2, c3] = colores.length ? [colores[0], colores[1] || colores[0], colores[2] || colores[0]] : [[59, 74, 107], [42, 51, 80], [26, 32, 54]];
  const rgba = (c, a) => `rgba(${c.join(",")},${a})`;

  // 1) Fondo: la escena de la película, o el póster muy desenfocado, o los colores del póster
  let base;
  if (imagenes.fondo) {
    base = await sharp(imagenes.fondo).resize(W, H, { fit: "cover", position: "attention" })
      .blur(1.2).modulate({ brightness: 0.62, saturation: 1.08 }).toBuffer();
  } else if (imagenes.poster) {
    base = await sharp(imagenes.poster).resize(W, H, { fit: "cover" })
      .blur(34).modulate({ brightness: 0.55, saturation: 1.3 }).toBuffer();
  } else {
    base = await sharp(svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(${c1})"/><stop offset=".55" stop-color="rgb(${c2})"/><stop offset="1" stop-color="rgb(${c3})"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>`))
      .modulate({ brightness: 0.6 }).png().toBuffer();
  }

  // 2) Velo para leer el texto con cualquier imagen, y la luz del color del póster detrás del póster
  const velo = svg(`
    <defs>
      <linearGradient id="izq" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#05070c" stop-opacity=".9"/>
        <stop offset=".5" stop-color="#05070c" stop-opacity=".74"/>
        <stop offset="1" stop-color="#05070c" stop-opacity=".5"/>
      </linearGradient>
      <linearGradient id="abajo" x1="0" y1="0" x2="0" y2="1">
        <stop offset=".55" stop-color="#05070c" stop-opacity="0"/>
        <stop offset="1" stop-color="#05070c" stop-opacity=".55"/>
      </linearGradient>
      <radialGradient id="luz" cx="${POSTER.x + POSTER.w / 2}" cy="${POSTER.y + POSTER.h / 2}" r="420" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${rgba(c1, 0.5)}"/>
        <stop offset="1" stop-color="${rgba(c1, 0)}"/>
      </radialGradient>
      <filter id="sombra" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
    </defs>
    <rect width="100%" height="100%" fill="url(#izq)"/>
    <rect width="100%" height="100%" fill="url(#abajo)"/>
    <rect width="100%" height="100%" fill="url(#luz)"/>
    ${imagenes.poster ? `<rect x="${POSTER.x + 6}" y="${POSTER.y + 22}" width="${POSTER.w - 12}" height="${POSTER.h - 8}" rx="${POSTER.r}" fill="#000" opacity=".7" filter="url(#sombra)"/>` : ""}
    <rect x="0" y="${H - 6}" width="${W}" height="6" fill="${rgba(c1, 0.95)}"/>`);

  const capas = [{ input: velo, left: 0, top: 0 }];

  // 3) Póster con esquinas redondas (o iniciales si no hay)
  if (imagenes.poster) {
    const mascara = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${POSTER.w}" height="${POSTER.h}"><rect width="${POSTER.w}" height="${POSTER.h}" rx="${POSTER.r}" ry="${POSTER.r}"/></svg>`);
    const poster = await sharp(imagenes.poster).resize(POSTER.w, POSTER.h, { fit: "cover" })
      .composite([{ input: mascara, blend: "dest-in" }]).png().toBuffer();
    capas.push({ input: poster, left: POSTER.x, top: POSTER.y });
  } else {
    const iniciales = String(datos.titulo || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase();
    capas.push({ input: svg(`<rect x="${POSTER.x}" y="${POSTER.y}" width="${POSTER.w}" height="${POSTER.h}" rx="${POSTER.r}" fill="${rgba(c2, 0.9)}"/>`), left: 0, top: 0 });
    const t = await texto(sharp, marca(iniciales), { fuente: `${FAMILIA} ExtraBold 96`, ancho: POSTER.w, alinear: "centre" });
    capas.push({ input: t.buffer, left: POSTER.x + Math.round((POSTER.w - t.ancho) / 2), top: POSTER.y + Math.round((POSTER.h - t.alto) / 2) });
  }

  // 4) Textos
  const piezas = [];
  const etiqueta = [datos.tipo, datos.anio].filter(Boolean).join(" · ").toUpperCase();
  if (etiqueta) piezas.push({ t: await texto(sharp, marca(etiqueta), { fuente: `${FAMILIA_TEXTO} Bold 22`, color: "#c9cfdb" }), antes: 0 });
  piezas.push({ t: await tituloAjustado(sharp, datos.titulo || ""), antes: 10 });
  const meta = [datos.generos && datos.generos.slice(0, 3).join(", "), datos.duracion].filter(Boolean).join(" · ");
  if (meta) piezas.push({ t: await texto(sharp, marca(meta), { fuente: `${FAMILIA_TEXTO} Medium 27`, color: "#e6e9f0" }), antes: 16 });
  if (datos.director) piezas.push({ t: await texto(sharp, marca(datos.director), { fuente: `${FAMILIA_TEXTO} 25`, color: "#c9cfdb" }), antes: 8 });

  // Pastillas: calificación de TMDB, clasificación y dónde verla
  const pastillas = [];
  if (datos.voto) pastillas.push({ texto: `★ ${datos.voto}`, chico: "TMDB", fuerte: true });
  if (datos.clasificacion) pastillas.push({ texto: datos.clasificacion });
  if (datos.plataformas && datos.plataformas.length) pastillas.push({ texto: "En " + datos.plataformas.slice(0, 2).join(" y ") });
  let filaPastillas = null;
  if (pastillas.length) {
    const hechas = [];
    for (const p of pastillas) {
      const contenido = marca(p.texto) + (p.chico ? ` <span size="small" foreground="#c9cfdb">${marca(p.chico)}</span>` : "");
      const t = await texto(sharp, contenido, { fuente: `${FAMILIA_TEXTO} SemiBold 24`, color: p.fuerte ? "#ffd84d" : "#ffffff", ancho: 600 });
      hechas.push({ ...p, t });
    }
    filaPastillas = hechas;
  }

  const altoPastillas = filaPastillas ? 46 + 22 : 0;
  const altoTextos = piezas.reduce((s, x) => s + x.antes + x.t.alto, 0) + altoPastillas;
  let y = Math.max(40, Math.round(POSTER.y + (POSTER.h - altoTextos) / 2) - 6);
  for (const x of piezas) {
    y += x.antes;
    capas.push({ input: x.t.buffer, left: TEXTO.x, top: y });
    y += x.t.alto;
  }
  if (filaPastillas) {
    y += 22;
    let xx = TEXTO.x;
    const fondos = [];
    const textos = [];
    for (const p of filaPastillas) {
      const anchoP = p.t.ancho + 36;
      if (xx + anchoP > TEXTO.x + TEXTO.ancho) break;
      fondos.push(`<rect x="${xx}" y="${y}" width="${anchoP}" height="46" rx="23" fill="${p.fuerte ? "rgba(255,216,77,.16)" : "rgba(255,255,255,.14)"}" stroke="rgba(255,255,255,.18)"/>`);
      textos.push({ input: p.t.buffer, left: xx + 18, top: y + Math.round((46 - p.t.alto) / 2) });
      xx += anchoP + 10;
    }
    capas.push({ input: svg(fondos.join("")), left: 0, top: 0 }, ...textos);
  }

  // 5) Marca del catálogo abajo a la derecha (claqueta dibujada, sin emoji)
  const nombre = await texto(sharp, "Mi catálogo de películas", { fuente: `${FAMILIA_TEXTO} SemiBold 22`, color: "#dfe3ec", ancho: 500 });
  const xMarca = W - 60 - nombre.ancho;
  const yMarca = H - 52 - nombre.alto;
  capas.push({
    input: svg(`<g transform="translate(${xMarca - 36},${yMarca + Math.round(nombre.alto / 2) - 12})" fill="none" stroke="#dfe3ec" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2" y="10" width="22" height="13" rx="2.5"/><path d="M2.2 10 3.4 4.6l19.4-2.6.7 5.6z"/><path d="M8.8 3.8l2.6 4.7M15.2 2.9l2.6 4.7"/></g>`),
    left: 0, top: 0
  });
  capas.push({ input: nombre.buffer, left: xMarca, top: yMarca });

  return sharp(base).composite(capas).jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: "4:2:0" }).toBuffer();
}
