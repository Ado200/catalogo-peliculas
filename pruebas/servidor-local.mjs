// El servidor «Juntos» (servidor/*.js) corriendo dentro de Node, sin Cloudflare: la base SQLite del
// Durable Object se imita con node:sqlite (Node 22.13 o más nuevo) y la alarma se corre a mano.
// Lo usan pruebas/servidor.mjs y pruebas/humo.mjs (que atiende /api/… con esto).
import { DatabaseSync } from "node:sqlite";
import { Central } from "../servidor/central.js";
import trabajador from "../servidor/index.js";

export function crearServidor({ ahora = () => Date.now(), libre = true } = {}) {
  const db = new DatabaseSync(":memory:");
  const cursor = filas => ({
    toArray: () => filas,
    one: () => { if (filas.length !== 1) throw new Error("Se esperaba una fila"); return filas[0]; },
    [Symbol.iterator]: () => filas[Symbol.iterator]()
  });
  let alarma = null, n = 0;
  const storage = {
    sql: { exec: (q, ...b) => cursor(db.prepare(q).all(...b)) },
    transactionSync(fn) {
      const p = "t" + (++n);
      db.exec("SAVEPOINT " + p);
      try { const r = fn(); db.exec("RELEASE " + p); return r; }
      catch (e) { db.exec("ROLLBACK TO " + p); db.exec("RELEASE " + p); throw e; }
    },
    async getAlarm() { return alarma; },
    async setAlarm(t) { alarma = Number(t); },
    async deleteAlarm() { alarma = null; }
  };
  const central = new Central({ storage }, { AHORA: ahora, PUSH_LIBRE: libre ? "1" : "0" });
  const env = {
    CENTRAL: { idFromName: () => "central", get: () => central },
    ASSETS: { fetch: () => new Response("Archivo de la app", { status: 200 }) }
  };
  const fetch = request => trabajador.fetch(request, env);

  return {
    central, db, fetch,
    alarma: () => alarma,
    // Corre la alarma como lo haría Cloudflare cuando llega su hora
    async correrAlarma() { alarma = null; await central.alarm(); },
    // Para un servidor http de Node (pruebas/humo.mjs)
    async atenderNode(req, res, origen) {
      const partes = [];
      for await (const c of req) partes.push(c);
      const cuerpo = Buffer.concat(partes);
      const h = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) h.set(k, Array.isArray(v) ? v.join(", ") : v);
      const r = await fetch(new Request(origen + req.url, {
        method: req.method, headers: h,
        body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : cuerpo
      }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    }
  };
}
