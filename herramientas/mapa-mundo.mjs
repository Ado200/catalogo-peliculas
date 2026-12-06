// Genera vendor/mapa-mundo.json: el mapa del mundo de «Mapa de viaje» y del Pasaporte de cine (app-40-mapa-mundo.js).
//
// Formas de los países: Natural Earth 1:50m (dominio público), en el formato de world-atlas (licencia ISC).
// Salen ya proyectadas (Equal Earth, sin la Antártida) y simplificadas, como trazos SVG: la app no proyecta nada.
// Cada país va con su código ISO de dos letras; el nombre lo pone el navegador (Intl.DisplayNames, en app-05a).
//
// Uso (una vez, en una carpeta aparte: el repositorio no guarda dependencias):
//   npm install --no-save --prefix /tmp/mapa world-atlas@2 topojson-client@3 topojson-simplify@3 d3-geo@3 i18n-iso-countries@7
//   MODULOS=/tmp/mapa/node_modules node herramientas/mapa-mundo.mjs
// Escribe vendor/mapa-mundo.json y pone su huella en app-40-mapa-mundo.js (MAPA_URL = "…?v=huella");
// luego ejecuta «node herramientas/empaquetar.mjs» para que el paquete lleve la huella nueva.

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODULOS = process.env.MODULOS ? resolve(process.env.MODULOS) : join(RAIZ, "node_modules");
const pedir = createRequire(join(MODULOS, "_"));
const importar = async nombre => import(pathToFileURL(pedir.resolve(nombre)).href);

const { feature } = await importar("topojson-client");
const { presimplify, simplify, quantile } = await importar("topojson-simplify");
const { geoEqualEarth, geoPath, geoArea } = await importar("d3-geo");
const paises = pedir("i18n-iso-countries");
const topologia = pedir("world-atlas/countries-50m.json");

const ANCHO = 2000;          // ancho del lienzo (unidades del viewBox); las coordenadas van en enteros
const CONSERVA = Number(process.env.CONSERVA || 0.05);   // fracción de puntos que queda tras simplificar (1:50m tiene de sobra)

// Rasgos sin código ISO en Natural Earth: a qué país van
// («Siachen Glacier» queda como tierra sin país: se dibuja, pero no se puede tocar)
const SIN_ID = { "Kosovo": "XK", "N. Cyprus": "CY", "Somaliland": "SO", "Siachen Glacier": "", "Indian Ocean Ter.": "AU" };

/* ---------- Formas: simplificar, proyectar y escribir los trazos ---------- */
const topo = presimplify(topologia);
const umbral = quantile(topo, CONSERVA);   // quantile(p): el peso que deja una fracción p de los puntos
const simple = simplify(topo, umbral);
// Mismo orden en las dos: el país chico que la simplificación deja sin forma vuelve con la suya completa
const completos = feature(topologia, topologia.objects.countries).features;
const rasgos = feature(simple, simple.objects.countries).features
  .map((f, i) => ({ f, completo: completos[i] }))
  .filter(x => x.f.id !== "010");   // sin la Antártida

const codigoDe = f => {
  if (!f.id) return f.properties.name in SIN_ID ? SIN_ID[f.properties.name] : null;
  return paises.numericToAlpha2(f.id) || null;
};

const coleccion = { type: "FeatureCollection", features: rasgos.map(x => x.completo) };
const proyeccion = geoEqualEarth().fitWidth(ANCHO, coleccion);
const trazo = geoPath(proyeccion);
const [[x0, y0], [, y1]] = trazo.bounds(coleccion);
// El lienzo empieza en 0,0: corre lo que sobre arriba o a la izquierda
proyeccion.translate([proyeccion.translate()[0] - Math.floor(x0), proyeccion.translate()[1] - Math.floor(y0)]);
const ALTO = Math.ceil(y1 - y0);

const AREA_MIN = 6;   // islitas de menos de 6 unidades² (a lo ancho del teléfono, menos de un píxel) no se dibujan

// Trazo SVG con coordenadas enteras y relativas («l» con diferencias): mucho más corto que el de d3.
// Quita los anillos diminutos, pero cada país conserva al menos el mayor.
function trazoCompacto(geo) {
  const anillos = [];
  let anillo = [];
  const cerrar = () => {
    const limpio = anillo.filter((p, i) => i === 0 || p[0] !== anillo[i - 1][0] || p[1] !== anillo[i - 1][1]);
    if (limpio.length > 1 && limpio[0][0] === limpio[limpio.length - 1][0] && limpio[0][1] === limpio[limpio.length - 1][1]) limpio.pop();
    if (limpio.length >= 3) {
      let a = 0;
      limpio.forEach((p, i) => { const q = limpio[(i + 1) % limpio.length]; a += p[0] * q[1] - q[0] * p[1]; });
      anillos.push({ puntos: limpio, area: Math.abs(a / 2) });
    }
    anillo = [];
  };
  const contexto = {
    moveTo(x, y) { if (anillo.length) cerrar(); anillo.push([Math.round(x), Math.round(y)]); },
    lineTo(x, y) { anillo.push([Math.round(x), Math.round(y)]); },
    closePath() { cerrar(); },
    arc() {}
  };
  geoPath(proyeccion, contexto)(geo);
  if (anillo.length) cerrar();
  let quedan = anillos.filter(r => r.area >= AREA_MIN);
  if (!quedan.length && anillos.length) quedan = [anillos.reduce((m, r) => r.area > m.area ? r : m)];
  let d = "";
  quedan.forEach(({ puntos }) => {
    let px = 0, py = 0;
    puntos.forEach((p, i) => {
      if (i === 0) d += "M" + p[0] + " " + p[1] + "l";
      else { const dx = p[0] - px, dy = p[1] - py; d += (i > 1 && dx >= 0 ? " " : "") + dx + (dy >= 0 ? " " : "") + dy; }
      px = p[0]; py = p[1];
    });
    d += "z";
  });
  return d;
}

