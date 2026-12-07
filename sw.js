// Versión de la caché: la cambia sola el flujo «Versionar la app automáticamente» en cada cambio a main.
// El código y los estilos viajan en paquete.js y paquete.css con una huella (?v=…) que cambia con su contenido
// (la escribe herramientas/empaquetar.mjs): se abren al instante desde la copia guardada, y lo nuevo llega con otra huella.
const VERSION = "catalogo-20261207002702";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./paquete.css?v=7e0fd68bed",
  "./paquete.js?v=74e1a1e8c1"
];

// Archivos con huella (?v=…): su contenido nunca cambia, así que la copia guardada siempre sirve
const VERSIONADO = /[?&]v=/;

// Estas direcciones SIEMPRE van a la red y nunca se guardan: datos, APIs (también /api/ de «Juntos»), IA e imágenes externas.
const SOLO_RED = /googleapis\.com|gstatic\.com|themoviedb\.org|youtube\.com|ytimg\.com|generativelanguage|script\.google|accounts\.google|esm\.sh|cdnjs\.cloudflare\.com|google\.com|\/api\//;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    // Primero se descarga todo y luego se guarda: si algo falla, la copia anterior queda intacta
    const piezas = await Promise.all(SHELL.map(async u => {
      if (VERSIONADO.test(u)) {
        const guardada = await caches.match(u);       // misma huella = mismo contenido: no se vuelve a bajar
        if (guardada) return [u, guardada];
      }
      const r = await fetch(new Request(u, { cache: "reload" }));   // sin copias viejas del navegador
      if (!r.ok) throw new Error("No se pudo guardar " + u);
      return [u, r];
    }));
    const cache = await caches.open(VERSION);
    await Promise.all(piezas.map(([u, r]) => cache.put(u, r)));
  })());
  // No se activa sola: la persona decide cuándo actualizar desde el aviso de la app
});

self.addEventListener("message", e => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.filter(k => k !== VERSION && k !== IMAGENES && k !== AVISOS).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Portadas y fotos de TMDB: se guardan para verse sin conexión, con un máximo de entradas
const IMAGENES = "imagenes-v1";
const MAX_IMAGENES = 400;   // la ficha pide varios tamaños (srcset)

async function recortarImagenes(cache) {
  const llaves = await cache.keys();
  if (llaves.length > MAX_IMAGENES) {
    await Promise.all(llaves.slice(0, llaves.length - MAX_IMAGENES).map(k => cache.delete(k)));
  }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "image.tmdb.org") {
    // Lo primero que se muestra es la copia guardada; la red la actualiza en segundo plano
    e.respondWith((async () => {
      const cache = await caches.open(IMAGENES);
      const hit = await cache.match(req);
      const red = fetch(req).then(r => {
        if (r.ok) { cache.put(req, r.clone()); recortarImagenes(cache); }
        return r;
      }).catch(() => null);
      if (hit) { e.waitUntil(red); return hit; }
      return (await red) || Response.error();
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;        // otros sitios: red normal
  if (SOLO_RED.test(req.url)) return;                      // datos y APIs: siempre red

  // Fichas públicas (p/…) y otras páginas sueltas: siempre la red, nunca la app guardada
  const raiz = new URL(self.registration.scope).pathname;
  if (req.mode === "navigate" && url.pathname !== raiz && url.pathname !== raiz + "index.html") return;

  // La app: responde de inmediato con la copia guardada y la actualiza en segundo plano.
  // Así abrir o recargar (por ejemplo, al tocar Actualizar) no espera a la red.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match("./index.html");
      const red = paginaNueva(req, cache);
      if (cached) { e.waitUntil(red); return cached; }
      return (await red) || (await caches.match("./index.html")) || Response.error();
    })());
    return;
  }

  // Paquete y bibliotecas con huella (?v=…): primero la copia guardada, al instante y sin conexión
  if (VERSIONADO.test(url.search)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(req, copia)); }
      return r;
    })());
    return;
  }

  // Otro código y estilos sin huella: primero la red; sin conexión, la copia guardada
  if (/\.(js|css)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(req, copia)); }
        return r;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Archivos del propio sitio (iconos, manifest): copia primero, red si no está
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(VERSION).then(c => c.put(req, copia));
      }
      return r;
    }))
  );
});

