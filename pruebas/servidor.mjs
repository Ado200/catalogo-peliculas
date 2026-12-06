// Prueba del servidor «Juntos» sin Cloudflare: corre servidor/*.js en Node (pruebas/servidor-local.mjs),
// con un reloj falso para probar vencimientos, recordatorios y reintentos, y descifra los avisos
// con node:crypto (otra implementación, distinta de la del servidor) para comprobar que se pueden leer.
// Uso: node pruebas/servidor.mjs   (Node 22.13 o más nuevo; no necesita instalar nada)
import crypto from "node:crypto";
import { crearServidor } from "./servidor-local.mjs";

const MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
let reloj = Date.UTC(2026, 11, 6, 18, 0, 0);
const srv = crearServidor({ ahora: () => reloj });

let fallos = 0;
const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) fallos++; };
const b64u = b => Buffer.from(b).toString("base64url");

// Servicio de avisos falso: el servidor manda los avisos con fetch
const enviados = [];
let respuestaPush = 201;
globalThis.fetch = async (url, op) => {
  enviados.push({ url: String(url), headers: op.headers, body: Buffer.from(op.body) });
  return new Response(null, { status: respuestaPush });
};

function nuevaSub(nombre) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint: "https://fcm.googleapis.com/fcm/send/" + nombre, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } } };
}

// RFC 8291 del lado del navegador, con node:crypto
function descifrar(body, s) {
  const sal = body.subarray(0, 16), largo = body[20], suPublica = body.subarray(21, 21 + largo), datos = body.subarray(21 + largo);
  const cero = Buffer.from([0]);
  const info = Buffer.concat([Buffer.from("WebPush: info"), cero, s.ecdh.getPublicKey(), suPublica]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", s.ecdh.computeSecret(suPublica), s.auth, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, sal, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm"), cero]), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, sal, Buffer.concat([Buffer.from("Content-Encoding: nonce"), cero]), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(datos.subarray(datos.length - 16));
  const claro = Buffer.concat([d.update(datos.subarray(0, datos.length - 16)), d.final()]);
  let fin = claro.length - 1;
  while (fin >= 0 && claro[fin] === 0) fin--;
  if (claro[fin] !== 2) throw new Error("Falta el delimitador del último registro");
  return JSON.parse(claro.subarray(0, fin).toString("utf8"));
}

async function pedir(metodo, ruta, cuerpo, persona, { ip = "1.1.1.1", origen = "https://ado200.github.io" } = {}) {
  const h = new Headers({ "Content-Type": "application/json", "CF-Connecting-IP": ip, "Origin": origen });
  if (persona) h.set("X-Persona", persona);
  const r = await srv.fetch(new Request("https://catalogo-peliculas.240300696.workers.dev/api" + ruta, {
    method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined
  }));
  let j = null;
  try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
  return { estado: r.status, j, h: r.headers };
}
const envios = () => srv.db.prepare("SELECT sala, clave, cuando, intentos FROM envios ORDER BY cuando").all();
const P = (t, extra) => Object.assign({ titulo: t, anio: "2001", poster: "https://image.tmdb.org/t/p/w342/abc.jpg", ficha: "p/" + t.toLowerCase() + ".html" }, extra);

// ===== 1. Lo básico y CORS =====
ok((await pedir("GET", "/salud")).j.ok === true, "El servidor responde");
const clave = (await pedir("GET", "/push/clave")).j.clave;
ok(Buffer.from(clave, "base64url").length === 65 && Buffer.from(clave, "base64url")[0] === 4, "Crea su propia llave pública de avisos (VAPID)");
ok((await pedir("GET", "/push/clave")).j.clave === clave, "La llave se guarda: siempre es la misma");
{
  const pre = await srv.fetch(new Request("https://x.workers.dev/api/salas", { method: "OPTIONS", headers: { Origin: "https://ado200.github.io" } }));
  ok(pre.status === 204 && pre.headers.get("access-control-allow-origin") === "https://ado200.github.io", "CORS: la app de GitHub Pages puede llamar");
  const otro = await pedir("GET", "/salud", null, null, { origen: "https://otro.ejemplo" });
  ok(!otro.h.get("access-control-allow-origin"), "CORS: otros sitios no");
  const archivo = await srv.fetch(new Request("https://x.workers.dev/index.html"));
  ok(await archivo.text() === "Archivo de la app", "Lo que no es /api/ son los archivos de la app");
}

