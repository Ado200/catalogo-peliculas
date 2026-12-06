/* ===== Servidor «Juntos» · avisos al teléfono (Web Push) sin bibliotecas =====
   - VAPID (RFC 8292): el servidor firma cada envío con su propia llave, que crea él mismo la primera vez.
   - Cifrado aes128gcm (RFC 8291 y 8188): solo el navegador que se suscribió puede leer el aviso;
     el servicio de avisos (Google, Mozilla, Apple, Microsoft) solo ve bytes cifrados. ===== */
import { b64url, desdeB64url, enc, unir, azar, CERO } from "./util.js";

const ECDSA = { name: "ECDSA", namedCurve: "P-256" };
const ECDH = { name: "ECDH", namedCurve: "P-256" };

export async function crearLlavesVapid() {
  const par = await crypto.subtle.generateKey(ECDSA, true, ["sign", "verify"]);
  const publica = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const privada = await crypto.subtle.exportKey("jwk", par.privateKey);
  return { publica: b64url(publica), privada };
}

// Cabecera Authorization: un JWT ES256 para el origen del servicio de avisos, válido 12 horas
export async function firmaVapid(llaves, endpoint, sujeto, ahora = Date.now()) {
  const json = o => b64url(enc.encode(JSON.stringify(o)));
  const datos = json({ typ: "JWT", alg: "ES256" }) + "." +
    json({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: sujeto });
  const llave = await crypto.subtle.importKey("jwk", llaves.privada, ECDSA, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, llave, enc.encode(datos)));
  return "vapid t=" + datos + "." + b64url(firma) + ", k=" + llaves.publica;
}

async function hkdf(sal, ikm, info, bytes) {
  const llave = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, llave, bytes * 8));
}

// Cifra el texto para una suscripción. «sal» y «par» solo se pasan en las pruebas.
export async function cifrar(sub, contenido, { sal = azar(16), par = null } = {}) {
  const uaPublica = desdeB64url(sub.keys.p256dh);
  const auth = desdeB64url(sub.keys.auth);
  const efimero = par || await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  const asPublica = new Uint8Array(await crypto.subtle.exportKey("raw", efimero.publicKey));
  const uaLlave = await crypto.subtle.importKey("raw", uaPublica, ECDH, false, []);
  const secreto = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaLlave }, efimero.privateKey, 256));

  const ikm = await hkdf(auth, secreto, unir(enc.encode("WebPush: info"), CERO, uaPublica, asPublica), 32);
  const cek = await hkdf(sal, ikm, unir(enc.encode("Content-Encoding: aes128gcm"), CERO), 16);
  const nonce = await hkdf(sal, ikm, unir(enc.encode("Content-Encoding: nonce"), CERO), 12);

  const llave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const claro = unir(typeof contenido === "string" ? enc.encode(contenido) : contenido, new Uint8Array([2]));   // 2 = último registro
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, llave, claro));

  const cabecera = new Uint8Array(16 + 4 + 1 + asPublica.length);
  cabecera.set(sal, 0);
  new DataView(cabecera.buffer).setUint32(16, 4096);       // tamaño de registro
  cabecera[20] = asPublica.length;
  cabecera.set(asPublica, 21);
  return unir(cabecera, cifrado);
}

// Manda un aviso. Devuelve el código HTTP del servicio (201 = entregado; 404 o 410 = la suscripción ya no existe).
export async function enviarAviso(subTexto, carga, llaves, sujeto, { ttl = 86400, urgencia = "normal" } = {}) {
  const sub = typeof subTexto === "string" ? JSON.parse(subTexto) : subTexto;
  const cuerpo = await cifrar(sub, JSON.stringify(carga));
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      "Authorization": await firmaVapid(llaves, sub.endpoint, sujeto),
      "TTL": String(ttl),
      "Urgency": urgencia,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream"
    },
    body: cuerpo
  });
  try { await r.arrayBuffer(); } catch (e) { /* el cuerpo de la respuesta no importa */ }
  return r.status;
}
