/* ===== Servidor «Juntos» · entrada del Worker «catalogo-peliculas» =====
   - /api/…  lo atiende el Durable Object «Central» (central.js), con CORS solo para la app.
   - Todo lo demás son los archivos de la app (los mismos de GitHub Pages), que sirve Cloudflare. ===== */
import { Central } from "./central.js";

export { Central };

const ORIGENES = /^(https:\/\/ado200\.github\.io|https:\/\/catalogo-peliculas\.240300696\.workers\.dev|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

function cors(origen) {
  const h = new Headers({ "Vary": "Origin" });
  if (origen && ORIGENES.test(origen)) h.set("Access-Control-Allow-Origin", origen);
  return h;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    const origen = request.headers.get("Origin");
    if (request.method === "OPTIONS") {
      const h = cors(origen);
      h.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
      h.set("Access-Control-Allow-Headers", "Content-Type, X-Persona");
      h.set("Access-Control-Max-Age", "86400");
      return new Response(null, { status: 204, headers: h });
    }

    // La IP solo sirve para el límite de peticiones; nadie de fuera puede mandar la suya
    const cabeceras = new Headers(request.headers);
    cabeceras.set("X-IP", request.headers.get("CF-Connecting-IP") || "local");
    const central = env.CENTRAL.get(env.CENTRAL.idFromName("central"));
    const r = await central.fetch(new Request(request, { headers: cabeceras }));

    const h = new Headers(r.headers);
    cors(origen).forEach((v, k) => h.set(k, v));
    h.set("Cache-Control", "no-store");
    h.set("X-Content-Type-Options", "nosniff");
    return new Response(r.body, { status: r.status, headers: h });
  }
};
