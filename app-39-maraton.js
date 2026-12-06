/* ===== Maratón · módulo app-39 =====
   El plan de un maratón de verdad: respeta el orden de las sagas, pone descansos de 15 min
   y una pausa para cenar (o comer) de 45 min cuando el maratón cruza esa hora, calcula a qué
   hora empieza y termina cada película, y se exporta al calendario (.ics con la hora de cada
   una). Al empezarlo, la sala (app-31) sabe cuál sigue: al tocar «Terminé» propone la
   siguiente. Lo dibuja el Oráculo (app-28); aquí solo están las cuentas y la cola.
   Interfaz: Maraton.planear(op) · cambiar(plan, i) · reprogramar(plan, inicio) · sagas()
             exportar(plan) · empezar(plan) · activo() · despues(titulo) · terminada(titulo)
             terminar() · revisar() · avisos() · seguir() · disponible(p) · necesaria(plan, i) ===== */
(function () {
  const CLAVE = "maraton_activo";
  const DESCANSO = 15, COMIDA = 45, MAXIMO = 5;
  const P = () => (window.Nucleo && Nucleo.datos.peliculas && Nucleo.datos.peliculas()) || [];
  const M = () => (window.Nucleo && Nucleo.datos.marcas && Nucleo.datos.marcas()) || {};
  const hoyIso = () => (typeof hoyLocalISO === "function" ? hoyLocalISO() : new Date().toISOString().slice(0, 10));
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || null; } catch (e) { return null; } };
  const guardar = v => { try { if (v) localStorage.setItem(CLAVE, JSON.stringify(v)); else localStorage.removeItem(CLAVE); } catch (e) {} };
  const minutosDe = p => (typeof minutos === "function" ? minutos(p) : 0) || 0;
  const vista = p => typeof estadoDe === "function" && !!estadoDe(p).vista;
  const buscar = t => P().find(p => p.titulo === t);
  const orden = p => Number(p.saga_orden) || 0;

  // Películas que se pueden poner: sin ver, sin descartar, ya estrenadas, con duración y que no son series
  function candidata(p) {
    if (!p || vista(p) || (M()[p.titulo] || {}).descartada) return false;
    if (typeof esSerie === "function" && esSerie(p)) return false;
    const f = String(p.estreno || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(f) && f > hoyIso()) return false;
    return minutosDe(p) > 0;
  }
  // La anterior de su saga, si existe
  const previa = p => (p.saga && orden(p) > 1 ? P().find(x => x.saga === p.saga && orden(x) === orden(p) - 1) : null);

  // Sagas con al menos dos películas por ver, desde la primera que te falta
  function sagas() {
    const por = {};
    P().forEach(p => { if (p.saga && orden(p)) (por[p.saga] = por[p.saga] || []).push(p); });
    return Object.keys(por).map(s => {
      const lista = por[s].sort((a, b) => orden(a) - orden(b));
      const desde = lista.findIndex(p => !vista(p));
      const faltan = desde < 0 ? [] : lista.slice(desde).filter(candidata);
      // Solo si las que faltan van seguidas (sin un hueco sin estrenar o sin duración en medio)
      const seguidas = faltan.filter((p, i) => i === 0 ? p === lista[desde] : orden(p) === orden(faltan[i - 1]) + 1);
      return { saga: s, titulos: seguidas.slice(0, MAXIMO).map(p => p.titulo), minutos: seguidas.slice(0, MAXIMO).reduce((t, p) => t + minutosDe(p), 0) };
    }).filter(s => s.titulos.length >= 2).sort((a, b) => a.saga.localeCompare(b.saga, "es"));
  }

  // Ordena: ligeras primero, después las intensas y al final las tranquilas; las de una saga, en su orden
  function ordenar(pelis) {
    const nivel = p => (typeof intensidadMaraton === "function" ? intensidadMaraton(p) : 2);
    const peso = { 1: 0, 3: 1, 2: 2 };
    const lista = pelis.map((p, i) => ({ p, i })).sort((a, b) => peso[nivel(a.p)] - peso[nivel(b.p)] || a.i - b.i).map(x => x.p);
    const porSaga = {};
    lista.forEach((p, i) => { if (p.saga) (porSaga[p.saga] = porSaga[p.saga] || []).push(i); });
    Object.values(porSaga).forEach(pos => {
      const enOrden = pos.map(i => lista[i]).sort((a, b) => orden(a) - orden(b));
      pos.forEach((i, k) => { lista[i] = enOrden[k]; });
    });
    return lista;
  }

  // Elige las películas: las primeras de «preferidas» (el ranking del Oráculo) que se pueden ver
  // en orden: una secuela solo entra si viste la anterior o si la anterior también va en el plan
  function elegir(preferidas, cantidad, excluir) {
    const fuera = new Set(excluir || []);
    const elegidas = [];
    const lista = (preferidas || P()).filter(p => candidata(p) && !fuera.has(p.titulo));
    for (const p of lista) {
      if (elegidas.length >= cantidad) break;
      const ant = previa(p);
      if (ant && !vista(ant) && !elegidas.includes(ant)) continue;
      elegidas.push(p);
    }
    return elegidas;
  }

  // Horario: descansos de 15 min y una pausa para comer (13–16 h) o cenar (19–22 h) de 45 min
  function horario(pelis, inicio) {
    const pausas = pelis.slice(0, -1).map(() => ({ tipo: "descanso", min: DESCANSO }));
    const calcular = () => {
      let t = inicio.getTime();
      return pelis.map((p, i) => {
        const min = minutosDe(p);
        const ini = new Date(t), fin = new Date(t + min * 60000);
        t = fin.getTime() + (pausas[i] ? pausas[i].min * 60000 : 0);
        return { p, titulo: p.titulo, min, inicio: ini, fin, pausa: pausas[i] || null };
      });
    };
    [["cena", 19, 22, 20.5], ["comida", 13, 16, 14.5]].forEach(([tipo, desde, hasta, ideal]) => {
      const items = calcular();
      let mejor = -1, dist = Infinity;
      items.forEach((x, i) => {
        if (!pausas[i] || pausas[i].tipo !== "descanso") return;
        const h = x.fin.getHours() + x.fin.getMinutes() / 60;
        if (h >= desde && h < hasta && Math.abs(h - ideal) < dist) { dist = Math.abs(h - ideal); mejor = i; }
      });
      if (mejor >= 0) pausas[mejor] = { tipo, min: COMIDA };
    });
    return calcular();
  }

  // op: { inicio: Date, cantidad, preferidas: [p], saga: "nombre", titulos: [t], excluir: [t] }
  function planear(op) {
    op = op || {};
    const inicio = op.inicio ? new Date(op.inicio) : (() => { const d = new Date(); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0); return d; })();
    let pelis;
    if (op.saga) {
      const s = sagas().find(x => x.saga === op.saga);
      pelis = s ? s.titulos.map(buscar).filter(Boolean) : [];
    } else if (op.titulos && op.titulos.length) {
      pelis = op.titulos.map(buscar).filter(p => p && minutosDe(p) > 0).slice(0, MAXIMO);
      // Si el plan trae una secuela sin su anterior, la anterior va primero (y la anterior de esa…)
      for (let vuelta = 0; vuelta < MAXIMO; vuelta++) {
        const p = pelis.find(x => { const ant = previa(x); return ant && !vista(ant) && !pelis.includes(ant) && candidata(ant); });
        if (!p) break;
        pelis.splice(pelis.indexOf(p), 0, previa(p));
      }
      pelis = ordenar(pelis.slice(0, MAXIMO));
    } else {
      pelis = ordenar(elegir(op.preferidas, Math.max(2, Math.min(MAXIMO, op.cantidad || 3)), op.excluir));
    }
    const items = horario(pelis, inicio);
    const ultimo = items[items.length - 1];
    return {
      items, inicio, fin: ultimo ? ultimo.fin : inicio, saga: op.saga || "",
      minutos: ultimo ? Math.round((ultimo.fin - inicio) / 60000) : 0
    };
  }

  // Se puede poner sola: candidata y, si es secuela, ya viste la anterior
  const disponible = p => candidata(p) && !(previa(p) && !vista(previa(p)));
  // ¿Otra película del plan es la secuela de esta? Entonces no se cambia
  function necesaria(plan, i) {
    const p = plan.items[i] && plan.items[i].p;
    return !!p && plan.items.some(x => previa(x.p) === p);
  }
  // Las mismas películas con otra hora de inicio (la cena puede cambiar de lugar)
  function reprogramar(plan, inicio) {
    const d = new Date(inicio), items = horario(plan.items.map(x => x.p), d), ultimo = items[items.length - 1];
    return Object.assign({}, plan, { items, inicio: d, fin: ultimo ? ultimo.fin : d, minutos: ultimo ? Math.round((ultimo.fin - d) / 60000) : 0 });
  }

  // Cambia una película del plan por la siguiente que encaje (en el mismo lugar)
  function cambiar(plan, i, preferidas) {
    const titulos = plan.items.map(x => x.titulo);
    const nueva = elegir(preferidas, 1, titulos.concat(plan.descartadas || []))[0];
    if (!nueva) return null;
    const pelis = plan.items.map(x => x.p);
    pelis[i] = nueva;
    const items = horario(ordenar(pelis), plan.inicio);
    return Object.assign({}, plan, { items, fin: items[items.length - 1].fin, minutos: Math.round((items[items.length - 1].fin - plan.inicio) / 60000),
      descartadas: (plan.descartadas || []).concat(titulos[i]) });
  }

  /* ---------- Calendario: un evento por película, con su hora ---------- */
  const esc = s => String(s).replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\r?\n/g, "\\n");
  const utc = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  function ics(plan) {
    const sello = utc(new Date());
    const id = plan.inicio.getTime().toString(36);
    const n = plan.items.length;
    const lineas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Catálogo de películas//Maratón//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    plan.items.forEach((x, i) => {
      const nota = x.pausa ? (x.pausa.tipo === "descanso" ? "Después: descanso de " + x.pausa.min + " min." : "Después: pausa para " + (x.pausa.tipo === "cena" ? "cenar" : "comer") + " de " + x.pausa.min + " min.") : "Última del maratón.";
      lineas.push("BEGIN:VEVENT", "UID:maraton-" + id + "-" + i + "@catalogo-peliculas", "DTSTAMP:" + sello,
        "DTSTART:" + utc(x.inicio), "DTEND:" + utc(x.fin),
        "SUMMARY:" + esc("Maratón " + (i + 1) + "/" + n + ": " + x.titulo),
        "DESCRIPTION:" + esc(nota), "END:VEVENT");
    });
    lineas.push("END:VCALENDAR");
    return lineas.join("\r\n") + "\r\n";
  }
  function exportar(plan) {
    if (!plan || !plan.items.length) return false;
    const url = URL.createObjectURL(new Blob([ics(plan)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "maraton-" + hoyIso() + ".ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  }

  /* ---------- La cola: qué sigue cuando terminas una ---------- */
  function empezar(plan) {
    if (!plan || !plan.items.length) return;
    guardar({ titulos: plan.items.map(x => x.titulo), pausas: plan.items.map(x => x.pausa), hechas: [], empezado: Date.now() });
    const p = plan.items[0].p;
    if (window.ModoFuncion) ModoFuncion.ver(p);
    else if (typeof abrirDetalle === "function") abrirDetalle(p);
  }
  // El maratón en curso (se olvida a las 24 h)
  function activo() {
    const m = leer();
    if (!m || !Array.isArray(m.titulos) || Date.now() - (m.empezado || 0) > 24 * 3600e3) { if (m) guardar(null); return null; }
    return m;
  }
  function terminada(titulo) {
    const m = activo();
    if (!m || !m.titulos.includes(titulo) || m.hechas.includes(titulo)) return;
    m.hechas.push(titulo);
    guardar(m);
  }
  // Lo que sigue se decide por lo que terminaste en este maratón (así también sirve para volver a ver una saga)
  const falta = (m, desde) => m.titulos.slice(desde).find(t => !m.hechas.includes(t) && buscar(t)) || null;
  // Después de «titulo»: { siguiente, pos, total, pausa } si queda otra, { completo, total } si era la última
  function despues(titulo) {
    const m = activo();
    if (!m) return null;
    const i = m.titulos.indexOf(titulo);
    if (i < 0) return null;
    const sig = falta(m, i + 1);
    if (!sig) return { completo: true, total: m.titulos.length };
    return { siguiente: buscar(sig), pos: m.titulos.indexOf(sig) + 1, total: m.titulos.length, pausa: m.pausas[i] || null };
  }
  function terminar() { guardar(null); }
  // Si ya terminaste todas, el maratón se cierra
  function revisar() { const m = activo(); if (m && !falta(m, 0)) terminar(); }

  // Tu Hoy (app-27): si cerraste la sala en una pausa, desde ahí sigues con la que toca
  const escH = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function avisos() {
    const m = activo();
    if (!m || (window.ModoFuncion && ModoFuncion.actual())) return [];
    const sig = falta(m, 0);
    if (!sig || !m.hechas.length) return [];
    return [{
      // Arriba de todo: es lo que estás haciendo ahora
      id: "maraton:" + m.empezado + "|" + sig, tipo: "maraton", prioridad: 101, maraton: true, titulo: sig,
      html: "<b>Sigue tu maratón:</b> «" + escH(sig) + "» (" + (m.titulos.indexOf(sig) + 1) + " de " + m.titulos.length + ")",
      accion: "Ver"
    }];
  }
  function seguir() {
    const m = activo(), sig = m && falta(m, 0);
    if (sig && window.ModoFuncion) ModoFuncion.ver(buscar(sig));
  }

  window.Maraton = { planear, cambiar, reprogramar, necesaria, disponible, sagas, ics, exportar, empezar, activo, terminada, despues, terminar, revisar, avisos, seguir };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("maraton", { version: "1.0", emite: [], escucha: [] });
})();
