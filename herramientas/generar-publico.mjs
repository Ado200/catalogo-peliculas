#!/usr/bin/env node
/* Genera las fichas públicas del catálogo: una página por título en p/<slug>.html,
   su imagen para compartir en p/og/<slug>.jpg (1200×630) y una vitrina en p/index.html.
   Cada ficha lleva etiquetas Open Graph para que el enlace muestre la imagen y la sinopsis
   al pegarlo en WhatsApp, Telegram, etc.

   Entrada: el CSV de la pestaña del catálogo, publicada en la web desde Google Sheets.
     CATALOGO_CSV_URL=https://docs.google.com/.../pub?output=csv  node herramientas/generar-publico.mjs
     node herramientas/generar-publico.mjs ruta/al/catalogo.csv        (para probar en local)
   Pruebas sin internet: IMAGENES_LOCALES=<carpeta> toma cada imagen de esa carpeta por su nombre.

   Qué se publica: datos de la película (título, año, sinopsis, reparto, tráiler, dónde verla…)
   y, solo si la llenas en la hoja, tu reseña pública (resena_publica, estrellas_publicas).
   Nunca el enlace para ver la película, ni marcas, notas o estrellas (viven en tu Drive). */

import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarSharp, crearImagenOg } from "./imagen-og.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CARPETA = path.join(RAIZ, "p");
const CARPETA_OG = path.join(CARPETA, "og");
const SITIO = (process.env.SITIO_URL || "https://ado200.github.io/catalogo-peliculas/").replace(/\/?$/, "/");
// Las fichas se pueden compartir, pero no aparecen en buscadores. Cambia a "true" para que sí.
const INDEXAR = process.env.INDEXAR === "true";
// Súbelo cuando cambie el diseño de la imagen para compartir: se vuelven a crear todas
const DISENO_OG = "1";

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

// Columnas opcionales con varios nombres posibles (igual que la app)
function campo(p, ...nombres) {
  for (const n of nombres) {
    const v = String(p[n] ?? "").trim();
    if (v && v !== "-") return v;
  }
  return "";
}

// Imágenes de TMDB: pide el tamaño que se necesita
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

const lista = v => String(v || "").split(",").map(x => x.trim()).filter(Boolean);

function reparto(p) {
  const nombres = lista(p.reparto);
  try { Object.keys(JSON.parse(p.actores_info || "{}") || {}).forEach(n => nombres.push(n)); } catch (e) {}
  return [...new Set(nombres)].slice(0, 12);
}

