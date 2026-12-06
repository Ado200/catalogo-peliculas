// Service worker de «Juntos» (juntos.html): solo recibe avisos para quien abrió un enlace sin tener la app.
// No guarda nada ni toca la red: la app tiene su propio sw.js para todo lo demás.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Juntos", {
    body: d.cuerpo || "",
    icon: "./icon-192.png",
    badge: "./badge-96.png",
    tag: d.etiqueta || "juntos",
    lang: "es-MX",
    data: { url: d.url || "juntos.html" }
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || "juntos.html", self.registration.scope.replace(/juntos$/, "")).href;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const abierta = ventanas.find(c => c.url.split("#")[0] === destino.split("#")[0]);
    if (abierta) {
      try { await abierta.navigate(destino); } catch (err) { /* algunos navegadores no dejan */ }
      return abierta.focus();
    }
    return self.clients.openWindow(destino);
  })());
});
