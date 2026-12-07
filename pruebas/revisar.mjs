// Revisiones rápidas, sin navegador: que el código no tenga errores de escritura y que no falte ningún
// archivo de los que piden index.html, sw.js y manifest.json; también revisa el Apps Script. Uso: node pruebas/revisar.mjs
// (La prueba en un navegador de verdad es pruebas/humo.mjs; las dos corren solas en cada PR.)
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = f => readFileSync(join(RAIZ, f), "utf8");
const existe = f => existsSync(join(RAIZ, decodeURIComponent(f.replace(/^\.\//, "").split(/[?#]/)[0])));
let fallos = 0;
function ok(cond, mensaje, detalle) {
  console.log((cond ? "✓ " : "✗ ") + mensaje + (!cond && detalle ? "\n    " + detalle : ""));
  if (!cond) fallos++;
}
const lista = (xs, n = 8) => xs.slice(0, n).join("\n    ") + (xs.length > n ? "\n    …y " + (xs.length - n) + " más" : "");

// 1) Sintaxis de todo el código (app, paquete, service worker, herramientas y estas pruebas)
const enCarpeta = (dir, re) => readdirSync(join(RAIZ, dir)).filter(f => re.test(f)).map(f => (dir === "." ? "" : dir + "/") + f);
const codigo = [...enCarpeta(".", /^app-.*\.js$/), "paquete.js", "sw.js", "juntos.js", "sw-juntos.js", ...enCarpeta("servidor", /\.js$/),
  ...enCarpeta("herramientas", /\.mjs$/), ...enCarpeta("pruebas", /\.mjs$/)];
const conError = [];
for (const f of codigo) {
  try { execFileSync(process.execPath, ["--check", join(RAIZ, f)], { stdio: "pipe" }); }
  catch (e) {
    const salida = String(e.stderr || e.message).trim().split("\n");
    const donde = (salida[0].match(/:(\d+)$/) || [])[1];
    conError.push(f + (donde ? ", línea " + donde : "") + ": " + (salida.find(l => /Error/.test(l)) || salida[0]).trim());
  }
}
ok(!conError.length, "Sintaxis: " + codigo.length + " archivos de código sin errores", lista(conError));

// 2) juntos.html (la página de los enlaces de «Juntos»): existe lo que pide
{
  const pide = [...leer("juntos.html").matchAll(/\s(?:src|href)="([^"#][^"]*)"/g)].map(m => m[1]).filter(u => !/^(?:[a-z]+:|\/\/)/i.test(u));
  const noEsta = pide.filter(u => !existe(u));
  ok(!noEsta.length, "juntos.html: existen los " + pide.length + " archivos que pide", lista(noEsta));
}

// 2b) index.html: cada archivo que pide existe, y no hay dos elementos con el mismo id
const html = leer("index.html");
const pedidos = [...new Set([...html.matchAll(/\s(?:src|href)="([^"#][^"]*)"/g)]
  .map(m => m[1]).filter(u => !/^(?:[a-z]+:|\/\/)/i.test(u)))];
const faltan = pedidos.filter(u => !existe(u));
ok(!faltan.length, "index.html: existen los " + pedidos.length + " archivos que pide", lista(faltan));
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const repetidos = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
ok(!repetidos.length, "index.html: los " + ids.length + " id son únicos", "Repetidos: " + repetidos.join(", "));

// 3) sw.js: lo que guarda para abrir sin conexión existe, con la misma huella que index.html
const sw = leer("sw.js");
const bloque = sw.match(/const SHELL = \[([\s\S]*?)\];/);
ok(!!bloque, "sw.js: se encuentra la lista SHELL");
if (bloque) {
  const shell = JSON.parse("[" + bloque[1].trim().replace(/,\s*$/, "") + "]");
  const faltanShell = shell.filter(u => u !== "./" && !existe(u));
  ok(!faltanShell.length, "sw.js: existen las " + shell.length + " piezas que guarda para abrir sin conexión", lista(faltanShell));
  for (const pieza of ["paquete.css", "paquete.js"]) {
    const re = new RegExp(pieza.replace(".", "\\.") + "\\?v=([0-9a-f]+)");
    const enHtml = (html.match(re) || [])[1], enSw = (shell.find(u => re.test(u)) || "").match(re);
    ok(enHtml && enSw && enHtml === enSw[1], pieza + ": la misma huella en index.html y en sw.js (" + (enHtml || "falta") + ")");
  }
}
const imagenesSw = [...new Set([...sw.matchAll(/"(\.\/[^"]+\.(?:png|svg|jpg))"/g)].map(m => m[1]))];
const faltanImagenes = imagenesSw.filter(u => !existe(u));
ok(!faltanImagenes.length, "sw.js: existen las " + imagenesSw.length + " imágenes que nombra (iconos de la app y de los avisos)", lista(faltanImagenes));

// 4) manifest.json: se puede leer, sus iconos existen y «compartir hacia la app» usa los nombres de app-35
let manifest = null;
try { manifest = JSON.parse(leer("manifest.json")); } catch (e) { /* abajo se reporta */ }
ok(!!manifest, "manifest.json: es JSON válido");
if (manifest) {
  const iconos = (manifest.icons || []).map(i => i.src);
  const faltanIconos = iconos.filter(u => !existe(u));
  ok(iconos.length > 0 && !faltanIconos.length, "manifest.json: existen sus " + iconos.length + " iconos", lista(faltanIconos));
  ok(manifest.start_url === "./" && manifest.scope === "./", "manifest.json: start_url y scope apuntan a la app");
  const st = manifest.share_target || {};
  const params = st.params || {};
  const recibir = leer("app-35-recibir.js");
  const nombres = [params.title, params.text, params.url];
  ok(st.action === "./" && st.method === "GET" && nombres.every(n => n && recibir.includes('"' + n + '"')),
    "manifest.json: «compartir hacia la app» usa los mismos nombres que app-35 (" + nombres.join(", ") + ")");
}

// 5) El paquete incluye todos los archivos de la app (la huella al día la revisa herramientas/empaquetar.mjs --comprobar)
let paquete = null;
try { paquete = JSON.parse(leer("herramientas/paquete.json")); } catch (e) { /* abajo se reporta */ }
ok(!!paquete, "herramientas/paquete.json: es JSON válido");
if (paquete) {
  const listados = new Set([...(paquete.estilos || []), ...(paquete.codigo || [])]);
  const sueltos = [...enCarpeta(".", /^app-.*\.js$/), ...enCarpeta(".", /^estilos.*\.css$/)].filter(f => !listados.has(f));
  ok(!sueltos.length, "herramientas/paquete.json: incluye los " + listados.size + " archivos de estilos y código", lista(sueltos));
}

// 6) Apps Script (apps-script/*.gs): sintaxis, sin nombres repetidos entre archivos (en Apps Script todos
//    comparten el mismo espacio: un «const» repetido rompe el proyecto entero) y la prueba simulada de Datos.gs
const gs = enCarpeta("apps-script", /\.gs$/);
const gsConError = [];
const nombresGs = {};
for (const f of gs) {
  const texto = leer(f);
  try { new vm.Script(texto, { filename: f }); }
  catch (e) { gsConError.push(f + ": " + e.message); }
  for (const m of texto.matchAll(/^(?:async\s+)?(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))/gm)) {
    const n = m[1] || m[2];
    (nombresGs[n] = nombresGs[n] || []).push(f);
  }
}
ok(!gsConError.length, "Apps Script: " + gs.length + " archivos .gs sin errores de escritura", lista(gsConError));
const gsRepetidos = Object.keys(nombresGs).filter(n => nombresGs[n].length > 1).map(n => n + " (" + nombresGs[n].join(", ") + ")");
ok(!gsRepetidos.length, "Apps Script: ningún nombre se repite entre archivos", lista(gsRepetidos));
try {
  const salida = execFileSync(process.execPath, [join(RAIZ, "pruebas/datos-gs.mjs")], { stdio: "pipe" }).toString().trim().split("\n").pop();
  ok(true, salida.replace(/^✓ /, "Prueba simulada de "));
} catch (e) {
  ok(false, "Prueba simulada de Datos.gs (node pruebas/datos-gs.mjs)", String(e.stdout || e.message).trim().split("\n").slice(0, 8).join("\n    "));
}

console.log(fallos ? "\n" + fallos + " revisión(es) con problemas." : "\nTodo en orden.");
process.exit(fallos ? 1 : 0);
