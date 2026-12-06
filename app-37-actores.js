/* ===== Fase 4 · Actores: lo que te falta de su filmografía y tus actores favoritos =====
   La pestaña «actores» de tu hoja (la llena Datos.gs) guarda lo más conocido de cada actor de tu catálogo
   según TMDB: [{i: número de TMDB, m: «p» película o «s» serie, t: título, a: año, o: título original,
   p: póster}]. En la ficha de un actor (app-01b) se ve qué te falta de su carrera, con «＋ Agregar», que abre
   la hoja de agregar de app-35 con el título y su enlace de TMDB. En Películas › Actores, «Tus actores
   favoritos» los ordena por tus estrellas con un promedio bayesiano: con pocas calificadas, el promedio se
   acerca a tu promedio general, y así nadie gana por una sola de 5★. La pestaña se lee una vez por sesión,
   al abrir el primer actor; con el ahorro de datos, solo si lo pides. Expone window.ActoresTmdb. */
(function () {
  const RANGO = "actores!A:E";
  const PREVIA = 3;      // cuánto pesa tu promedio general en el ranking
  const MINIMO = 2;      // títulos calificados para entrar al ranking
  let porId = null, porNombre = null;   // la pestaña ya leída
  let lectura = null;                   // la lectura en curso
  let fallo = "";                       // «ahorro», «sin-conexion», «sin-pestana» o «error»

  const N = s => norm(String(s || "")).replace(/[^a-z0-9ñ]+/g, " ").trim();
  const poster = ruta => (ruta ? "https://image.tmdb.org/t/p/w185" + ruta : "");

  function cargar(aunConAhorro) {
    if (porId) return Promise.resolve(true);
    if (lectura) return lectura;
    if (datosLimitados() && !aunConAhorro) { fallo = "ahorro"; return Promise.resolve(false); }
    if (!accessToken || !navigator.onLine || !HOJA_ID) { fallo = "sin-conexion"; return Promise.resolve(false); }
    lectura = (async () => {
      try {
        const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${HOJA_ID}/values/${RANGO}`, { headers: { Authorization: "Bearer " + accessToken } });
        if (!r.ok) { fallo = r.status === 400 ? "sin-pestana" : "error"; return false; }   // 400: aún no existe la pestaña
        const filas = (await r.json()).values || [];
        const enc = (filas[0] || []).map(h => String(h).trim());
        const c = n => enc.indexOf(n);
        const id = new Map(), nombre = new Map();
        filas.slice(1).forEach(f => {
          let lista = [];
          try { lista = JSON.parse(f[c("filmografia")] || "[]"); } catch (e) { lista = []; }
          const fila = { id: String(f[c("tmdb_persona")] || "").trim(), nombre: String(f[c("nombre")] || "").trim(), filmografia: Array.isArray(lista) ? lista : [] };
          if (fila.id) id.set(fila.id, fila);
          if (fila.nombre) nombre.set(N(fila.nombre), fila);
        });
        porId = id;
        porNombre = nombre;
        fallo = "";
        return true;
      } catch (e) {
        fallo = "error";
        return false;
      } finally {
        lectura = null;
      }
    })();
    return lectura;
  }

  // ¿Ya está en tu catálogo? Por número de TMDB (y si es serie o película); si no, por título (o el
  // original) con el año ±1
  function enCatalogo(x) {
    const pelis = Nucleo.datos.peliculas();
    const id = String(x.i), serie = x.m === "s";
    const porTmdb = pelis.find(q => String(q.tmdb_id || "").trim() === id && esSerie(q) === serie);
    if (porTmdb) return porTmdb;
    const titulos = [N(x.t), N(x.o)].filter(Boolean);
    return pelis.find(q => titulos.includes(N(q.titulo)) &&
      (!x.a || !Number(q["año"]) || Math.abs(Number(q["año"]) - Number(x.a)) <= 1)) || null;
  }

  function filaDe(nombre, info) {
    if (!porId) return null;
    return (info && info.id && porId.get(String(info.id))) || porNombre.get(N(nombre)) || null;
  }

  function html(nombre, info) {
    const fila = filaDe(nombre, info);
    if (!fila) {
      if (fallo === "ahorro") return '<button type="button" class="pildora af-cargar" data-af-cargar>Ver qué te falta de su filmografía</button>';
      if (fallo === "sin-conexion") return '<p class="meta af-nota">Sin conexión: lo que te falta de su filmografía se ve cuando vuelvas a tener internet.</p>';
      if (fallo === "sin-pestana") return '<p class="meta af-nota">Cuando Datos.gs (en Apps Script) llene la pestaña «actores», aquí verás qué te falta de su filmografía.</p>';
      if (fallo === "error") return '<p class="meta af-nota">No pude leer su filmografía de tu hoja. Inténtalo más tarde.</p>';
      return "";   // Datos.gs solo guarda a quien sale en 2 o más de tus títulos, o protagoniza alguno
    }
    const lista = fila.filmografia.filter(x => x && x.i && x.t);
    if (!lista.length) return "";
    const faltan = lista.filter(x => !enCatalogo(x));
    const tienes = lista.length - faltan.length;
    const ahorro = datosLimitados();
    let h = '<h4 class="actor-films-titulo">Te falta de su filmografía</h4>' +
      '<p class="meta af-resumen">De sus ' + plural(lista.length, "título más conocido", "títulos más conocidos") + ', tienes ' + tienes + '.</p>';
    if (!faltan.length) return h + '<p class="af-completo">¡Ya los tienes todos!</p>';
    h += '<div class="actor-films af-faltan">' + faltan.map(x => {
      const tipo = x.m === "s" ? "Serie" : "Película";
      const nombreT = x.t + (x.a ? " (" + x.a + ")" : "");
      const img = x.p && !ahorro
        ? '<img class="actor-film-poster" src="' + esc(poster(x.p)) + '" alt="" loading="lazy" decoding="async">'
        : '<span class="actor-film-poster sinportada-mini" aria-hidden="true">' + (x.m === "s" ? "📺" : "🎬") + '</span>';
      return '<div class="af-item">' + img +
        '<b>' + esc(x.t) + '</b><span class="meta">' + esc([x.a, tipo].filter(Boolean).join(" · ")) + '</span>' +
        '<button type="button" class="af-agregar" data-af-agregar="' + esc(x.m + ":" + x.i) + '" data-af-nombre="' + esc(nombreT) + '"' +
          ' aria-label="Agregar «' + esc(nombreT) + '» a tu catálogo">＋ Agregar</button></div>';
    }).join("") + '</div>';
    return h;
  }

  // app-01b deja el lugar (#actorFilmografia) al abrir la ficha de un actor
  function pintar(nombre, info, aunConAhorro) {
    const cont = document.getElementById("actorFilmografia");
    if (!cont) return;
    cont.dataset.afActor = nombre;
    const dibujar = () => {
      if (!cont.isConnected || cont.dataset.afActor !== nombre) return;   // ya abriste otro actor
      cont.innerHTML = html(nombre, info);
    };
    if (porId) { dibujar(); return; }
    if (!datosLimitados() || aunConAhorro) cont.innerHTML = '<p class="meta af-nota" role="status">Buscando su filmografía…</p>';
    cargar(aunConAhorro).then(dibujar);
  }

  /* ---------- Tus actores favoritos ---------- */
  function favoritos(max) {
    const marcas = Nucleo.datos.marcas();
    const est = p => Number((marcas[p.titulo] || {}).estrellas) || 0;
    const todas = Nucleo.datos.peliculas().map(est).filter(Boolean);
    if (todas.length < MINIMO) return [];
    const media = todas.reduce((a, b) => a + b, 0) / todas.length;
    return actoresAgrupados().map(([nombre, films]) => {
      const notas = films.map(est).filter(Boolean);
      if (notas.length < MINIMO) return null;
      const suma = notas.reduce((a, b) => a + b, 0);
      return { nombre: nombre, n: notas.length, promedio: suma / notas.length, puntaje: (PREVIA * media + suma) / (PREVIA + notas.length) };
    }).filter(Boolean)
      .sort((a, b) => (b.puntaje - a.puntaje) || (b.n - a.n) || a.nombre.localeCompare(b.nombre, "es"))
      .slice(0, max || 5);
  }

  // Va dentro de la tarjeta «Actores» (app-01b, renderActores); info = infoActores() ya leído
  function favoritosHtml(info) {
    const lista = favoritos(5);
    if (!lista.length) return "";
    info = info || {};
    return '<div class="af-favoritos"><h4 class="af-fav-titulo">Tus actores favoritos</h4>' +
      '<p class="meta af-fav-nota">Según tus estrellas; pesa más quien tiene varias calificadas.</p>' +
      '<ol class="af-fav-lista">' + lista.map((a, k) => {
        const foto = fotoDeActor(a.nombre, info[a.nombre]);
        return '<li><button type="button" class="af-fav" data-actor="' + esc(a.nombre) + '">' +
          '<span class="af-fav-pos" aria-hidden="true">' + (k + 1) + '</span>' +
          (foto ? '<img class="af-fav-foto" src="' + esc(foto) + '" alt="" loading="lazy" decoding="async">'
                : '<span class="af-fav-foto sin-foto" aria-hidden="true">' + esc(inicialesDe(a.nombre)) + '</span>') +
          '<span class="af-fav-texto"><b>' + esc(a.nombre) + '</b>' +
          '<span class="meta">' + a.promedio.toFixed(1) + '★ de promedio · ' + plural(a.n, "calificada", "calificadas") + '</span></span>' +
        '</button></li>';
      }).join("") + '</ol></div>';
  }

  /* ---------- Clics dentro de la ficha del actor ---------- */
  const cuerpo = document.getElementById("actorBody");
  if (cuerpo) cuerpo.addEventListener("click", e => {
    const agregar = e.target.closest("[data-af-agregar]");
    if (agregar) {
      if (agregar.getAttribute("aria-disabled") === "true") return;   // ya la agregaste
      const [m, id] = agregar.dataset.afAgregar.split(":");
      const cont = document.getElementById("actorFilmografia");
      if (window.Recibir && Recibir.abrir) {
        Recibir.abrir({ titulo: agregar.dataset.afNombre, enlace: "https://www.themoviedb.org/" + (m === "s" ? "tv" : "movie") + "/" + id,
          encabezado: cont && cont.dataset.afActor ? "De la filmografía de " + cont.dataset.afActor : "" });
      }
      return;
    }
    if (e.target.closest("[data-af-cargar]")) {
      const cont = document.getElementById("actorFilmografia");
      const nombre = cont && cont.dataset.afActor;
      if (nombre) pintar(nombre, infoActores()[nombre] || {}, true);
    }
  });

  // Al agregarla desde la hoja de app-35, su botón queda «✓ Agregada» (sigue enfocable: ahí vuelve el foco)
  if (window.Nucleo && Nucleo.on) Nucleo.on("catalogo:agregado", d => {
    const cont = document.getElementById("actorFilmografia");
    if (!d || !cont || !cont.isConnected) return;
    const clave = d.tmdb ? (d.tipo === "Serie" ? "s:" : "p:") + d.tmdb : "";
    cont.querySelectorAll("[data-af-agregar]").forEach(b => {
      const mismo = (clave && b.dataset.afAgregar === clave) || N(b.dataset.afNombre.replace(/\s*\(\d{4}\)$/, "")) === N(d.titulo);
      if (!mismo) return;
      b.setAttribute("aria-disabled", "true");
      b.classList.add("hecho");
      b.textContent = "✓ Agregada";
      b.setAttribute("aria-label", "«" + d.titulo + "» ya está en tu catálogo");
    });
  }, "actores-tmdb");

  window.ActoresTmdb = { cargar: cargar, pintar: pintar, favoritos: favoritos, favoritosHtml: favoritosHtml, enCatalogo: enCatalogo };
  if (window.Nucleo) Nucleo.registrar("actores-tmdb", { version: "1.0", emite: [], escucha: ["catalogo:agregado"] });
})();