// Trae la app de la red y la guarda solo cuando sus archivos con huella ya están guardados:
// así la copia nunca queda a medias (página nueva con un paquete que falta sin conexión).
async function paginaNueva(req, cache) {
  let r;
  try { r = await fetch(req); } catch (err) { return null; }
  if (!r.ok) return r;
  try {
    const html = await r.clone().text();
    const piezas = [...html.matchAll(/(?:src|href)="([^"]*[?&]v=[^"]*)"/g)]
      .map(m => new URL(m[1], r.url || req.url))
      .filter(u => u.origin === self.location.origin)
      .map(u => u.href);
    for (const u of piezas) {
      if (await caches.match(u)) continue;
      const p = await fetch(u);
      if (!p.ok) return r;
      await cache.put(u, p);
    }
    await cache.put("./index.html", r.clone());
  } catch (err) { /* conexión cortada a medias: la copia guardada sigue como estaba */ }
  return r;
}

/* ---------- Avisos en el teléfono (app-36), sin servidor ----------
   Con el ajuste encendido, la app guarda en la caché «catalogo-avisos» una agenda con los avisos de los
   próximos días. Cuando el navegador despierta al service worker (periodicsync: Chrome o Edge con la app
   instalada, más o menos una vez al día), se muestra un solo aviso con lo de hoy, y nunca dos veces. */
const AVISOS = "catalogo-avisos";
const AGENDA = "./avisos/agenda.json";
const MOSTRADOS = "./avisos/mostrados.json";

self.addEventListener("periodicsync", e => {
  if (e.tag === "avisos-del-dia") e.waitUntil(avisarHoy());
});

const diaLocal = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

async function leerGuardado(cache, url, defecto) {
  const r = await cache.match(url);
  if (!r) return defecto;
  try { return await r.json(); } catch (err) { return defecto; }
}

async function avisarHoy(ahora = new Date()) {
  if (self.Notification && Notification.permission !== "granted") return [];
  if (!(await caches.has(AVISOS))) return [];               // ajuste apagado
  const cache = await caches.open(AVISOS);
  const agenda = await leerGuardado(cache, AGENDA, null);
  if (!agenda || !Array.isArray(agenda.items)) return [];
  const hoy = diaLocal(ahora);
  const semana = diaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 7));
  const mostrados = await leerGuardado(cache, MOSTRADOS, {});
  Object.keys(mostrados).forEach(k => { if (!(mostrados[k] >= semana)) delete mostrados[k]; });
  const nuevos = agenda.items
    .filter(a => a && a.dia === hoy && a.titulo && !mostrados[a.id + "|" + a.dia])
    .sort((a, b) => (b.prioridad || 0) - (a.prioridad || 0));
  if (!nuevos.length) return [];
  const uno = nuevos.length === 1 ? nuevos[0] : null;
  const lineas = nuevos.slice(0, 4).map(a => a.titulo);
  if (nuevos.length > 4) lineas.push("y " + (nuevos.length - 4) + " más");
  const hora = ahora.getHours();
  await self.registration.showNotification(uno ? uno.titulo : "Hoy en tu catálogo", {
    body: uno ? (uno.cuerpo || "") : lineas.join("\n"),
    icon: "./icon-192.png",
    badge: "./badge-96.png",
    tag: "catalogo-hoy",                 // el aviso de hoy reemplaza al de ayer
    renotify: true,
    silent: hora < 8 || hora >= 22,      // de noche llega sin sonido
    lang: "es-MX",
    data: uno ? { accion: uno.accion || "inicio", ver: uno.ver || "" } : { accion: "inicio" }
  });
  nuevos.forEach(a => { mostrados[a.id + "|" + a.dia] = a.dia; });
  await cache.put(MOSTRADOS, new Response(JSON.stringify(mostrados), { headers: { "Content-Type": "application/json" } }));
  return nuevos.map(a => a.id);
}

// Avisos del servidor «Juntos» (servidor/): match, respuestas a «¿Vienes?» y cartas del Buzón, con el formato de la agenda
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Mi catálogo", {
    body: d.cuerpo || "",
    icon: "./icon-192.png",
    badge: "./badge-96.png",
    tag: d.etiqueta || "catalogo-push",
    lang: "es-MX",
    data: { accion: d.accion || "inicio", ver: d.ver || "" }
  }));
});

// Tocar un aviso: si la app está abierta, se trae al frente y se le dice qué abrir; si no, se abre
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(abrirAviso(e.notification.data || {}));
});

async function abrirAviso(d) {
  const raiz = new URL(self.registration.scope).pathname;
  const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const app = ventanas.find(c => { const p = new URL(c.url).pathname; return p === raiz || p === raiz + "index.html"; });
  if (app) {
    try { await app.focus(); } catch (err) { /* el navegador no siempre deja traerla al frente */ }
    app.postMessage({ tipo: "aviso", accion: d.accion || "inicio", ver: d.ver || "" });
    return app;
  }
  const url = new URL(self.registration.scope);
  if (d.accion && d.accion !== "inicio") url.searchParams.set("aviso", d.accion);
  if (d.ver) url.searchParams.set("ver", d.ver);
  return self.clients.openWindow(url.href);
}
