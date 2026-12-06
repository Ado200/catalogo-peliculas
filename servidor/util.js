/* ===== Servidor «Juntos» · utilidades: base64url, azar, huellas y limpieza de datos =====
   Todo usa WebCrypto, que existe igual en Cloudflare Workers y en Node (las pruebas). ===== */

export const enc = new TextEncoder();
export const dec = new TextDecoder();
export const CERO = new Uint8Array([0]);

export function b64url(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function desdeB64url(texto) {
  let s = String(texto).replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function unir(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
}

export const azar = n => crypto.getRandomValues(new Uint8Array(n));
export const nuevoId = () => b64url(azar(12));       // 16 caracteres: el enlace de la sala
export const nuevoToken = () => b64url(azar(24));    // 32 caracteres: la llave de cada persona

// La llave nunca se guarda tal cual: solo su huella
export async function huella(texto) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(texto))));
  let s = "";
  for (const x of h) s += x.toString(16).padStart(2, "0");
  return s;
}

// Un error que se le puede mostrar a la persona tal cual
export class Problema extends Error {
  constructor(mensaje, estado = 400) { super(mensaje); this.estado = estado; }
}

// Texto limpio: sin caracteres de control (salvo salto de línea y tabulador), recortado y con tope
export function texto(valor, max, { lineas = false } = {}) {
  if (typeof valor !== "string" && typeof valor !== "number") return "";
  let s = "";
  for (const c of String(valor)) {
    const n = c.codePointAt(0);
    if (n >= 32 && n !== 127) s += c;
    else if (lineas && (n === 10 || n === 9)) s += c;
    else if (!lineas && (n === 10 || n === 9)) s += " ";
  }
  s = s.trim();
  return [...s].slice(0, max).join("");
}

const RE_TMDB = /^https:\/\/image\.tmdb\.org\/t\/p\/(w\d+|original)\/[A-Za-z0-9_.-]+$/;
const RE_FICHA = /^p\/[a-z0-9-]{1,140}\.html$/;

// Una película como viaja entre teléfonos: solo lo necesario para mostrarla
export function pelicula(p) {
  if (!p || typeof p !== "object") return null;
  const titulo = texto(p.titulo, 150);
  if (!titulo) return null;
  const out = { titulo };
  const anio = texto(p.anio, 10);
  if (anio) out.anio = anio;
  const poster = typeof p.poster === "string" && RE_TMDB.test(p.poster) ? p.poster : "";
  if (poster) out.poster = poster;
  const ficha = typeof p.ficha === "string" && RE_FICHA.test(p.ficha) ? p.ficha : "";
  if (ficha) out.ficha = ficha;
  const genero = texto(p.genero, 80);
  if (genero) out.genero = genero;
  const duracion = texto(p.duracion, 20);
  if (duracion) out.duracion = duracion;
  const sinopsis = texto(p.sinopsis, 280);
  if (sinopsis) out.sinopsis = sinopsis;
  return out;
}

// Fecha y hora en milisegundos, dentro de un margen razonable
export function momento(valor, desde, hasta, mensaje) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < desde || n > hasta) throw new Problema(mensaje);
  return Math.round(n);
}

// Hosts de los servicios de avisos de los navegadores (Chrome, Edge, Firefox, Safari)
const HOSTS_PUSH = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;

// La suscripción de avisos de un navegador, revisada; devuelve el texto que se guarda
export function suscripcion(s, { libre = false } = {}) {
  if (s === null || s === undefined || s === "") return null;
  const mal = () => new Problema("Este navegador mandó una suscripción de avisos que no reconozco.");
  if (typeof s !== "object") throw mal();
  const endpoint = typeof s.endpoint === "string" ? s.endpoint : "";
  if (!endpoint || endpoint.length > 1000) throw mal();
  let u;
  try { u = new URL(endpoint); } catch (e) { throw mal(); }
  if (!libre && (u.protocol !== "https:" || !HOSTS_PUSH.test(u.hostname))) throw mal();
  const keys = s.keys || {};
  try {
    const p = desdeB64url(keys.p256dh || "");
    const a = desdeB64url(keys.auth || "");
    if (p.length !== 65 || p[0] !== 4 || a.length < 16 || a.length > 32) throw mal();
  } catch (e) { throw mal(); }
  return JSON.stringify({ endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) } });
}