// ===== 2. Match: votos, coincidencia y aviso cifrado =====
const sDueno = nuevaSub("dueno"), sAna = nuevaSub("ana");
const m = await pedir("POST", "/salas", { tipo: "match", nombre: "Sam", sub: sDueno.sub, datos: { peliculas: [P("Amelie"), P("Roma"), P("Coco")] } });
ok(m.estado === 200 && /^[A-Za-z0-9_-]{16}$/.test(m.j.id) && m.j.sala.soy === "dueno", "Match creado");
const ana = await pedir("POST", "/salas/" + m.j.id + "/personas", { nombre: "Ana", sub: sAna.sub });
ok(ana.estado === 200 && ana.j.persona && ana.j.sala.personas.length === 2, "Ana entra desde el enlace, sin cuenta");
await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 1, v: 1 } }, m.j.persona);
let v = await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 1, v: 1 } }, ana.j.persona);
ok(JSON.stringify(v.j.sala.matches) === "[1]", "Las dos dicen que sí: ¡Match!");
ok(srv.alarma() !== null && srv.alarma() <= reloj + 1000, "El aviso queda listo para salir de inmediato");
await srv.correrAlarma();
ok(enviados.length === 1 && enviados[0].url.endsWith("/dueno"), "El aviso va solo al dueño (Ana votó al último)");
const aviso = descifrar(enviados[0].body, sDueno);
ok(aviso.titulo === "¡Match!" && aviso.cuerpo === "Ana también quiere ver «Roma»." && aviso.url === "juntos.html#m=" + m.j.id, "Se descifra con la llave del navegador: " + aviso.cuerpo);
ok(enviados[0].headers["Content-Encoding"] === "aes128gcm" && enviados[0].headers.TTL, "Cabeceras de Web Push");
{
  const [t, k] = enviados[0].headers.Authorization.slice(8).split(", k=");
  const [c1, c2, firma] = t.split(".");
  const crudo = Buffer.from(k, "base64url");
  const pub = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(crudo.subarray(1, 33)), y: b64u(crudo.subarray(33)) }, format: "jwk" });
  const valida = crypto.verify("sha256", Buffer.from(c1 + "." + c2), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(firma, "base64url"));
  const datos = JSON.parse(Buffer.from(c2, "base64url"));
  const ahoraReal = Date.now() / 1000;      // la firma usa la hora real: los servicios de avisos la revisan
  ok(valida && k === clave && datos.aud === "https://fcm.googleapis.com" && datos.sub === "https://ado200.github.io/catalogo-peliculas/" &&
    datos.exp > ahoraReal + 11 * 3600 && datos.exp <= ahoraReal + 12 * 3600 + 5, "Firma VAPID válida para el servicio de avisos (vence en 12 horas)");
}
v = await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 1, v: -1 } }, ana.j.persona);
ok(v.j.sala.matches.length === 0 && v.j.sala.yo.votos[1] === -1, "Ana cambia de opinión: ya no hay match");
ok(v.j.sala.personas.every(p => p.votos === undefined) && v.j.sala.personas[0].votadas === 1, "De los demás solo se ve cuántas votó");
ok((await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 9, v: 1 } }, ana.j.persona)).estado === 400, "Voto fuera de la lista: 400");

// ===== 3. Reintentos y suscripciones que ya no existen =====
enviados.length = 0;
respuestaPush = 503;
await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 2, v: 1 } }, m.j.persona);
await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 2, v: 1 } }, ana.j.persona);
await srv.correrAlarma();
ok(envios().length === 1 && envios()[0].intentos === 1 && envios()[0].cuando === reloj + 5 * MIN, "Si el servicio falla, reintenta en 5 minutos");
for (let i = 0; i < 4; i++) { reloj += 3 * HORA; await srv.correrAlarma(); }
ok(envios().length === 0 && enviados.length === 5, "Espera cada vez más (5, 15, 45 y 135 minutos) y se rinde tras 5 intentos");
respuestaPush = 410;
await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 0, v: 1 } }, ana.j.persona);
await pedir("PATCH", "/salas/" + m.j.id + "/yo", { voto: { i: 0, v: 1 } }, m.j.persona);
await srv.correrAlarma();
ok((await pedir("GET", "/salas/" + m.j.id, null, ana.j.persona)).j.sala.yo.avisos === false, "Respuesta 410: se olvida esa suscripción");
respuestaPush = 201;
const sRenovada = nuevaSub("dueno-renovada");
const cambio = await pedir("POST", "/subs/cambiar", { antes: sDueno.sub.endpoint, sub: sRenovada.sub });
const subDueno = srv.db.prepare("SELECT sub FROM personas WHERE sala = ? AND rol = 'dueno'").get(m.j.id).sub;
ok(cambio.j.cambiadas === 1 && JSON.parse(subDueno).endpoint.endsWith("/dueno-renovada"), "Si el navegador renueva su suscripción, se actualiza");

