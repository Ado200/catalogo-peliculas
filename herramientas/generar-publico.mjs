#!/usr/bin/env node
/* Genera las fichas públicas del catálogo: una página por título en p/<slug>.html
   y una vitrina en p/index.html. Cada ficha lleva etiquetas Open Graph para que el
   enlace muestre póster y sinopsis al pegarlo en WhatsApp, Telegram, etc.

   Entrada: el CSV de la pestaña del catálogo, publicada en la web desde Google Sheets.
     CATALOGO_CSV_URL=https://docs.google.com/.../pub?output=csv  node herramientas/generar-publico.mjs
     node herramientas/generar-publico.mjs ruta/al/catalogo.csv        (para probar en local)

   Solo copia los campos de LISTA_PUBLICA: nunca el enlace para ver la película,
   ni marcas, notas o estrellas (esas viven en el Drive de cada persona, no en la hoja). */

import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CARPETA = path.join(RAIZ, "p");
const SITIO = (process.env.SITIO_URL || "https://ado200.github.io/catalogo-peliculas/").replace(/\/?$/, "/");
// Las fichas se pueden compartir, pero no aparecen en buscadores. Cambia a "true" para que sí.
const INDEXAR = process.env.INDEXAR === "true";

/* ---------- CSV (RFC 4180: comillas, comas y saltos de línea dentro de celdas) ---------- */
function leerCsv(texto) {
  const filas = [];
  let fila = [], celda = "", comillas = false;
  texto = texto.replace(/^﻿/, "");
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false;
      } else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda); filas.push(fila); fila = []; celda = "";
    } else celda += c;
  }
  if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}

