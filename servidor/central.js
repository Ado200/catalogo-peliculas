/* ===== Servidor «Juntos» · Durable Object «Central» con su base de datos SQLite =====
   Una sola instancia guarda todo lo compartido. Cada cosa compartida es una «sala»:
     match       elegir película entre dos (o más): cada quien vota en su teléfono; si coinciden, «¡Match!»
     invitacion  «¿Vienes?»: película, día y hora; cada invitado contesta sí, no o tal vez
     lista       una lista que todos pueden llenar y marcar como vista
     carta       una carta con película que solo se puede leer desde el día elegido
     aviso       un recordatorio para el propio teléfono (las cartas del Buzón)
   No hay cuentas: quien abre el enlace recibe una llave propia (se guarda solo su huella).
   Los avisos al teléfono salen a su hora gracias a la alarma del objeto. ===== */
import { Problema, texto, pelicula, momento, suscripcion, nuevoId, nuevoToken, huella } from "./util.js";
import { crearLlavesVapid, enviarAviso } from "./push.js";

const MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
const SUJETO = "https://ado200.github.io/catalogo-peliculas/";
const MAX_CUERPO = 48 * 1024;
const CUPO = { match: 8, invitacion: 40, lista: 12, carta: 6, aviso: 1 };     // personas por sala
const LETRA = { match: "m", invitacion: "i", lista: "l", carta: "c", aviso: "a" };
const RESPUESTAS = ["si", "no", "talvez"];
const ACCIONES = ["buzon", "inicio", "juntos", "ficha"];
const LIMITES = { crear: [40, HORA], escribir: [400, 10 * MIN], leer: [2000, 10 * MIN] };

