// Une y minimiza los estilos y el código de la app en dos archivos: paquete.css y paquete.js
//
//   node herramientas/empaquetar.mjs              escribe el paquete y pone su versión en index.html y sw.js
//   node herramientas/empaquetar.mjs --comprobar  no escribe nada: falla si el paquete no está al día
//
// La lista y el orden de los archivos están en herramientas/paquete.json.
// Necesita esbuild:  npm install --no-save esbuild@0.24.2
//
// Cada archivo se minimiza por separado y se une en el mismo orden en que antes se cargaban
// los <script defer>: las funciones y variables globales quedan igual, pero el navegador
// descarga y compila un solo archivo en vez de 76 (y uno de estilos en vez de 9).
// La versión (?v=…) es una huella del contenido: cambia solo si cambia el paquete.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

let esbuild;
try { esbuild = await import("esbuild"); }
catch (e) {
  console.error("Falta esbuild. Instálalo con: npm install --no-save esbuild@0.24.2");
  process.exit(2);
}

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPROBAR = process.argv.includes("--comprobar");
// Navegadores de 2021 en adelante: lo más nuevo se traduce a algo equivalente (por ejemplo, «inset» en iPhone con iOS 14)
const OBJETIVO = ["chrome90", "edge90", "firefox90", "safari14"];

const leer = f => fs.readFileSync(path.join(RAIZ, f), "utf8");
const huella = texto => crypto.createHash("sha256").update(texto).digest("hex").slice(0, 10);
const errores = [];

const lista = JSON.parse(leer("herramientas/paquete.json"));

// 1. La lista coincide con los archivos que hay en el repositorio
const enDisco = fs.readdirSync(RAIZ);
for (const [clave, patron] of [["estilos", /^estilos.*\.css$/], ["codigo", /^app-.*\.js$/]]) {
  const listados = new Set(lista[clave]);
  if (listados.size !== lista[clave].length) errores.push(`Hay archivos repetidos en «${clave}» de herramientas/paquete.json.`);
  for (const f of lista[clave]) if (!enDisco.includes(f)) errores.push(`herramientas/paquete.json menciona ${f}, pero el archivo no existe.`);
  for (const f of enDisco) if (patron.test(f) && !listados.has(f)) errores.push(`${f} no está en herramientas/paquete.json: agrégalo en «${clave}» para que llegue a la app.`);
}
if (errores.length) terminar();

// 2. Minimiza y une, en orden
function minimizar(archivo, cargador) {
  const r = esbuild.transformSync(leer(archivo), {
    loader: cargador, minify: true, charset: "utf8", legalComments: "none", target: OBJETIVO, sourcefile: archivo
  });
  for (const w of r.warnings) console.warn(`Aviso en ${archivo}: ${w.text}`);
  return r.code.trim();
}

const CABECERA = "/* Mi catálogo de películas · paquete generado por herramientas/empaquetar.mjs: no lo edites a mano.\n" +
  "   Las fuentes son los archivos %FUENTES%; el orden está en herramientas/paquete.json. */\n";

const css = CABECERA.replace("%FUENTES%", "estilos*.css") +
  lista.estilos.map(f => `/* ${f} */\n` + minimizar(f, "css")).join("\n") + "\n";
const versionCss = huella(css);

let js = CABECERA.replace("%FUENTES%", "app-*.js") +
  lista.codigo.map(f => {
    const codigo = minimizar(f, "js");
    return `/* ${f} */\n` + codigo + (/[;}]$/.test(codigo) || !codigo ? "" : ";");
  }).join("\n") + "\n";
const versionJs = huella(js);
// Marca final: si existe, el paquete se ejecutó completo (lo revisan las pruebas y el diagnóstico)
js += `window.__paquete="${versionJs}";\n`;

// 3. index.html: un solo <link> y un solo <script>, con su versión
let indice = leer("index.html");
const LINK = `<link rel="stylesheet" href="paquete.css?v=${versionCss}">`;
const SCRIPT = `<script src="paquete.js?v=${versionJs}" defer></script>`;
function unaEtiqueta(html, patron, etiqueta, clave) {
  let puesta = false;
  return html.replace(patron, (todo, archivo) => {
    if (archivo && !lista[clave].includes(archivo)) errores.push(`index.html carga ${archivo}, que no está en herramientas/paquete.json.`);
    if (puesta) return "";
    puesta = true;
    return etiqueta + "\n";
  });
}
indice = unaEtiqueta(indice, /<link rel="stylesheet" href="(?:paquete\.css\?v=[0-9a-f]*|(estilos[^"]*\.css))">\n?/g, LINK, "estilos");
indice = unaEtiqueta(indice, /<script src="(?:paquete\.js\?v=[0-9a-f]*|(app-[^"]+\.js))" defer><\/script>\n?/g, SCRIPT, "codigo");
if (!indice.includes(LINK)) errores.push("No encontré dónde poner paquete.css en index.html.");
if (!indice.includes(SCRIPT)) errores.push("No encontré dónde poner paquete.js en index.html.");

// 4. sw.js: la lista de archivos que se guardan para usar sin conexión
let sw = leer("sw.js");
sw = sw.replace(/"\.\/paquete\.css\?v=[0-9a-f]*"/, `"./paquete.css?v=${versionCss}"`)
       .replace(/"\.\/paquete\.js\?v=[0-9a-f]*"/, `"./paquete.js?v=${versionJs}"`);
if (!sw.includes(`"./paquete.css?v=${versionCss}"`) || !sw.includes(`"./paquete.js?v=${versionJs}"`)) {
  errores.push("sw.js debe tener \"./paquete.css?v=…\" y \"./paquete.js?v=…\" en SHELL.");
}
if (/"\.\/(app-[^"]+\.js|estilos[^"]*\.css)"/.test(sw)) errores.push("sw.js todavía guarda archivos sueltos (app-*.js o estilos*.css): ahora basta con el paquete.");
if (errores.length) terminar();

// 5. Escribe o compara
const salida = { "paquete.css": css, "paquete.js": js, "index.html": indice, "sw.js": sw };
const distintos = Object.keys(salida).filter(f => !fs.existsSync(path.join(RAIZ, f)) || leer(f) !== salida[f]);
if (COMPROBAR) {
  if (distintos.length) {
    console.error("El paquete no está al día (" + distintos.join(", ") + "). Ejecuta: node herramientas/empaquetar.mjs");
    process.exit(1);
  }
  console.log(`Paquete al día · paquete.css?v=${versionCss} · paquete.js?v=${versionJs}`);
} else {
  for (const f of distintos) fs.writeFileSync(path.join(RAIZ, f), salida[f]);
  const kb = t => (Buffer.byteLength(t) / 1024).toFixed(0) + " KiB";
  console.log(`paquete.css?v=${versionCss} (${lista.estilos.length} archivos, ${kb(css)}) · paquete.js?v=${versionJs} (${lista.codigo.length} archivos, ${kb(js)})`);
  console.log(distintos.length ? "Actualizados: " + distintos.join(", ") : "Sin cambios.");
}

function terminar() {
  for (const e of errores) console.error("✗ " + e);
  process.exit(1);
}