// ===== 4. Invitación «¿Vienes?» con recordatorio =====
enviados.length = 0;
const cuando = reloj + 2 * DIA;
const inv = await pedir("POST", "/salas", { tipo: "invitacion", nombre: "Sam", sub: sDueno.sub, datos: { pelicula: P("Coco"), cuando, cuandoTexto: "Martes, 8:00 p. m.", lugar: "En casa" } });
const sLuis = nuevaSub("luis");
const luis = await pedir("POST", "/salas/" + inv.j.id + "/personas", { nombre: "Luis", respuesta: "si", sub: sLuis.sub });
ok(luis.j.sala.personas[1].respuesta === "si", "Luis dice que sí va");
ok(envios().some(e => e.clave === "recordatorio" && e.cuando === cuando - 3 * HORA), "A Luis se le programa un aviso 3 horas antes");
await srv.correrAlarma();
const alDueno = enviados.find(e => e.url.endsWith("/dueno"));
ok(enviados.length === 1 && alDueno && descifrar(alDueno.body, sDueno).titulo === "Luis va a ir", "Al dueño le llega «Luis va a ir»");
await pedir("PATCH", "/salas/" + inv.j.id + "/yo", { respuesta: "no" }, luis.j.persona);
ok(!envios().some(e => e.clave === "recordatorio"), "Si cambia a «no», se quita su recordatorio");
await pedir("PATCH", "/salas/" + inv.j.id + "/yo", { respuesta: "talvez" }, luis.j.persona);
enviados.length = 0;
reloj = cuando - 3 * HORA;
await srv.correrAlarma();
const rec = enviados.map(e => { try { return descifrar(e.body, sLuis); } catch (err) { return null; } }).find(Boolean);
ok(rec && rec.titulo === "Hoy: «Coco»" && rec.cuerpo === "Martes, 8:00 p. m. · En casa", "El recordatorio llega a su hora: " + (rec && rec.cuerpo));
ok((await pedir("POST", "/salas", { tipo: "invitacion", datos: { pelicula: P("Coco"), cuando: reloj + 400 * DIA } })).estado === 400, "Invitación a más de un año: 400");

// ===== 5. Carta que se abre en una fecha =====
enviados.length = 0;
const abre = reloj + 10 * DIA;
const carta = await pedir("POST", "/salas", { tipo: "carta", nombre: "Sam", datos: { pelicula: P("Roma"), texto: "Para Ana:\nvela despacio.", de: "Sam", abre, avisarEn: abre + 10 * HORA } });
const sAna2 = nuevaSub("ana-carta");
const anaCarta = await pedir("POST", "/salas/" + carta.j.id + "/personas", { nombre: "Ana", sub: sAna2.sub });
ok(anaCarta.j.sala.abierta === false && anaCarta.j.sala.datos.texto === undefined, "Antes del día, el texto no sale del servidor");
ok((await pedir("GET", "/salas/" + carta.j.id, null, carta.j.persona)).j.sala.datos.texto.startsWith("Para Ana"), "Quien la escribió puede releerla");
reloj = abre + 10 * HORA;
await srv.correrAlarma();
ok(enviados.length === 1 && descifrar(enviados[0].body, sAna2).titulo === "Ya puedes abrir tu carta", "El día elegido le llega el aviso a Ana");
ok((await pedir("GET", "/salas/" + carta.j.id)).j.sala.datos.texto === "Para Ana:\nvela despacio.", "Y ya la puede leer");
ok((await pedir("POST", "/salas", { tipo: "carta", datos: { pelicula: P("Roma"), texto: "  ", abre } })).estado === 400, "Carta vacía: 400");