/* ---------- Mismas reglas que la app (app-01c-inicio-secciones.js) ---------- */
function slugDe(titulo) {
  return String(titulo || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// El primer título con un nombre se queda con él; los repetidos llevan el año (respira-2024).
function asignarSlugs(peliculas) {
  const usados = new Set();
  for (const p of peliculas) {
    const base = slugDe(p.titulo) || "titulo";
    let s = base;
    if (usados.has(s) && p["año"]) s = base + "-" + slugDe(p["año"]);
    for (let n = 2; usados.has(s); n++) s = base + "-" + n;
    usados.add(s);
    p.slug = s;
  }
}

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function recortar(texto, max) {
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  return corte.slice(0, Math.max(corte.lastIndexOf(" "), max * 0.6)).replace(/[\s,.;:]+$/, "") + "…";
}

// Pósters de TMDB: pide un tamaño suficiente para la vista previa (WhatsApp recorta las pequeñas)
function imagen(url, tam = "w500") {
  const u = String(url || "").trim();
  if (!/^https:\/\//.test(u)) return "";
  return u.replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, `$1${tam}/`);
}

function trailer(p) {
  for (const k of ["trailer_es", "trailer_en"]) {
    const v = String(p[k] || "").trim();
    if (/^[\w-]{6,20}$/.test(v)) return v;
  }
  return "";
}

function paleta(p) {
  const c = String(p.paleta_poster || "").split(",").map(x => x.trim()).filter(x => /^#[0-9a-f]{6}$/i.test(x));
  return c.length ? [c[0], c[1] || c[0], c[2] || c[0]] : ["#3b4a6b", "#2a3350", "#1a2036"];
}

function reparto(p) {
  const nombres = String(p.reparto || "").split(",").map(x => x.trim()).filter(Boolean);
  try { Object.keys(JSON.parse(p.actores_info || "{}") || {}).forEach(n => nombres.push(n)); } catch (e) {}
  return [...new Set(nombres)].slice(0, 10);
}

const esSerie = p => /serie/i.test(p.tipo || "");

// "2024-03-01" → "1 de marzo de 2024"; cualquier otro formato se deja como viene
function fecha(v) {
  const m = String(v || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(v || "").trim();
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/* ---------- Plantillas ---------- */
const ESTILO = `
:root{color-scheme:dark;--fondo:#07090f;--texto:#eef1f7;--gris:#9aa3b5;--tarjeta:rgba(255,255,255,.06);--borde:rgba(255,255,255,.1);--azul:#3b82f6}
*{box-sizing:border-box}
body{margin:0;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--fondo);color:var(--texto);min-height:100vh}
a{color:inherit}
.fondo{position:fixed;inset:0;z-index:-1;background:radial-gradient(circle at 0 0,var(--c1) 0,transparent 55%),radial-gradient(circle at 100% 0,var(--c2) 0,transparent 55%),radial-gradient(circle at 50% 110%,var(--c3) 0,transparent 60%),var(--fondo);opacity:.55}
main{max-width:920px;margin:0 auto;padding:28px 18px 40px}
.cab{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px;font-size:14px;color:var(--gris)}
.cab a{text-decoration:none}
.ficha{display:grid;grid-template-columns:minmax(0,260px) 1fr;gap:28px;align-items:start}
.ficha img.poster{width:100%;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.55);display:block}
h1{font-size:clamp(28px,5vw,42px);line-height:1.1;margin:0 0 6px}
.meta{color:var(--gris);margin:0 0 14px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:0;list-style:none}
.chips li{background:var(--tarjeta);border:1px solid var(--borde);border-radius:999px;padding:3px 11px;font-size:13px}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0 0 18px;font-size:14px}
dt{color:var(--gris)}dd{margin:0}
.sinopsis{font-size:17px;margin:0 0 22px}
.acciones{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:26px}
.boton{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:10px 18px;font-weight:600;font-size:15px;text-decoration:none;border:1px solid var(--borde);background:var(--tarjeta);cursor:pointer;color:var(--texto)}
.boton.principal{background:var(--azul);border-color:var(--azul);color:#fff}
.trailer{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000;margin-bottom:26px}
.trailer img,.trailer iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:0}
.trailer button{position:absolute;inset:0;border:0;background:rgba(0,0,0,.25);color:#fff;font-size:20px;font-weight:600;cursor:pointer}
.trailer button span{display:inline-grid;place-items:center;width:72px;height:72px;border-radius:50%;background:rgba(0,0,0,.6);font-size:28px;margin-bottom:8px}
footer{margin-top:34px;font-size:12px;color:var(--gris);border-top:1px solid var(--borde);padding-top:14px}
.rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:14px}
.rejilla a{text-decoration:none;font-size:13px}
.rejilla img,.rejilla .sin{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:12px;display:grid;place-items:center;background:var(--tarjeta);font-size:32px}
.rejilla b{display:block;margin-top:6px;line-height:1.25}
.rejilla small{color:var(--gris)}
.buscar{width:100%;padding:11px 16px;border-radius:999px;border:1px solid var(--borde);background:var(--tarjeta);color:var(--texto);font-size:15px;margin:0 0 18px}
@media (max-width:640px){.ficha{grid-template-columns:1fr}.ficha img.poster{max-width:220px;margin:0 auto}}
`.trim();

const PIE = `<footer>Datos e imágenes de <a href="https://www.themoviedb.org/" rel="noopener">TMDB</a>. Este producto utiliza la API de TMDB, pero no está respaldado ni certificado por TMDB.</footer>`;

function cabeza({ titulo, descripcion, url, imagenUrl, tipoOg, colores, extra = "" }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
${INDEXAR ? "" : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="Mi catálogo de películas">
<meta property="og:locale" content="es_MX">
<meta property="og:type" content="${tipoOg}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(url)}">
${imagenUrl ? `<meta property="og:image" content="${esc(imagenUrl)}">\n<meta property="og:image:alt" content="Póster de ${esc(titulo)}">\n` : ""}<meta name="twitter:card" content="${imagenUrl ? "summary_large_image" : "summary"}">
<meta name="theme-color" content="${colores[2]}">
<link rel="icon" type="image/png" href="../icon-192.png">
<style>${ESTILO}</style>
${extra}</head>`;
}

function paginaFicha(p) {
  const url = SITIO + "p/" + p.slug + ".html";
  const anio = String(p["año"] || "").trim();
  const titulo = p.titulo + (anio ? ` (${anio})` : "");
  const sinopsis = String(p.sinopsis || "").trim();
  const descripcion = recortar(sinopsis || `${p.tipo || "Película"} · ${p.genero || ""}`, 200);
  const poster = imagen(p.portada);
  const yt = trailer(p);
  const colores = paleta(p);
  const generos = String(p.genero || "").split(",").map(g => g.trim()).filter(Boolean);
  const actores = reparto(p);
  const meta = [p.tipo, anio, p.duracion, p.pais].map(x => String(x || "").trim()).filter(Boolean).join(" · ");

  const ld = {
    "@context": "https://schema.org",
    "@type": esSerie(p) ? "TVSeries" : "Movie",
    name: p.titulo,
    ...(anio && { dateCreated: anio }),
    ...(sinopsis && { description: sinopsis }),
    ...(poster && { image: poster }),
    ...(generos.length && { genre: generos }),
    ...(p.director && { director: String(p.director).split(",").map(n => ({ "@type": "Person", name: n.trim() })) }),
    ...(actores.length && { actor: actores.map(n => ({ "@type": "Person", name: n })) }),
    ...(yt && { trailer: { "@type": "VideoObject", name: "Tráiler de " + p.titulo, embedUrl: "https://www.youtube.com/embed/" + yt, thumbnailUrl: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` } })
  };
  const ldTexto = JSON.stringify(ld).replace(/</g, "\\u003c");

  const filas = [
    ["Dirección", p.director],
    ["Reparto", actores.join(", ")],
    ["Estreno", fecha(p.estreno)],
    ["Saga", p.saga]
  ].filter(([, v]) => String(v || "").trim());

  return `${cabeza({ titulo, descripcion, url, imagenUrl: poster, tipoOg: esSerie(p) ? "video.tv_show" : "video.movie", colores,
    extra: `<script type="application/ld+json">${ldTexto}</script>\n` })}
<body style="--c1:${colores[0]};--c2:${colores[1]};--c3:${colores[2]}">
<div class="fondo" aria-hidden="true"></div>
<main>
  <nav class="cab"><a href="./">← Todo el catálogo</a><a href="../?id=${esc(p.slug)}">Abrir en mi catálogo</a></nav>
  <article class="ficha">
    ${poster ? `<img class="poster" src="${esc(poster)}" alt="Póster de ${esc(p.titulo)}" width="500" height="750">` : "<div></div>"}
    <div>
      <h1>${esc(p.titulo)}</h1>
      ${meta ? `<p class="meta">${esc(meta)}</p>` : ""}
      ${generos.length ? `<ul class="chips">${generos.map(g => `<li>${esc(g)}</li>`).join("")}</ul>` : ""}
      ${sinopsis ? `<p class="sinopsis">${esc(sinopsis)}</p>` : ""}
      ${filas.length ? `<dl>${filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
      <div class="acciones">
        ${yt ? `<a class="boton principal" href="https://www.youtube.com/watch?v=${esc(yt)}" rel="noopener">▶ Ver tráiler</a>` : ""}
        ${p.tmdb_id && /^\d+$/.test(String(p.tmdb_id).trim()) ? `<a class="boton" href="https://www.themoviedb.org/${esSerie(p) ? "tv" : "movie"}/${esc(String(p.tmdb_id).trim())}" rel="noopener">Ver en TMDB</a>` : ""}
        <button class="boton" type="button" id="compartir" hidden>Compartir</button>
      </div>
    </div>
  </article>
  ${yt ? `<div class="trailer" id="trailer"><img src="https://i.ytimg.com/vi/${esc(yt)}/hqdefault.jpg" alt="" loading="lazy"><button type="button" data-yt="${esc(yt)}" aria-label="Reproducir el tráiler de ${esc(p.titulo)}"><span>▶</span><br>Reproducir tráiler</button></div>` : ""}
  ${PIE}
</main>
<script>
(function(){
  var t=document.querySelector("#trailer button");
  if(t)t.addEventListener("click",function(){
    var f=document.createElement("iframe");
    f.src="https://www.youtube-nocookie.com/embed/"+t.dataset.yt+"?autoplay=1&rel=0&hl=es&cc_lang_pref=es";
    f.title="Tráiler";f.allow="autoplay; encrypted-media; picture-in-picture";f.allowFullscreen=true;
    t.parentNode.replaceChildren(f);
  });
  var c=document.getElementById("compartir");
  if(navigator.share&&c){c.hidden=false;c.addEventListener("click",function(){
    navigator.share({title:document.title,url:location.href}).catch(function(){});
  });}
})();
</script>
</body>
</html>
`;
}

function paginaIndice(peliculas) {
  const url = SITIO + "p/";
  const conPoster = peliculas.find(p => imagen(p.portada));
  const tarjetas = [...peliculas]
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "es"))
    .map(p => {
      const poster = imagen(p.portada, "w342");
      return `<a href="${esc(p.slug)}.html" data-buscar="${esc(slugDe(p.titulo + " " + (p["año"] || "") + " " + (p.genero || "") + " " + (p.director || "")).replace(/-/g, " "))}">` +
        (poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : `<span class="sin">🎬</span>`) +
        `<b>${esc(p.titulo)}</b><small>${esc([p["año"], p.tipo].filter(Boolean).join(" · "))}</small></a>`;
    }).join("\n");
  return `${cabeza({ titulo: "Mi catálogo de películas", descripcion: `${peliculas.length} películas y series para ver.`, url,
    imagenUrl: conPoster ? imagen(conPoster.portada) : "", tipoOg: "website", colores: paleta({}) })}
<body style="--c1:#3b4a6b;--c2:#2a3350;--c3:#1a2036">
<div class="fondo" aria-hidden="true"></div>
<main>
  <nav class="cab"><b>Mi catálogo de películas</b><a href="../">Abrir la app</a></nav>
  <input class="buscar" type="search" placeholder="Buscar por título, año, género o dirección" aria-label="Buscar en el catálogo" id="buscar">
  <div class="rejilla" id="rejilla">
${tarjetas}
  </div>
  ${PIE}
</main>
<script>
(function(){
  var q=document.getElementById("buscar"),items=document.querySelectorAll("#rejilla a");
  q.addEventListener("input",function(){
    var t=q.value.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().trim();
    items.forEach(function(a){a.hidden=t&&a.dataset.buscar.indexOf(t)<0;});
  });
})();
</script>
</body>
</html>
`;
}

/* ---------- Principal ---------- */
async function leerEntrada() {
  const ruta = process.argv[2];
  if (ruta) return readFile(ruta, "utf8");
  const fuente = process.env.CATALOGO_CSV_URL;
  if (!fuente) throw new Error("Falta CATALOGO_CSV_URL (o pasa la ruta de un CSV).");
  const r = await fetch(fuente, { redirect: "follow" });
  if (!r.ok) throw new Error("No pude descargar el CSV: HTTP " + r.status);
  const texto = await r.text();
  if (/^\s*<(!doctype|html)/i.test(texto)) throw new Error("La URL devolvió una página, no un CSV. Revisa que esté publicada como CSV.");
  return texto;
}

async function main() {
  const filas = leerCsv(await leerEntrada());
  const encabezados = (filas[0] || []).map(h => h.trim());
  if (!encabezados.includes("titulo")) throw new Error('El CSV no tiene la columna "titulo". ¿Publicaste la pestaña correcta?');

  // Igual que la app: una fila sin la primera celda no es un título
  const peliculas = filas.slice(1)
    .filter(f => String(f[0] || "").trim())
    .map(f => Object.fromEntries(encabezados.map((h, i) => [h, String(f[i] ?? "").trim()])))
    .filter(p => p.titulo);
  if (!peliculas.length) throw new Error("El CSV no tiene títulos. No borro las fichas existentes.");
  asignarSlugs(peliculas);

  await mkdir(CARPETA, { recursive: true });
  const nuevas = new Set(["index.html"]);
  for (const p of peliculas) {
    await writeFile(path.join(CARPETA, p.slug + ".html"), paginaFicha(p));
    nuevas.add(p.slug + ".html");
  }
  await writeFile(path.join(CARPETA, "index.html"), paginaIndice(peliculas));

  // Quita fichas de títulos que ya no están en la hoja
  let borradas = 0;
  for (const f of await readdir(CARPETA)) {
    if (f.endsWith(".html") && !nuevas.has(f)) { await unlink(path.join(CARPETA, f)); borradas++; }
  }
  console.log(`Fichas: ${peliculas.length} · borradas: ${borradas} · en ${path.relative(RAIZ, CARPETA)}/`);
}

main().catch(e => { console.error("Error: " + e.message); process.exit(1); });