function fotosReparto(p) {
  try { const o = JSON.parse(p.fotos_reparto || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; }
}

const esSerie = p => /serie/i.test(p.tipo || "");

function minutos(p) {
  const s = String(p.duracion || "");
  const h = s.match(/(\d+)\s*h/), m = s.match(/(\d+)\s*min/);
  if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  const n = s.match(/^\s*(\d+)\s*$/);
  return n ? Number(n[1]) : 0;
}
function duracionTexto(min) {
  if (!min) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
}

const PAIS_ALIAS = {
  "United States of America": "Estados Unidos", "United States": "Estados Unidos", "USA": "Estados Unidos", "EE. UU.": "Estados Unidos", "EEUU": "Estados Unidos",
  "Mexico": "México", "Spain": "España", "France": "Francia", "Italy": "Italia", "Japan": "Japón",
  "South Korea": "Corea del Sur", "Korea": "Corea del Sur", "Germany": "Alemania", "United Kingdom": "Reino Unido",
  "Brazil": "Brasil", "Canada": "Canadá", "Iran": "Irán", "Russia": "Rusia", "Sweden": "Suecia"
};
const paises = p => String(p.pais || "").split(/[,\/]/).map(x => PAIS_ALIAS[x.trim()] || x.trim()).filter(Boolean);

// "2024-03-01" → "1 de marzo de 2024"; cualquier otro formato se deja como viene
function fecha(v) {
  const m = String(v || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(v || "").trim();
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/* ---------- Colores del póster con contraste revisado (igual que la ficha de la app) ---------- */
const hexARgb = h => { const n = parseInt(String(h).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
function luminancia(rgb) {
  const c = rgb.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
const contraste = (a, b) => { const la = luminancia(a), lb = luminancia(b); return (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05); };
function aHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function deHsl(h, s, l) {
  if (!s) return [l, l, l].map(v => Math.round(v * 255));
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
}
function conContraste(rgb, fondo, minimo) {
  let [h, s, l] = aHsl(rgb);
  const aclarar = luminancia(fondo) < .4;
  let c = rgb;
  for (let i = 0; i < 50 && contraste(c, fondo) < minimo; i++) {
    l = aclarar ? Math.min(1, l + .02) : Math.max(0, l - .02);
    c = deHsl(h, s, l);
  }
  return c;
}
const mezcla = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
function masVivo(pal) {
  let mejor = pal[0], puntos = -1;
  pal.forEach(c => { const [, s, l] = aHsl(c); const p = s * (1 - Math.abs(l - .5) * 1.3); if (p > puntos) { puntos = p; mejor = c; } });
  return mejor;
}
function coloresFicha(p) {
  const pal = paleta(p).map(hexARgb);
  const acento = masVivo(pal);
  const fondo = mezcla([8, 9, 13], acento, .1);
  return {
    pal, fondo,
    boton: conContraste(acento, [255, 255, 255], 4.6),
    texto: conContraste(acento, fondo, 4.8),
    acento
  };
}
const rgb = c => `rgb(${c.join(",")})`;

/* ---------- Dónde verla (mismos colores que la ficha de la app) ---------- */
const PROVEEDORES = [
  [/netflix/i, "#e50914", "N"], [/prime|amazon/i, "#00a8e1", "P"], [/disney/i, "#113ccf", "D+"], [/^max$|hbo/i, "#002be7", "M"],
  [/apple/i, "#111111", ""], [/mubi/i, "#001a4d", "M"], [/vix/i, "#ff5a00", "V"], [/paramount/i, "#0064ff", "P+"],
  [/crunchyroll/i, "#f47521", "C"], [/claro/i, "#da291c", "C"], [/mercado/i, "#2d3277", "M"], [/pluto/i, "#000000", "P"],
  [/youtube/i, "#ff0000", "▶"], [/star/i, "#c2185b", "S"]
];
const plataformas = p => campo(p, "donde_ver", "plataformas", "proveedores").split(/[;,]/).map(x => x.trim()).filter(Boolean).slice(0, 8);

/* ---------- Plantillas ---------- */
const ESTILO_BASE = `
:root{color-scheme:dark;--fondo:#07090f;--texto:#eef1f7;--gris:#a3abbd;--tarjeta:rgba(255,255,255,.07);--borde:rgba(255,255,255,.11);--azul:#3b82f6}
*{box-sizing:border-box}
body{margin:0;font:16px/1.55 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--fondo);color:var(--texto);min-height:100vh}
a{color:inherit}
:focus-visible{outline:2px solid #fff;outline-offset:3px}
footer{margin-top:40px;font-size:12px;color:var(--gris);border-top:1px solid var(--borde);padding-top:14px}
`.trim();

const ESTILO_INDICE = `
.fondo{position:fixed;inset:0;z-index:-1;background:radial-gradient(circle at 0 0,var(--c1) 0,transparent 55%),radial-gradient(circle at 100% 0,var(--c2) 0,transparent 55%),radial-gradient(circle at 50% 110%,var(--c3) 0,transparent 60%),var(--fondo);opacity:.55}
main{max-width:920px;margin:0 auto;padding:28px 18px 40px}
.cab{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px;font-size:14px;color:var(--gris)}
.cab a{text-decoration:none}
.rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:14px}
.rejilla a{text-decoration:none;font-size:13px}
.rejilla img,.rejilla .sin{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:12px;display:grid;place-items:center;background:var(--tarjeta);font-size:32px}
.rejilla b{display:block;margin-top:6px;line-height:1.25}
.rejilla small{color:var(--gris)}
.buscar{width:100%;padding:11px 16px;border-radius:999px;border:1px solid var(--borde);background:var(--tarjeta);color:var(--texto);font-size:15px;margin:0 0 18px}
`.trim();

const ESTILO_FICHA = `
body{background:rgb(var(--f))}
.heroe{position:relative;height:clamp(230px,52vw,440px);overflow:hidden;background:linear-gradient(160deg,var(--c1),var(--c2) 55%,var(--c3))}
.heroe img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 30%}
.heroe.borroso img{filter:blur(28px) saturate(1.35);transform:scale(1.3);opacity:.8}
.heroe::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.45) 0,rgba(0,0,0,0) 32%),linear-gradient(180deg,rgba(var(--f),0) 40%,rgba(var(--f),.6) 70%,rgb(var(--f)) 100%)}
.cab{position:absolute;z-index:2;top:0;left:0;right:0;display:flex;justify-content:space-between;gap:10px;padding:14px 16px;font-size:14px;font-weight:600}
.cab a{white-space:nowrap;text-decoration:none;color:#fff;background:rgba(0,0,0,.42);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:8px 14px}
main{position:relative;z-index:1;max-width:860px;margin:0 auto;padding:0 20px 40px}
.cabeza{display:flex;gap:20px;align-items:flex-start;margin-top:-110px}
.poster{flex:0 0 auto;width:140px;height:auto;aspect-ratio:2/3;border-radius:16px;object-fit:cover;background:linear-gradient(160deg,var(--c1),var(--c3));box-shadow:0 24px 50px -14px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.1);display:block}
.poster.sin-poster{display:grid;place-items:center;font-size:40px;font-weight:800;letter-spacing:-.02em;color:rgba(255,255,255,.85)}
.titulos{min-width:0;padding-top:116px}
.kicker{margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--gris)}
h1{font-size:clamp(27px,5.4vw,44px);line-height:1.08;letter-spacing:-.02em;margin:0 0 6px;font-weight:800;overflow-wrap:anywhere}
.meta,.director{color:var(--gris);margin:0;font-size:15px}
.director b{color:var(--acento-texto);font-weight:650}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0;padding:0;list-style:none}
.chips li{background:var(--suave);border-radius:999px;padding:4px 12px;font-size:13.5px;font-weight:600}
.chips .voto b{color:#ffd84d}
.chips small{font-size:10.5px;letter-spacing:.06em;color:var(--gris);margin-left:3px}
.acciones{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0 0}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:999px;padding:0 20px;font:inherit;font-weight:700;font-size:15.5px;text-decoration:none;border:0;background:var(--suave);cursor:pointer;color:var(--texto)}
.boton.principal{background:var(--acento-boton);color:#fff;box-shadow:0 12px 26px -14px var(--acento-boton);flex:1 1 160px}
.boton svg{flex:0 0 auto}
.sinopsis{font-size:17px;line-height:1.6;margin:24px 0 0}
section{margin-top:34px}
h2{font-size:20px;letter-spacing:-.01em;margin:0 0 12px}
.proveedores{display:flex;flex-wrap:wrap;gap:8px}
.proveedor{display:inline-flex;align-items:center;gap:9px;min-height:46px;padding:6px 16px 6px 6px;border-radius:999px;background:var(--suave);text-decoration:none;font-weight:650;font-size:15px}
.proveedor i{width:34px;height:34px;border-radius:50%;display:inline-grid;place-items:center;font-style:normal;color:#fff;font-size:13px;font-weight:800}
.proveedor.buscar{padding:6px 18px}
.fuente{margin:8px 0 0;font-size:12.5px;color:var(--gris)}
.resena blockquote{margin:0;padding:16px 18px;border-radius:18px;background:var(--suave);border-left:3px solid var(--acento-texto);font-size:17px;line-height:1.55}
.resena .estrellas{margin:10px 0 0;color:#ffd84d;letter-spacing:3px;font-size:18px}
.resena .estrellas span{color:rgba(255,255,255,.25)}
.personas{display:flex;gap:14px;overflow-x:auto;margin:0 -20px;padding:4px 20px 8px;list-style:none;scrollbar-width:none}
.personas::-webkit-scrollbar{display:none}
.personas li{flex:0 0 82px;text-align:center;font-size:12.5px;font-weight:600;line-height:1.25}
.personas .foto{width:72px;height:72px;margin:0 auto 6px;border-radius:50%;overflow:hidden;background:var(--suave);display:grid;place-items:center;font-size:20px;font-weight:750;color:var(--acento-texto);box-shadow:0 0 0 2px rgb(var(--f)),0 0 0 3.5px var(--suave-2)}
.personas img{width:100%;height:100%;object-fit:cover}
.personas small{display:block;color:var(--gris);font-weight:500;font-size:11.5px}
.trailer{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#000}
.trailer img,.trailer iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:0}
.trailer button{position:absolute;inset:0;border:0;background:rgba(0,0,0,.28);color:#fff;font:inherit;font-size:17px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
.trailer button span{display:grid;place-items:center;width:72px;height:72px;border-radius:50%;background:var(--acento-boton);box-shadow:0 10px 30px rgba(0,0,0,.45)}
.tecnica{padding:6px 18px 14px;border-radius:18px;background:var(--suave)}
.tecnica h2{margin:12px 0 10px}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 16px;margin:0;font-size:14.5px}
dt{color:var(--gris);font-weight:600}dd{margin:0;overflow-wrap:anywhere}
dd a{color:var(--acento-texto);font-weight:650;text-decoration:none}
@media (min-width:760px){
  main{padding:0 32px 48px}
  .cabeza{gap:28px;margin-top:-170px}
  .poster{width:200px}
  .titulos{padding-top:178px}
  .personas{margin:0 -32px;padding:4px 32px 8px}
  .boton.principal{flex:0 1 340px}
}
@media (max-width:380px){.poster{width:118px}.cabeza{margin-top:-96px}.titulos{padding-top:100px}}
`.trim();

const PIE = `<footer>Datos e imágenes de <a href="https://www.themoviedb.org/" rel="noopener">TMDB</a>. Este producto utiliza la API de TMDB, pero no está respaldado ni certificado por TMDB.</footer>`;

const ICONO_PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const ICONO_EXTERNO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>';

function cabeza({ titulo, descripcion, url, og, tipoOg, colorTema, estilo, extra = "" }) {
  const imagenOg = og && og.url
    ? `<meta property="og:image" content="${esc(og.url)}">\n` +
      (og.ancho ? `<meta property="og:image:width" content="${og.ancho}">\n<meta property="og:image:height" content="${og.alto}">\n<meta property="og:image:type" content="image/jpeg">\n` : "") +
      `<meta property="og:image:alt" content="${esc(og.alt)}">\n<meta name="twitter:image" content="${esc(og.url)}">\n`
    : "";
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
${INDEXAR ? "" : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="Mi catálogo de películas">
<meta property="og:locale" content="es_MX">
<meta property="og:type" content="${tipoOg}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(url)}">
${imagenOg}<meta name="twitter:card" content="${og && og.ancho ? "summary_large_image" : "summary"}">
<meta name="theme-color" content="${colorTema}">
<link rel="icon" type="image/png" href="../icon-192.png">
<link rel="preconnect" href="https://image.tmdb.org">
<style>${ESTILO_BASE}\n${estilo}</style>
${extra}</head>`;
}

function iniciales(n) {
  return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase();
}

function paginaFicha(p) {
  const url = SITIO + "p/" + p.slug + ".html";
  const anio = String(p["año"] || "").trim();
  const titulo = p.titulo + (anio ? ` (${anio})` : "");
  const sinopsis = String(p.sinopsis || "").trim();
  const descripcion = recortar(sinopsis || `${p.tipo || "Película"} · ${p.genero || ""}`, 200);
  const poster = imagen(p.portada);
  const fondo = imagen(campo(p, "fondo", "backdrop", "fondo_url"), "w1280");
  const yt = trailer(p);
  const pal = paleta(p);
  const col = coloresFicha(p);
  const generos = lista(p.genero);
  const directores = lista(p.director);
  const actores = reparto(p);
  const fotos = fotosReparto(p);
  const min = minutos(p);
  const tipo = esSerie(p) ? "Serie" : "Película";
  const meta = [esSerie(p) ? (min ? "Episodios de " + duracionTexto(min) : "") : duracionTexto(min) || p.duracion, paises(p).join(", ")]
    .map(x => String(x || "").trim()).filter(Boolean).join(" · ");
  const voto = Number(String(campo(p, "calificacion_tmdb", "tmdb_calificacion", "voto_tmdb", "tmdb_voto")).replace(",", "."));
  const clasificacion = campo(p, "clasificacion", "certificacion");
  const provs = plataformas(p);
  const enlaceDonde = campo(p, "donde_ver_link");
  const buscarDonde = "https://www.justwatch.com/mx/buscar?q=" + encodeURIComponent(p.titulo);
  const resena = campo(p, "resena_publica", "reseña_publica", "mi_opinion");
  const estrellasResena = Math.max(0, Math.min(5, Math.round(Number(campo(p, "estrellas_publicas", "mis_estrellas")) || 0)));
  const tmdbId = String(p.tmdb_id || "").trim();

  const ld = {
    "@context": "https://schema.org",
    "@type": esSerie(p) ? "TVSeries" : "Movie",
    name: p.titulo,
    ...(anio && { dateCreated: anio }),
    ...(sinopsis && { description: sinopsis }),
    ...(poster && { image: poster }),
    ...(generos.length && { genre: generos }),
    ...(directores.length && { director: directores.map(n => ({ "@type": "Person", name: n })) }),
    ...(actores.length && { actor: actores.map(n => ({ "@type": "Person", name: n })) }),
    ...(clasificacion && { contentRating: clasificacion }),
    ...(yt && { trailer: { "@type": "VideoObject", name: "Tráiler de " + p.titulo, embedUrl: "https://www.youtube.com/embed/" + yt, thumbnailUrl: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` } })
  };
  const ldTexto = JSON.stringify(ld).replace(/</g, "\\u003c");

  const chips = [
    voto > 0 ? `<li class="voto" title="Calificación del público en TMDB"><b aria-hidden="true">★</b> ${voto.toFixed(1)}<small>TMDB</small></li>` : "",
    clasificacion ? `<li title="Clasificación por edad">${esc(clasificacion)}</li>` : "",
    p.saga && p.saga !== "-" ? `<li>Saga ${esc(p.saga)}</li>` : "",
    ...generos.slice(0, 3).map(g => `<li>${esc(g)}</li>`)
  ].filter(Boolean);

  const destinoDonde = /^https:\/\//.test(enlaceDonde) ? enlaceDonde : buscarDonde;
  const donde = provs.length
    ? provs.map(n => {
        const pr = PROVEEDORES.find(x => x[0].test(n)) || [null, rgb(col.boton), n.charAt(0).toUpperCase()];
        return `<a class="proveedor" href="${esc(destinoDonde)}" rel="noopener"><i style="background:${pr[1]}" aria-hidden="true">${esc(pr[2])}</i>${esc(n)}</a>`;
      }).join("")
    : `<a class="proveedor buscar" href="${esc(buscarDonde)}" rel="noopener">Buscar dónde verla en México ${ICONO_EXTERNO}</a>`;

  const personas = [
    ...directores.slice(0, 2).map(n => ({ n, rol: esSerie(p) ? "Creación" : "Dirección" })),
    ...actores.filter(a => !directores.includes(a)).map(n => ({ n, rol: "" }))
  ].slice(0, 14);

  const filas = [
    ["Título", p.titulo],
    ["Tipo", p.tipo],
    ["Año", anio],
    ["Estreno", fecha(p.estreno)],
    [esSerie(p) ? "Episodio" : "Duración", duracionTexto(min) || p.duracion],
    ["País", paises(p).join(", ")],
    ["Género", generos.join(", ")],
    [esSerie(p) ? "Creación" : "Dirección", directores.join(", ")],
    ["Reparto", actores.join(", ")],
    ["Saga", p.saga && p.saga !== "-" ? p.saga : ""],
    ["Clasificación", clasificacion]
  ].filter(([, v]) => String(v || "").trim());

  const estilo = `--c1:${pal[0]};--c2:${pal[1]};--c3:${pal[2]};--f:${col.fondo.join(",")};--acento-boton:${rgb(col.boton)};--acento-texto:${rgb(col.texto)};` +
    `--suave:rgba(${col.acento.join(",")},.2);--suave-2:rgba(${col.acento.join(",")},.4)`;
  const imgHeroe = fondo || imagen(p.portada, "w780");

  return `${cabeza({ titulo, descripcion, url, og: p.og, tipoOg: esSerie(p) ? "video.tv_show" : "video.movie", colorTema: rgb(col.fondo), estilo: ESTILO_FICHA,
    extra: `<script type="application/ld+json">${ldTexto}</script>\n` })}
<body style="${estilo}">
<header class="heroe${fondo ? "" : " borroso"}">
  ${imgHeroe ? `<img src="${esc(imgHeroe)}" alt="" fetchpriority="high">` : ""}
  <nav class="cab"><a href="./">← Catálogo</a><a href="../?id=${esc(p.slug)}">Abrir en mi catálogo</a></nav>
</header>
<main>
  <article>
    <div class="cabeza">
      ${poster ? `<img class="poster" src="${esc(poster)}" srcset="${esc(imagen(p.portada, "w342"))} 342w, ${esc(poster)} 500w" sizes="(min-width: 760px) 200px, 140px" alt="Póster de ${esc(p.titulo)}" width="500" height="750">` : `<div class="poster sin-poster" aria-hidden="true">${esc(iniciales(p.titulo))}</div>`}
      <div class="titulos">
        <p class="kicker">${esc([tipo, anio].filter(Boolean).join(" · "))}</p>
        <h1>${esc(p.titulo)}</h1>
        ${meta ? `<p class="meta">${esc(meta)}</p>` : ""}
        ${directores.length ? `<p class="director">${esSerie(p) ? "Creada por" : "De"} <b>${esc(directores.slice(0, 2).join(" y "))}</b></p>` : ""}
      </div>
    </div>
    ${chips.length ? `<ul class="chips">${chips.join("")}</ul>` : ""}
    <div class="acciones">
      ${yt ? `<a class="boton principal" href="#trailer" data-reproducir>${ICONO_PLAY}Ver tráiler</a>` : `<a class="boton principal" href="#donde">Dónde verla</a>`}
      <button class="boton" type="button" id="compartir" hidden>Compartir</button>
    </div>
    ${sinopsis ? `<p class="sinopsis">${esc(sinopsis)}</p>` : ""}
    <section id="donde" aria-labelledby="dondeT"><h2 id="dondeT">Dónde verla</h2><div class="proveedores">${donde}</div>
      <p class="fuente">${provs.length ? "Disponibilidad en México. Fuente: JustWatch." : "Abre JustWatch con la búsqueda lista."}</p></section>
    ${resena ? `<section class="resena" aria-labelledby="resenaT"><h2 id="resenaT">Mi opinión</h2><blockquote>${esc(resena)}</blockquote>` +
      (estrellasResena ? `<p class="estrellas" aria-label="${estrellasResena} de 5 estrellas">${"★".repeat(estrellasResena)}<span>${"★".repeat(5 - estrellasResena)}</span></p>` : "") + `</section>` : ""}
    ${personas.length ? `<section aria-labelledby="repartoT"><h2 id="repartoT">Reparto</h2><ul class="personas">${personas.map(x => {
      const foto = imagen(fotos[x.n], "w185");
      return `<li><span class="foto">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : esc(iniciales(x.n))}</span>${esc(x.n)}${x.rol ? `<small>${esc(x.rol)}</small>` : ""}</li>`;
    }).join("")}</ul></section>` : ""}
    ${yt ? `<section aria-labelledby="trailerT"><h2 id="trailerT">Tráiler</h2><div class="trailer" id="trailer"><img src="https://i.ytimg.com/vi/${esc(yt)}/hqdefault.jpg" alt="" loading="lazy"><button type="button" data-yt="${esc(yt)}" aria-label="Reproducir el tráiler de ${esc(p.titulo)}"><span>${ICONO_PLAY}</span>Reproducir tráiler</button></div></section>` : ""}
    ${filas.length ? `<section class="tecnica" aria-labelledby="tecnicaT"><h2 id="tecnicaT">Ficha técnica</h2><dl>${filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}` +
      (/^\d+$/.test(tmdbId) ? `<dt>TMDB</dt><dd><a href="https://www.themoviedb.org/${esSerie(p) ? "tv" : "movie"}/${esc(tmdbId)}?language=es-MX" rel="noopener">Ver en TMDB</a></dd>` : "") + `</dl></section>` : ""}
  </article>
  ${PIE}
</main>
<script>
(function(){
  var caja=document.getElementById("trailer");
  function reproducir(){
    var t=caja&&caja.querySelector("button");
    if(!t)return;
    var f=document.createElement("iframe");
    f.src="https://www.youtube-nocookie.com/embed/"+t.dataset.yt+"?autoplay=1&rel=0&hl=es&cc_lang_pref=es";
    f.title="Tráiler";f.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";f.allowFullscreen=true;
    caja.replaceChildren(f);
  }
  if(caja)caja.addEventListener("click",function(e){if(e.target.closest("button"))reproducir();});
  var v=document.querySelector("[data-reproducir]");
  if(v)v.addEventListener("click",function(e){e.preventDefault();caja.scrollIntoView({behavior:"smooth",block:"center"});reproducir();});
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
    og: conPoster ? { url: imagen(conPoster.portada), alt: "Póster de " + conPoster.titulo } : null, tipoOg: "website", colorTema: "#1a2036", estilo: ESTILO_INDICE })}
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

/* ---------- Imágenes para compartir (1200×630) ---------- */
async function descargar(url) {
  if (!url) return null;
  const locales = process.env.IMAGENES_LOCALES;
  if (locales) {
    const ruta = path.join(locales, decodeURIComponent(url.split("/").pop()));
    return existsSync(ruta) ? readFile(ruta) : null;
  }
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch (e) { return null; }
}

function datosOg(p) {
  const min = minutos(p);
  const voto = Number(String(campo(p, "calificacion_tmdb", "tmdb_calificacion", "voto_tmdb", "tmdb_voto")).replace(",", "."));
  const dirs = lista(p.director);
  return {
    titulo: p.titulo,
    tipo: esSerie(p) ? "Serie" : "Película",
    anio: String(p["año"] || "").trim(),
    generos: lista(p.genero),
    duracion: esSerie(p) ? (min ? "episodios de " + duracionTexto(min) : "") : duracionTexto(min),
    director: dirs.length ? (esSerie(p) ? "Creada por " : "De ") + dirs.slice(0, 2).join(" y ") : "",
    voto: voto > 0 ? voto.toFixed(1) : "",
    clasificacion: campo(p, "clasificacion", "certificacion"),
    plataformas: plataformas(p),
    colores: paleta(p),
    poster: imagen(p.portada, "w500"),
    fondo: imagen(campo(p, "fondo", "backdrop", "fondo_url"), "w1280")
  };
}

// Crea solo las imágenes que faltan o cuyos datos cambiaron (huellas.json guarda qué se usó)
async function imagenesOg(peliculas) {
  const sharp = await cargarSharp();
  if (!sharp) {
    console.log("Sin sharp: las fichas usan el póster como vista previa (npm install sharp para crear las imágenes).");
    return;
  }
  await mkdir(CARPETA_OG, { recursive: true });
  const rutaHuellas = path.join(CARPETA_OG, "huellas.json");
  let huellas = {};
  try { huellas = JSON.parse(await readFile(rutaHuellas, "utf8")); } catch (e) {}
  const nuevas = {};
  let creadas = 0, fallidas = 0;
  const pendientes = [...peliculas];
  async function trabajar() {
    for (let p = pendientes.shift(); p; p = pendientes.shift()) {
      const datos = datosOg(p);
      const huella = createHash("sha1").update(DISENO_OG + JSON.stringify(datos)).digest("hex").slice(0, 16);
      const archivo = path.join(CARPETA_OG, p.slug + ".jpg");
      if (huellas[p.slug] === huella && existsSync(archivo)) { nuevas[p.slug] = huella; continue; }
      try {
        const [poster, fondo] = await Promise.all([descargar(datos.poster), descargar(datos.fondo)]);
        const jpg = await crearImagenOg(sharp, datos, { poster, fondo });
        await writeFile(archivo, jpg);
        nuevas[p.slug] = huella;
        creadas++;
      } catch (e) {
        fallidas++;
        console.log(`No pude crear la imagen de «${p.titulo}»: ${e.message}`);
        if (existsSync(archivo) && huellas[p.slug]) nuevas[p.slug] = huellas[p.slug];
      }
    }
  }
  await Promise.all([trabajar(), trabajar(), trabajar(), trabajar()]);
  await writeFile(rutaHuellas, JSON.stringify(nuevas, null, 1) + "\n");
  // Quita imágenes de títulos que ya no están
  for (const f of await readdir(CARPETA_OG)) {
    if (f.endsWith(".jpg") && !nuevas[f.slice(0, -4)]) await unlink(path.join(CARPETA_OG, f));
  }
  console.log(`Imágenes para compartir: ${creadas} nuevas${fallidas ? ` · ${fallidas} con error` : ""}`);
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
  if (process.env.SIN_IMAGENES !== "1") await imagenesOg(peliculas);

  const nuevas = new Set(["index.html"]);
  for (const p of peliculas) {
    const og = path.join(CARPETA_OG, p.slug + ".jpg");
    p.og = existsSync(og)
      ? { url: SITIO + "p/og/" + p.slug + ".jpg", ancho: 1200, alto: 630, alt: p.titulo + (p["año"] ? " (" + p["año"] + ")" : "") }
      : (imagen(p.portada) ? { url: imagen(p.portada), alt: "Póster de " + p.titulo } : null);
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