// Punto para marcar el país cuando es tan chico que no se ve: el centro de su parte más grande
function puntoDe(g) {
  let mayor = g;
  if (g.type === "MultiPolygon") {
    let a = -1;
    g.coordinates.forEach(c => { const pol = { type: "Polygon", coordinates: c }; const s = geoArea(pol); if (s > a) { a = s; mayor = pol; } });
  }
  const [cx, cy] = trazo.centroid(mayor);
  return [Math.round(cx), Math.round(cy)];
}

const porCodigo = new Map();
for (const { f, completo } of rasgos) {
  const codigo = codigoDe(f);
  if (codigo === null) { console.warn("Sin código:", f.id, f.properties.name, "(no se dibuja)"); continue; }
  const d = trazoCompacto(f.geometry) || trazoCompacto(completo.geometry);
  // Una isla que ni completa se ve (Mónaco, el Vaticano…) queda sin trazo, solo con su punto
  const [[bx0, by0], [bx1, by1]] = trazo.bounds(completo);
  const tam = Math.round(Math.max(bx1 - bx0, by1 - by0));
  const llave = codigo || "~" + f.properties.name;
  const previo = porCodigo.get(llave);
  if (previo) {   // N. Cyprus con Chipre, Somaliland con Somalia: un solo país con dos formas
    previo.d += d;
    if (tam > previo.tam) { previo.tam = tam; previo.punto = puntoDe(completo.geometry); }
    continue;
  }
  porCodigo.set(llave, { codigo, d, tam, punto: puntoDe(completo.geometry) });
}

const lista = [...porCodigo.values()].map(p => [p.codigo, p.d, ...p.punto, p.tam]);

/* ---------- Regiones: el recuadro (en el lienzo) de cada continente, para acercar el mapa ---------- */
const CAJAS = {
  america: [-170, -57, -30, 75],
  europa: [-25, 34, 42, 71],
  africa: [-19, -36, 53, 38],
  asia: [25, -11, 148, 56],
  oceania: [110, -48, 180, 1]
};
const regiones = {};
for (const [r, [lon0, lat0, lon1, lat1]] of Object.entries(CAJAS)) {
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
    const [x, y] = proyeccion([lon0 + (lon1 - lon0) * i / 40, lat0 + (lat1 - lat0) * j / 40]);
    mx = Math.min(mx, x); my = Math.min(my, y); Mx = Math.max(Mx, x); My = Math.max(My, y);
  }
  regiones[r] = [Math.round(mx), Math.round(my), Math.round(Mx - mx), Math.round(My - my)];
}

const salida = {
  nota: "Formas: Natural Earth 1:50m (dominio público) vía world-atlas (ISC), proyección Equal Earth. Lo genera herramientas/mapa-mundo.mjs.",
  ancho: ANCHO, alto: ALTO,
  // Cada país: [código ISO, trazo SVG, x e y de su punto, tamaño (su lado mayor) en el lienzo]. Van de mayor a menor:
  // los chicos quedan encima y se pueden tocar. Sin código: tierra que no es de ningún país (el glaciar de Siachen).
  paises: lista.sort((a, b) => b[4] - a[4]),
  regiones
};
const texto = JSON.stringify(salida);
writeFileSync(join(RAIZ, "vendor/mapa-mundo.json"), texto);
const huella = createHash("sha256").update(texto).digest("hex").slice(0, 10);

const app = join(RAIZ, "app-40-mapa-mundo.js");
try {
  const js = readFileSync(app, "utf8");
  const nuevo = js.replace(/vendor\/mapa-mundo\.json\?v=[0-9a-z]+/, "vendor/mapa-mundo.json?v=" + huella);
  if (nuevo !== js) writeFileSync(app, nuevo);
} catch (e) { console.warn("No encontré app-40-mapa-mundo.js para poner la huella:", e.message); }

console.log("Mapa del mundo: " + lista.length + " países, " +
  (texto.length / 1024).toFixed(1) + " KB · huella " + huella + " · lienzo " + ANCHO + "×" + ALTO);
