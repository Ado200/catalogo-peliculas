/* ===== Tono · módulo app-38 =====
   El ánimo de cada título por su tono, no solo por su género. Lee la sinopsis, los géneros,
   los temas y, si tu hoja las tiene, las etiquetas de TMDB (columna «etiquetas», la llena
   Datos.gs), y calcula seis rasgos de 0 a 1: divertida, intensa, oscura, emotiva, tierna y
   para pensar. Con eso, cada ánimo («Tranquilo», «Quiero reír»…) tiene una medida de
   encaje en vez de una lista fija de géneros: «Parásitos» es comedia, pero también oscura,
   y ya no sale primero en «Quiero reír». Lo usan el Oráculo y el orden del catálogo por
   ánimo. Todo es local. ===== */
(function () {
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // Para cada rasgo: el peso de cada género y las raíces de palabras que lo delatan,
  // en español (sinopsis y temas) y en inglés (las etiquetas de TMDB vienen en inglés)
  const RASGOS = {
    divertida: {
      generos: { comedia: 1.5, animacion: .35, familia: .35, kids: .3, musica: .2, romance: .2, reality: .3 },
      palabras: "divertid|hilarant|comic|comedia|risa|reir|carcajad|disparat|enredo|absurd|parodia|satira|excentric|torpe|travesur|desastros|caotic|alocad|gracios|ocurrent|extravagant|desmadre|bromas?|payas|" +
        "comedy|satire|parody|slapstick|spoof|farce|buddy|feel-good|mockumentary|sitcom"
    },
    intensa: {
      generos: { accion: 1.4, action: 1.2, aventura: .8, adventure: .8, belica: .8, guerra: .7, war: .7, thriller: .55, suspense: .55, western: .5, "ciencia ficcion": .35, "sci-fi": .35, crimen: .25 },
      palabras: "persecuc|batalla|luch|pelea|combat|explos|mision|rescat|escap|huir|huida|enfrent|guerra|vengar|venganza|ataque|invasion|amenaza|sobreviv|superviven|contrarreloj|atraco|asalto|fuga|ejercito|soldad|rebelion|villano|superheroe|espia|mercenari|gladiador|arena|imperio|" +
        "action|chase|explosion|heist|fight|martial arts|superhero|survival|revenge|battle|assassin|shootout|spy|race against time|war"
    },
    oscura: {
      generos: { terror: 1.6, crimen: .7, thriller: .6, suspense: .6, misterio: .3, belica: .3, guerra: .3, war: .3 },
      palabras: "asesin|crimen|criminal|muert|morir|matar|cadaver|sangr|violen|secuestr|tortur|obsesi|pesadilla|demon|diablo|maldic|posesion|poseid|fantasma|siniestr|oscur|terror|horror|psicopat|perturb|culto|secta|vampir|monstruo|acos|abuso|adiccion|droga|narco|carcel|prision|traicion|paranoi|locura|desaparec|" +
        "murder|serial killer|dark|violence|gore|psychological|drugs?|kidnapping|demon|haunted|possession|cult|vampire|torture|obsession|noir|slasher|supernatural|dystopia"
    },
    emotiva: {
      generos: { drama: 1, soap: .6, romance: .4, historia: .25, musica: .2, guerra: .2 },
      palabras: "perdida|duelo|luto|enfermedad|cancer|terminal|solitari|soledad|recuerd|nostalgi|despedid|adios|tragedi|tragic|separa|divorci|llant|dolor|sufri|sacrifici|esperanza|redencion|reencuentr|perdon|superar|abandon|huerfan|injustic|migra|exilio|desamor|corazon roto|anos despues|" +
        "grief|loss|tragedy|terminal illness|cancer|loneliness|melancholy|tearjerker|nostalgia|divorce|redemption|sacrifice|heartbreak|unrequited love|death of"
    },
    tierna: {
      generos: { familia: 1.2, animacion: 1, kids: 1, romance: .55, musica: .35, fantasia: .3, fantasy: .3, documental: .25 },
      palabras: "amistad|amig|famili|hogar|pueblo|verano|navidad|naturaleza|bosque|cocin|chef|comida|jardin|mascota|perro|gato|animal|abuel|infancia|crecer|suen[ao]|sonar|magi|encanto|ternura|tierno|dulce|calidez|calid[ao]|felicidad|alegria|rutina|belleza|cantar|bailar|enamor|" +
        "friendship|family|heartwarming|small town|cooking|nature|slice of life|animals?|dog|cat|christmas|holiday|coming of age|kindness|childhood|food|gentle|feel-good"
    },
    pensar: {
      generos: { misterio: 1, documental: 1, historia: .8, "ciencia ficcion": .8, "sci-fi": .8, politics: .8, crimen: .25, drama: .2 },
      palabras: "misterio|enigma|investig|detective|conspira|verdad|secreto|identidad|realidad|dilema|moral|etica|existenc|filosof|viajes? en el tiempo|linea temporal|memoria|conciencia|mente|inteligencia artificial|sociedad|sistema|politic|clases? social|desigualdad|juicio|justicia|ciencia|cientific|universo|espacio|multiverso|paradoj|teoria|hechos reales|biografi|experimento|" +
        "philosophy|mind-bending|twist ending|artificial intelligence|time travel|investigation|conspiracy|based on true story|biography|social commentary|existential|memory|identity|class differences|politics|courtroom|science|space|multiverse|nonlinear"
    }
  };
  const NOMBRES = Object.keys(RASGOS);
  const REGEX = {};
  NOMBRES.forEach(n => { REGEX[n] = new RegExp("\\b(?:" + RASGOS[n].palabras + ")", "g"); });

  // Cómo se nombra cada rasgo en una frase («Va con tu ánimo: tierna y divertida»)
  const ADJETIVO = { divertida: "divertida", intensa: "intensa", oscura: "oscura", emotiva: "emotiva", tierna: "tierna", pensar: "para pensar" };

  // Cada ánimo, como mezcla de rasgos (lo que suma y lo que resta)
  const MEZCLAS = {
    tranquilo: { tierna: 1, divertida: .35, emotiva: .1, intensa: -.55, oscura: -.75 },
    emocionado: { intensa: 1, oscura: .2, pensar: .1, tierna: -.25 },
    reir: { divertida: 1.1, tierna: .1, oscura: -.55, emotiva: -.25 },
    melancolico: { emotiva: 1, pensar: .2, tierna: .1, divertida: -.35, intensa: -.2, oscura: -.5 },
    pensar: { pensar: 1, oscura: .1, emotiva: .1, divertida: -.3, intensa: -.1 },
    // No sale como botón: Estela lo usa cuando le cuentas que estás triste (algo que abrace, no que duela)
    consuelo: { tierna: .7, divertida: .6, oscura: -.8, emotiva: -.3, intensa: -.3 }
  };

  const cache = new WeakMap();

  // Los seis rasgos del título, de 0 a 1
  function rasgos(p) {
    if (!p || typeof p !== "object") return null;
    const llave = (p.genero || "") + "|" + (p.sinopsis || "") + "|" + (p.temas || "") + "|" + (p.etiquetas || "");
    const guardado = cache.get(p);
    if (guardado && guardado.llave === llave) return guardado.r;
    const generos = norm(p.genero).split(",").map(g => g.trim()).filter(Boolean);
    const texto = norm([p.sinopsis, String(p.temas || "").replace(/;/g, ","), p.etiquetas].filter(Boolean).join(" . "));
    const r = {};
    NOMBRES.forEach(n => {
      let v = 0;
      const pesos = RASGOS[n].generos;
      generos.forEach(g => { Object.keys(pesos).forEach(k => { if (g.includes(k)) v += pesos[k]; }); });
      const hits = texto.match(REGEX[n]);
      if (hits) v += Math.min(4, hits.length) * .45;
      r[n] = 1 - Math.exp(-v / 1.4);
    });
    // En una película familiar o animada, «muertos» o «monstruo» no la vuelven oscura (Coco),
    // y una historia oscura no es tierna aunque hable de familia (El legado del diablo)
    if (generos.some(g => /familia|animacion|kids/.test(g))) r.oscura *= .45;
    r.tierna *= 1 - r.oscura * .6;
    NOMBRES.forEach(n => { r[n] = Math.round(r[n] * 100) / 100; });
    cache.set(p, { llave, r });
    return r;
  }

  // Qué tan bien va el título con un ánimo (0 a 1)
  function encaje(p, animo) {
    const m = MEZCLAS[animo], r = rasgos(p);
    if (!m || !r) return 0;
    let v = 0;
    Object.keys(m).forEach(k => { v += (r[k] || 0) * m[k]; });
    return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
  }

  // Los dos rasgos más fuertes, en palabras: «tierna y divertida»
  function describir(p, animo) {
    const r = rasgos(p);
    if (!r) return "";
    let orden = NOMBRES.filter(n => r[n] >= .4).sort((a, b) => r[b] - r[a]);
    // Si hay ánimo, primero los rasgos que suman a ese ánimo
    const m = animo && MEZCLAS[animo];
    if (m) orden = orden.filter(n => (m[n] || 0) > 0).concat(orden.filter(n => !((m[n] || 0) > 0)));
    // «Para pensar» suena mejor al final: «emotiva y para pensar»
    const dos = orden.slice(0, 2).sort((a, b) => (a === "pensar") - (b === "pensar")).map(n => ADJETIVO[n]);
    return dos.length === 2 ? dos[0] + " y " + dos[1] : dos[0] || "";
  }

  window.Tono = { rasgos, encaje, describir };
  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("tono", { version: "1.0", emite: [], escucha: [] });
})();