// ===== 6. Aviso del Buzón para el propio teléfono =====
enviados.length = 0;
const sTel = nuevaSub("telefono");
const buzon = await pedir("POST", "/salas", { tipo: "aviso", sub: sTel.sub, datos: { cuando: reloj + 6 * 30 * DIA, titulo: "Tienes una carta", cuerpo: "Hace 6 meses te escribiste sobre «Coco».", accion: "buzon", ver: "Coco" } });
ok(buzon.estado === 200 && buzon.j.sala.datos.cuerpo.includes("6 meses"), "Aviso del Buzón programado (sin el texto de la carta)");
ok((await pedir("POST", "/salas/" + buzon.j.id + "/personas", {})).estado === 403, "Nadie más puede unirse a un aviso propio");
reloj += 6 * 30 * DIA;
await srv.correrAlarma();
const delBuzon = enviados.map(e => { try { return descifrar(e.body, sTel); } catch (err) { return null; } }).find(Boolean);
ok(delBuzon && delBuzon.accion === "buzon" && delBuzon.ver === "Coco", "Llega el día elegido y abre el Buzón");

// ===== 7. Lista compartida =====
const lista = await pedir("POST", "/salas", { tipo: "lista", nombre: "Sam", datos: { titulo: "Diciembre", peliculas: [P("Amelie")] } });
const luisL = await pedir("POST", "/salas/" + lista.j.id + "/personas", { nombre: "Luis" });
let l = await pedir("POST", "/salas/" + lista.j.id + "/elementos", { titulo: "Coco" }, luisL.j.persona);
ok(l.j.sala.elementos.length === 2 && l.j.sala.elementos[1].autor === "Luis" && l.j.sala.elementos[1].mio, "Luis agrega a la lista");
ok((await pedir("POST", "/salas/" + lista.j.id + "/elementos", { titulo: "AMÉLIE" }, luisL.j.persona)).estado === 409, "Sin repetidas");
l = await pedir("PATCH", "/salas/" + lista.j.id + "/elementos/" + l.j.sala.elementos[0].id, { vista: true }, luisL.j.persona);
ok(l.j.sala.elementos[0].vista, "Marcar como vista");
ok((await pedir("GET", "/salas/" + lista.j.id, null, lista.j.persona)).j.sala.elementos[0].vista, "El dueño ve lo que hizo Luis");
for (let i = 0; i < 10; i++) await pedir("POST", "/salas/" + lista.j.id + "/personas", { nombre: "P" + i });
ok((await pedir("POST", "/salas/" + lista.j.id + "/personas", { nombre: "Trece" })).estado === 403, "Cupo: 12 personas por lista");

// ===== 8. Vencimientos: lo que nadie usa se borra solo =====
reloj += 31 * DIA;
await srv.correrAlarma();
ok((await pedir("GET", "/salas/" + m.j.id)).estado === 404, "Un match sin votos en 30 días se borra");
ok(srv.db.prepare("SELECT COUNT(*) AS n FROM personas WHERE sala = ?").get(m.j.id).n === 0, "…con sus personas y votos");
ok((await pedir("GET", "/salas/" + lista.j.id)).estado === 200, "Una lista dura un año desde su último cambio");

// ===== 9. Límites =====
let limitado = 0;
for (let i = 0; i < 45; i++) {
  const r = await pedir("POST", "/salas", { tipo: "lista", datos: {} }, null, { ip: "9.9.9.9" });
  if (r.estado === 429) limitado++;
}
ok(limitado === 5 && (await pedir("POST", "/salas", { tipo: "lista", datos: {} }, null, { ip: "8.8.8.8" })).estado === 200, "Máximo 40 enlaces nuevos por hora desde una misma conexión");
ok((await pedir("POST", "/salas", { tipo: "lista", datos: { titulo: "x".repeat(60000) } })).estado === 413, "Cuerpo demasiado grande: 413");
ok((await pedir("POST", "/salas", { tipo: "lista", sub: { endpoint: "https://otro.ejemplo/push", keys: {} } })).estado === 400, "Solo servicios de avisos conocidos");
ok((await pedir("GET", "/salas/ABC")).estado === 404 && (await pedir("GET", "/nada")).estado === 404, "Rutas que no existen: 404");
ok((await pedir("DELETE", "/salas/" + lista.j.id, null, luisL.j.persona)).estado === 403, "Solo el dueño borra");
ok((await pedir("DELETE", "/salas/" + lista.j.id, null, lista.j.persona)).j.ok && (await pedir("GET", "/salas/" + lista.j.id)).estado === 404, "El dueño borra la lista");

console.log(fallos ? "\n" + fallos + " FALLOS" : "\nServidor: todo bien");
process.exit(fallos ? 1 : 0);