const json = (datos, estado = 200) => new Response(JSON.stringify(datos), {
  status: estado, headers: { "Content-Type": "application/json; charset=utf-8" }
});
const normal = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export class Central {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env || {};
    this.sql = ctx.storage.sql;
    this.ahora = typeof this.env.AHORA === "function" ? this.env.AHORA : () => Date.now();
    this.libre = this.env.PUSH_LIBRE === "1";      // solo en pruebas: acepta servicios de avisos locales
    this.cuentas = new Map();
    this.vapidListo = null;
    this.crearTablas();
  }

  filas(q, ...b) { return this.sql.exec(q, ...b).toArray(); }
  una(q, ...b) { return this.filas(q, ...b)[0] || null; }
  hacer(q, ...b) { this.sql.exec(q, ...b).toArray(); }

  crearTablas() {
    this.hacer("CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)");
    this.hacer("CREATE TABLE IF NOT EXISTS salas (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, dueno TEXT NOT NULL, datos TEXT NOT NULL, creada INTEGER NOT NULL, cambiada INTEGER NOT NULL, vence INTEGER NOT NULL)");
    this.hacer("CREATE INDEX IF NOT EXISTS salas_vence ON salas (vence)");
    this.hacer("CREATE TABLE IF NOT EXISTS personas (sala TEXT NOT NULL, quien TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '', rol TEXT NOT NULL, datos TEXT NOT NULL DEFAULT '{}', sub TEXT, llegada INTEGER NOT NULL, cambiada INTEGER NOT NULL, PRIMARY KEY (sala, quien))");
    this.hacer("CREATE TABLE IF NOT EXISTS elementos (sala TEXT NOT NULL, id TEXT NOT NULL, datos TEXT NOT NULL, autor TEXT NOT NULL, vista INTEGER NOT NULL DEFAULT 0, creado INTEGER NOT NULL, PRIMARY KEY (sala, id))");
    this.hacer("CREATE TABLE IF NOT EXISTS envios (id INTEGER PRIMARY KEY, sala TEXT NOT NULL, quien TEXT NOT NULL, clave TEXT NOT NULL, cuando INTEGER NOT NULL, carga TEXT NOT NULL, intentos INTEGER NOT NULL DEFAULT 0, UNIQUE (sala, quien, clave))");
    this.hacer("CREATE INDEX IF NOT EXISTS envios_cuando ON envios (cuando)");
  }

  /* ---------- Entrada: /api/… (index.js ya resolvió CORS y la IP) ---------- */
  async fetch(request) {
    const partes = new URL(request.url).pathname.split("/").filter(Boolean).slice(1);   // sin «api»
    const metodo = request.method;
    try {
      const crea = metodo === "POST" && (partes.length === 1 || partes[2] === "personas");
      const tipo = metodo === "GET" ? "leer" : crea ? "crear" : "escribir";
      if (!this.permitir(request.headers.get("X-IP") || "?", tipo)) throw new Problema("Van muchas peticiones seguidas. Espera unos minutos.", 429);
      return json(await this.atender(metodo, partes, request));
    } catch (e) {
      if (e instanceof Problema) return json({ error: e.message }, e.estado);
      console.error("Juntos:", (e && e.stack) || e);
      return json({ error: "Algo falló en el servidor. Intenta de nuevo." }, 500);
    }
  }

  async atender(metodo, [a, b, c, d], request) {
    if (a === "salud" && !b && metodo === "GET") return { ok: true, version: 1 };
    if (a === "push" && b === "clave" && metodo === "GET") return { clave: (await this.vapid()).publica };
    if (a === "subs" && b === "cambiar" && metodo === "POST") return this.cambiarSub(await this.cuerpo(request));
    if (a !== "salas") throw new Problema("No existe.", 404);
    if (!b) {
      if (metodo === "POST") return this.crearSala(await this.cuerpo(request));
      throw new Problema("No existe.", 404);
    }
    const sala = this.buscarSala(b);
    const token = request.headers.get("X-Persona") || "";
    const yo = token ? await this.buscarPersona(sala, token) : null;
    if (!c) {
      if (metodo === "GET") return { sala: this.vista(sala, yo) };
      if (metodo === "PATCH") return this.cambiarSala(sala, yo, await this.cuerpo(request));
      if (metodo === "DELETE") return this.borrar(sala, yo);
    }
    if (c === "personas" && !d && metodo === "POST") return this.unirse(sala, yo, await this.cuerpo(request));
    if (c === "yo" && !d && metodo === "PATCH") return this.cambiarYo(sala, yo, await this.cuerpo(request));
    if (c === "yo" && !d && metodo === "DELETE") return this.salir(sala, yo);
    if (c === "elementos" && !d && metodo === "POST") return this.agregarElemento(sala, yo, await this.cuerpo(request));
    if (c === "elementos" && d && metodo === "PATCH") return this.cambiarElemento(sala, yo, d, await this.cuerpo(request));
    if (c === "elementos" && d && metodo === "DELETE") return this.quitarElemento(sala, yo, d);
    throw new Problema("No existe.", 404);
  }

  async cuerpo(request) {
    const t = await request.text();
    if (t.length > MAX_CUERPO) throw new Problema("Es demasiado texto de una vez.", 413);
    try {
      const o = JSON.parse(t || "{}");
      if (o && typeof o === "object" && !Array.isArray(o)) return o;
    } catch (e) { /* abajo */ }
    throw new Problema("No entendí lo que mandó la app.");
  }

  // Límite por IP: crear 40 por hora; escribir 400 y leer 2000 cada 10 minutos (en memoria)
  permitir(ip, tipo) {
    const [max, ventana] = LIMITES[tipo];
    const ahora = this.ahora(), k = tipo + "|" + ip;
    let c = this.cuentas.get(k);
    if (!c || ahora - c.desde > ventana) { c = { desde: ahora, n: 0 }; this.cuentas.set(k, c); }
    c.n++;
    if (this.cuentas.size > 5000) for (const [kk, v] of this.cuentas) if (ahora - v.desde > HORA) this.cuentas.delete(kk);
    return c.n <= max;
  }

  // Llaves VAPID: se crean la primera vez y se guardan para siempre
  vapid() {
    if (!this.vapidListo) {
      this.vapidListo = (async () => {
        const fila = this.una("SELECT valor FROM ajustes WHERE clave = 'vapid'");
        if (fila) return JSON.parse(fila.valor);
        const llaves = await crearLlavesVapid();
        const otra = this.una("SELECT valor FROM ajustes WHERE clave = 'vapid'");
        if (otra) return JSON.parse(otra.valor);
        this.hacer("INSERT INTO ajustes (clave, valor) VALUES ('vapid', ?)", JSON.stringify(llaves));
        return llaves;
      })().catch(e => { this.vapidListo = null; throw e; });
    }
    return this.vapidListo;
  }

  /* ---------- Salas y personas ---------- */
  buscarSala(id) {
    if (!/^[A-Za-z0-9_-]{16}$/.test(id || "")) throw new Problema("Ese enlace no está completo. Pide que te lo manden otra vez.", 404);
    const s = this.una("SELECT * FROM salas WHERE id = ?", id);
    if (!s || s.vence < this.ahora()) throw new Problema("Este enlace ya no existe: quien lo creó lo borró o ya venció.", 404);
    s.datos = JSON.parse(s.datos);
    return s;
  }

  async buscarPersona(sala, token) {
    const p = this.una("SELECT * FROM personas WHERE sala = ? AND quien = ?", sala.id, await huella(token));
    if (p) p.datos = JSON.parse(p.datos || "{}");
    return p;
  }

  personasDe(sala) {
    return this.filas("SELECT quien, nombre, rol, datos, sub FROM personas WHERE sala = ? ORDER BY llegada, rowid", sala.id)
      .map(p => Object.assign(p, { datos: JSON.parse(p.datos || "{}") }));
  }

  validar(tipo, d, ahora) {
    if (tipo === "match") {
      const peliculas = (Array.isArray(d.peliculas) ? d.peliculas : []).slice(0, 30).map(pelicula).filter(Boolean);
      if (peliculas.length < 2) throw new Problema("Hacen falta al menos 2 películas para elegir.");
      return { datos: { titulo: texto(d.titulo, 80), peliculas }, vence: ahora + 30 * DIA };
    }
    if (tipo === "invitacion") {
      const p = pelicula(d.pelicula);
      if (!p) throw new Problema("Falta la película de la invitación.");
      const cuando = momento(d.cuando, ahora - DIA, ahora + 366 * DIA, "Revisa el día y la hora de la invitación.");
      return {
        datos: { pelicula: p, cuando, cuandoTexto: texto(d.cuandoTexto, 80), lugar: texto(d.lugar, 120), mensaje: texto(d.mensaje, 500, { lineas: true }) },
        vence: cuando + 7 * DIA
      };
    }
    if (tipo === "lista") {
      const elementos = (Array.isArray(d.peliculas) ? d.peliculas : []).slice(0, 100).map(pelicula).filter(Boolean);
      return { datos: { titulo: texto(d.titulo, 80) || "Nuestra lista" }, vence: ahora + 365 * DIA, elementos };
    }
    if (tipo === "carta") {
      const p = pelicula(d.pelicula);
      if (!p) throw new Problema("Falta la película de la carta.");
      const escrito = texto(d.texto, 4000, { lineas: true });
      if (!escrito) throw new Problema("La carta está vacía.");
      const abre = momento(d.abre, ahora - DIA, ahora + 2 * 366 * DIA, "Revisa el día en que se abre la carta.");
      const avisarEn = d.avisarEn ? momento(d.avisarEn, abre - DIA, abre + DIA, "Revisa la hora del aviso.") : abre;
      return {
        datos: { pelicula: p, texto: escrito, de: texto(d.de, 40), para: texto(d.para, 40), abre, avisarEn },
        vence: abre + 365 * DIA
      };
    }
    const cuando = momento(d.cuando, ahora - HORA, ahora + 2 * 366 * DIA, "Revisa el día del aviso.");
    return {
      datos: { cuando, titulo: texto(d.titulo, 80) || "Mi catálogo", cuerpo: texto(d.cuerpo, 200), accion: ACCIONES.includes(d.accion) ? d.accion : "inicio", ver: texto(d.ver, 150) },
      vence: cuando + 2 * DIA
    };
  }

  async crearSala(o) {
    const tipo = String(o.tipo || "");
    if (!CUPO[tipo]) throw new Problema("No conozco ese tipo de enlace.");
    const ahora = this.ahora();
    const sub = suscripcion(o.sub, { libre: this.libre });
    if (tipo === "aviso" && !sub) throw new Problema("Para avisarte hace falta permitir las notificaciones.");
    const { datos, vence, elementos } = this.validar(tipo, o.datos && typeof o.datos === "object" ? o.datos : {}, ahora);
    const id = nuevoId(), token = nuevoToken(), quien = await huella(token);
    this.ctx.storage.transactionSync(() => {
      this.hacer("INSERT INTO salas (id, tipo, dueno, datos, creada, cambiada, vence) VALUES (?, ?, ?, ?, ?, ?, ?)", id, tipo, quien, JSON.stringify(datos), ahora, ahora, vence);
      this.hacer("INSERT INTO personas (sala, quien, nombre, rol, datos, sub, llegada, cambiada) VALUES (?, ?, ?, 'dueno', '{}', ?, ?, ?)", id, quien, texto(o.nombre, 40), sub, ahora, ahora);
      (elementos || []).forEach((e, i) => this.hacer("INSERT INTO elementos (sala, id, datos, autor, vista, creado) VALUES (?, ?, ?, ?, 0, ?)", id, nuevoId(), JSON.stringify(e), quien, ahora + i));
      if (tipo === "aviso") this.programarEnvio(id, quien, "aviso", datos.cuando, { titulo: datos.titulo, cuerpo: datos.cuerpo, etiqueta: "juntos-aviso-" + id, accion: datos.accion, ver: datos.ver });
    });
    await this.ajustarAlarma();
    const sala = this.buscarSala(id);
    return { id, persona: token, sala: this.vista(sala, await this.buscarPersona(sala, token)) };
  }

  // Lo que ve cada quien: nunca las llaves ni las suscripciones; los votos ajenos solo como conteo
  vista(sala, yo) {
    const ahora = this.ahora();
    const personas = this.personasDe(sala);
    const out = { id: sala.id, tipo: sala.tipo, creada: sala.creada, cambiada: sala.cambiada, vence: sala.vence, soy: yo ? yo.rol : null };
    const d = Object.assign({}, sala.datos);
    if (sala.tipo === "carta") {
      out.abierta = ahora >= d.abre;
      if (!out.abierta && !(yo && yo.quien === sala.dueno)) delete d.texto;
    }
    out.datos = d;
    out.personas = personas.map(p => {
      const x = { nombre: p.nombre, rol: p.rol, yo: !!yo && p.quien === yo.quien };
      if (sala.tipo === "match") x.votadas = Object.keys(p.datos.votos || {}).length;
      if (sala.tipo === "invitacion") {
        if (p.datos.respuesta) x.respuesta = p.datos.respuesta;
        if (p.datos.nota) x.nota = p.datos.nota;
      }
      return x;
    });
    if (yo) out.yo = { nombre: yo.nombre, rol: yo.rol, avisos: !!yo.sub, votos: yo.datos.votos || {}, respuesta: yo.datos.respuesta || "", nota: yo.datos.nota || "" };
    if (sala.tipo === "match") out.matches = this.coincidencias(sala, personas);
    if (sala.tipo === "lista") {
      const nombres = new Map(personas.map(p => [p.quien, p.nombre]));
      out.elementos = this.filas("SELECT id, datos, autor, vista FROM elementos WHERE sala = ? ORDER BY creado, rowid", sala.id)
        .map(e => Object.assign(JSON.parse(e.datos), { id: e.id, vista: !!e.vista, autor: nombres.get(e.autor) || "", mio: !!yo && e.autor === yo.quien }));
    }
    return out;
  }

  // Match: al menos dos dijeron que sí y nadie dijo que no
  coincidencias(sala, personas) {
    const out = [];
    sala.datos.peliculas.forEach((p, i) => {
      let si = 0, no = 0;
      personas.forEach(x => { const v = (x.datos.votos || {})[i]; if (v === 1) si++; else if (v === -1) no++; });
      if (si >= 2 && no === 0) out.push(i);
    });
    return out;
  }

  async unirse(sala, yo, o) {
    if (sala.tipo === "aviso") throw new Problema("Este enlace es solo para quien lo creó.", 403);
    if (yo) return this.cambiarYo(sala, yo, o);
    if (this.una("SELECT COUNT(*) AS n FROM personas WHERE sala = ?", sala.id).n >= CUPO[sala.tipo]) {
      throw new Problema("Este enlace ya tiene a todas las personas que caben.", 403);
    }
    suscripcion(o.sub, { libre: this.libre });                 // revisa antes de crear a la persona
    const token = nuevoToken(), ahora = this.ahora();
    this.hacer("INSERT INTO personas (sala, quien, nombre, rol, datos, sub, llegada, cambiada) VALUES (?, ?, '', 'invitado', '{}', NULL, ?, ?)", sala.id, await huella(token), ahora, ahora);
    const r = await this.cambiarYo(sala, await this.buscarPersona(sala, token), o);
    return Object.assign({ persona: token }, r);
  }

  async cambiarYo(sala, yo, o) {
    if (!yo) throw new Problema("Primero entra desde el enlace.", 403);
    const ahora = this.ahora();
    const datos = Object.assign({}, yo.datos);
    const nombre = o.nombre !== undefined ? texto(o.nombre, 40) : yo.nombre;
    const sub = o.sub !== undefined ? suscripcion(o.sub, { libre: this.libre }) : yo.sub;
    const avisos = [];

    if (sala.tipo === "match" && o.voto) {
      const i = Number(o.voto.i), v = Number(o.voto.v);
      if (!Number.isInteger(i) || i < 0 || i >= sala.datos.peliculas.length || ![1, -1, 0].includes(v)) throw new Problema("Ese voto no es válido.");
      const personas = this.personasDe(sala);
      const antes = new Set(this.coincidencias(sala, personas));
      datos.votos = Object.assign({}, datos.votos);
      if (v === 0) delete datos.votos[i]; else datos.votos[i] = v;
      const despues = this.coincidencias(sala, personas.map(p => (p.quien === yo.quien ? Object.assign({}, p, { datos }) : p)));
      despues.filter(x => !antes.has(x)).forEach(x => {
        const titulo = sala.datos.peliculas[x].titulo;
        personas.filter(p => p.quien !== yo.quien).forEach(p => avisos.push([p.quien, "match-" + x,
          { titulo: "¡Match!", cuerpo: (nombre || "La otra persona") + " también quiere ver «" + titulo + "»." }]));
      });
    }

    if (sala.tipo === "invitacion") {
      if (o.nota !== undefined) datos.nota = texto(o.nota, 200);
      if (o.respuesta !== undefined) {
        if (!RESPUESTAS.includes(o.respuesta)) throw new Problema("Elige sí, no o tal vez.");
        const cambio = datos.respuesta !== o.respuesta;
        datos.respuesta = o.respuesta;
        if (cambio && yo.quien !== sala.dueno) {
          const frase = { si: "va a ir", no: "no puede ir", talvez: "tal vez va" }[o.respuesta];
          avisos.push([sala.dueno, "respuesta-" + yo.quien.slice(0, 16), {
            titulo: (nombre || "Alguien") + " " + frase,
            cuerpo: "A ver «" + sala.datos.pelicula.titulo + "»." + (datos.nota ? " «" + datos.nota.slice(0, 80) + "»" : "")
          }]);
        }
      }
    }

    this.ctx.storage.transactionSync(() => {
      this.hacer("UPDATE personas SET nombre = ?, datos = ?, sub = ?, cambiada = ? WHERE sala = ? AND quien = ?", nombre, JSON.stringify(datos), sub, ahora, sala.id, yo.quien);
      this.tocar(sala, ahora);
      avisos.forEach(([quien, clave, carga]) => this.programarEnvio(sala.id, quien, clave, ahora, this.conEnlace(sala, carga)));
      this.recordatorios(sala, yo.quien, sub, datos, ahora);
    });
    await this.ajustarAlarma();
    return { sala: this.vista(this.buscarSala(sala.id), Object.assign({}, yo, { nombre, sub, datos })) };
  }

  // Avisos con fecha de cada persona: el día que se abre la carta y unas horas antes del plan
  recordatorios(sala, quien, sub, datos, ahora) {
    const d = sala.datos;
    if (sala.tipo === "carta") {
      if (sub && quien !== sala.dueno && d.avisarEn > ahora) {
        this.programarEnvio(sala.id, quien, "abrir", d.avisarEn, this.conEnlace(sala, {
          titulo: "Ya puedes abrir tu carta", cuerpo: (d.de || "Alguien") + " te escribió sobre «" + d.pelicula.titulo + "»."
        }));
      } else this.hacer("DELETE FROM envios WHERE sala = ? AND quien = ? AND clave = 'abrir'", sala.id, quien);
    }
    if (sala.tipo === "invitacion") {
      if (sub && quien !== sala.dueno && (datos.respuesta === "si" || datos.respuesta === "talvez") && d.cuando > ahora + MIN) {
        this.programarEnvio(sala.id, quien, "recordatorio", Math.max(ahora + MIN, d.cuando - 3 * HORA), this.conEnlace(sala, {
          titulo: "Hoy: «" + d.pelicula.titulo + "»", cuerpo: (d.cuandoTexto || "En unas horas") + (d.lugar ? " · " + d.lugar : "")
        }));
      } else this.hacer("DELETE FROM envios WHERE sala = ? AND quien = ? AND clave = 'recordatorio'", sala.id, quien);
    }
  }

  conEnlace(sala, carga) {
    return Object.assign({ etiqueta: "juntos-" + sala.id, accion: "juntos", ver: sala.tipo + ":" + sala.id, url: "juntos.html#" + LETRA[sala.tipo] + "=" + sala.id }, carga);
  }

  programarEnvio(sala, quien, clave, cuando, carga) {
    this.hacer("INSERT INTO envios (sala, quien, clave, cuando, carga, intentos) VALUES (?, ?, ?, ?, ?, 0) " +
      "ON CONFLICT (sala, quien, clave) DO UPDATE SET cuando = excluded.cuando, carga = excluded.carga, intentos = 0",
      sala, quien, clave, cuando, JSON.stringify(carga));
  }

  // Lo que se usa no vence: un match dura 30 días desde el último voto; una lista, un año desde el último cambio
  tocar(sala, ahora) {
    const vence = sala.tipo === "match" ? ahora + 30 * DIA : sala.tipo === "lista" ? ahora + 365 * DIA : sala.vence;
    this.hacer("UPDATE salas SET cambiada = ?, vence = ? WHERE id = ?", ahora, vence, sala.id);
  }

  async cambiarSala(sala, yo, o) {
    if (!yo || yo.quien !== sala.dueno) throw new Problema("Solo quien creó el enlace puede cambiarlo.", 403);
    if (sala.tipo !== "lista") throw new Problema("Esto no se puede cambiar.");
    const datos = Object.assign({}, sala.datos);
    if (o.titulo !== undefined) datos.titulo = texto(o.titulo, 80) || "Nuestra lista";
    this.hacer("UPDATE salas SET datos = ? WHERE id = ?", JSON.stringify(datos), sala.id);
    this.tocar(sala, this.ahora());
    return { sala: this.vista(this.buscarSala(sala.id), yo) };
  }

  async borrar(sala, yo) {
    if (!yo || yo.quien !== sala.dueno) throw new Problema("Solo quien creó el enlace puede borrarlo.", 403);
    this.borrarSala(sala.id);
    await this.ajustarAlarma();
    return { ok: true };
  }

  borrarSala(id) {
    this.ctx.storage.transactionSync(() => {
      ["envios", "elementos", "personas"].forEach(t => this.hacer("DELETE FROM " + t + " WHERE sala = ?", id));
      this.hacer("DELETE FROM salas WHERE id = ?", id);
    });
  }

  async salir(sala, yo) {
    if (!yo) return { ok: true };
    if (yo.quien === sala.dueno) return this.borrar(sala, yo);
    this.ctx.storage.transactionSync(() => {
      this.hacer("DELETE FROM envios WHERE sala = ? AND quien = ?", sala.id, yo.quien);
      this.hacer("DELETE FROM personas WHERE sala = ? AND quien = ?", sala.id, yo.quien);
    });
    return { ok: true };
  }

  /* ---------- Listas compartidas ---------- */
  revisarLista(sala, yo) {
    if (sala.tipo !== "lista") throw new Problema("Esto no es una lista.");
    if (!yo) throw new Problema("Primero entra a la lista desde su enlace.", 403);
  }

  async agregarElemento(sala, yo, o) {
    this.revisarLista(sala, yo);
    const p = pelicula(o);
    if (!p) throw new Problema("Escribe el nombre de la película.");
    const actuales = this.filas("SELECT datos FROM elementos WHERE sala = ?", sala.id);
    if (actuales.length >= 200) throw new Problema("La lista ya tiene 200 películas. Quita alguna para agregar otra.");
    if (actuales.some(e => normal(JSON.parse(e.datos).titulo) === normal(p.titulo))) throw new Problema("«" + p.titulo + "» ya está en la lista.", 409);
    const ahora = this.ahora();
    this.hacer("INSERT INTO elementos (sala, id, datos, autor, vista, creado) VALUES (?, ?, ?, ?, 0, ?)", sala.id, nuevoId(), JSON.stringify(p), yo.quien, ahora);
    this.tocar(sala, ahora);
    return { sala: this.vista(this.buscarSala(sala.id), yo) };
  }

  async cambiarElemento(sala, yo, id, o) {
    this.revisarLista(sala, yo);
    if (!this.una("SELECT id FROM elementos WHERE sala = ? AND id = ?", sala.id, id)) throw new Problema("Esa película ya no está en la lista.", 404);
    this.hacer("UPDATE elementos SET vista = ? WHERE sala = ? AND id = ?", o.vista ? 1 : 0, sala.id, id);
    this.tocar(sala, this.ahora());
    return { sala: this.vista(this.buscarSala(sala.id), yo) };
  }

  async quitarElemento(sala, yo, id) {
    this.revisarLista(sala, yo);
    this.hacer("DELETE FROM elementos WHERE sala = ? AND id = ?", sala.id, id);
    this.tocar(sala, this.ahora());
    return { sala: this.vista(this.buscarSala(sala.id), yo) };
  }

  /* ---------- Avisos ---------- */
  // El navegador renovó su suscripción: se cambia en todas las salas donde estaba la anterior
  async cambiarSub(o) {
    const antes = typeof o.antes === "string" ? o.antes : "";
    const sub = suscripcion(o.sub, { libre: this.libre });
    if (!antes || !sub) throw new Problema("Faltan datos de la suscripción.");
    const filas = this.filas("SELECT sala, quien FROM personas WHERE (CASE WHEN json_valid(sub) THEN json_extract(sub, '$.endpoint') END) = ?", antes);
    filas.forEach(p => this.hacer("UPDATE personas SET sub = ? WHERE sala = ? AND quien = ?", sub, p.sala, p.quien));
    return { ok: true, cambiadas: filas.length };
  }

  async ajustarAlarma(forzar = false) {
    const t = [this.una("SELECT MIN(cuando) AS t FROM envios").t, this.una("SELECT MIN(vence) AS t FROM salas").t]
      .filter(x => x !== null && x !== undefined);
    if (!t.length) { if (forzar) await this.ctx.storage.deleteAlarm(); return; }
    const cuando = Math.max(Math.min(...t), this.ahora() + 1000);
    const actual = await this.ctx.storage.getAlarm();
    if (forzar || actual === null || actual > cuando) await this.ctx.storage.setAlarm(cuando);
  }

  // La alarma: borra lo vencido y manda los avisos que ya tocan (con reintentos si el servicio falla)
  async alarm() {
    const ahora = this.ahora();
    this.filas("SELECT id FROM salas WHERE vence < ? LIMIT 200", ahora).forEach(s => this.borrarSala(s.id));
    const toca = this.filas("SELECT e.id, e.cuando, e.carga, e.intentos, p.sub FROM envios e LEFT JOIN personas p ON p.sala = e.sala AND p.quien = e.quien WHERE e.cuando <= ? ORDER BY e.cuando LIMIT 50", ahora);
    for (const e of toca) {
      if (!e.sub) { this.hacer("DELETE FROM envios WHERE id = ?", e.id); continue; }
      let estado = 0;
      try { estado = await enviarAviso(e.sub, JSON.parse(e.carga), await this.vapid(), SUJETO, { ttl: 4 * 86400 }); }
      catch (err) { console.error("Aviso no enviado:", err && err.message); }
      if (estado >= 200 && estado < 300) this.hacer("DELETE FROM envios WHERE id = ? AND cuando = ?", e.id, e.cuando);
      else if (estado === 404 || estado === 410) {
        this.hacer("DELETE FROM envios WHERE id = ?", e.id);
        this.hacer("UPDATE personas SET sub = NULL WHERE sub = ?", e.sub);       // ese navegador ya no recibe avisos
      } else if ((estado === 0 || estado === 429 || estado >= 500) && e.intentos < 4) {
        this.hacer("UPDATE envios SET intentos = intentos + 1, cuando = ? WHERE id = ? AND cuando = ?", this.ahora() + 5 * MIN * Math.pow(3, e.intentos), e.id, e.cuando);
      } else this.hacer("DELETE FROM envios WHERE id = ? AND cuando = ?", e.id, e.cuando);
    }
    await this.ajustarAlarma(true);
  }
}
