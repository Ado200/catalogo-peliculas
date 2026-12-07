/* ===== Fase 6 · Módulo «novedades» (registro de cambios dentro de la app) =====
   Lista de cambios por fase, lo más reciente primero. Se abre desde Yo → Novedades.
   Al haber novedades que no has visto, avisa una sola vez en el dispositivo.
   Para añadir una entrega nueva: agrega un objeto al principio de NOVEDADES, con un id nuevo. ===== */
(function () {
  const NOVEDADES = [
    { id: "ver-pantalla-completa", titulo: "«Ver película» en pantalla completa", items: [
      "Al tocar «Ver película», la película se abre directo en pantalla completa; en el celular se pone de lado.",
      "Si sales de la pantalla completa, el botón de arriba en la sala la vuelve a poner. En iPhone el navegador no lo permite y se ve en la sala."
    ] },
    { id: "fase-5-juntos", titulo: "Juntos: elijan, inviten y escríbanse", items: [
      "Nuevo «Juntos», en Configuración › Con alguien. Lo que creas se manda con un enlace por WhatsApp o donde quieras; la otra persona no necesita cuenta ni la app.",
      "Elegir juntos: cada quien desliza en su teléfono, sí o no. Nadie ve los votos del otro; si las dos dicen que sí a la misma: ¡Match!, en las dos pantallas.",
      "«¿Vienes?»: invita a ver una película un día y hora. Te contestan sí, tal vez o no, y les puede llegar un aviso 3 horas antes.",
      "Listas compartidas: una lista que todos llenan y marcan como vista, y se actualiza sola.",
      "Carta a un amigo: con la película, y solo se abre el día que elijas. Antes, solo ve el sobre cerrado.",
      "En el Buzón, tus cartas para ti mismo pueden avisarte con una notificación el día que se abren. El texto no sale de tu teléfono.",
      "También desde la ficha («Invitar: ¿Vienes?» y «Carta a un amigo») y desde el Oráculo («Elegir con alguien»)."
    ] },
    { id: "sala-ajustar-pantalla", titulo: "En la sala, solo la película", items: [
      "«Ajustar pantalla» en la sala: mueve los bordes del recuadro hasta que solo quede el reproductor, y la barra de arriba y el menú del sitio dejan de verse.",
      "Lo haces una vez: la app lo recuerda para ese sitio (uno para el celular y otro para la computadora) y lo aplica sola cada vez que das «Ver película».",
      "En el celular, la pantalla toma la forma del video, sin franjas negras."
    ] },
    { id: "oraculo-juegos-mapa", titulo: "Torneo de 8, maratón de verdad y tu mapa del mundo", items: [
      "Tu Hoy cambia con la hora: de día te ayuda a planear la noche (apártala y agrégala a tu calendario), de noche te da tu función y a la mañana siguiente te pregunta qué te pareció, con estrellas.",
      "Estela resume tu día en una frase: el clima, tus planes con alguien, el estreno de tu saga o cómo va tu maratón.",
      "El Oráculo hace un torneo de 8, como un Mundial: cuartos, semifinales y final. «Atrás» deshace el último partido y la ganadora dice a quién le ganó.",
      "Maratón de verdad: respeta el orden de cada saga, pone descansos y una pausa para cenar, te dice a qué hora termina cada película y lo agregas a tu calendario. Al terminar una, la sala te ofrece la siguiente.",
      "El ánimo entiende el tono de cada película: «Quiero reír» trae lo divertido de verdad, y la ficha te dice si es tierna, intensa o para pensar.",
      "Clasificar es un juego: desliza a la derecha para pendientes, a la izquierda para descartar y hacia arriba para verla con alguien. Vibra al decidir, lleva tu racha y celebra tu récord.",
      "Mapa de viaje con un mapa del mundo de verdad: tus países se pintan según lo que viste. Tu Pasaporte de cine también muestra tu mapa.",
      "Con el tema claro, todo es claro: el Oráculo, Tu Hoy y tu memoria de cine ya no se quedan oscuros."
    ] },
    { id: "ver-pelicula", titulo: "«Ver película» ahora sí pone la película", items: [
      "Un solo botón, «Ver película», igual en la ficha, en Tu Hoy y en el Oráculo: abre la sala con tu película puesta y te dice a qué hora termina.",
      "Toca «×» para volver a la app: la película sigue en una barra abajo. Tócala para regresar donde ibas.",
      "Pantalla completa arriba, o pon el celular de lado. Si la página trae un menú a la izquierda, «Recortar orilla» lo esconde; si no se ve, «Abrir aparte».",
      "Al terminar, «Terminé» la marca como vista. Si la estabas volviendo a ver, guarda la fecha en tu diario.",
      "Ya no están «Empezar función» ni «Modo cine»: el tráiler sigue en su sección de la ficha."
    ] },
    { id: "fase-4-datos", titulo: "Tus series al día y lo que te falta de tus actores", items: [
      "Series (📺): cada una dice cuándo sale su próximo capítulo o su temporada nueva, y lo que aún no sale ya no cuenta como pendiente.",
      "«Sigues viendo»: arriba van las series que estás viendo, con lo nuevo de cada una. El día que sale un capítulo o una temporada te avisa en Inicio y en tu teléfono. Si no quieres avisos de una serie, apaga «Avísame de capítulos nuevos» en su ficha.",
      "En la ficha de un actor: qué te falta de su filmografía, con «＋ Agregar» para sumarlo a tu catálogo.",
      "Tus actores favoritos: en Películas › Actores, ordenados por tus estrellas.",
      "Más títulos con fondo, logo, dónde verla, calificación de TMDB y clasificación: se llenan solos desde TMDB.",
      "Correcciones: lo que marcas al agregar un título ya no se pierde al volver a abrir la app, Estela ya no tapa la ficha de un actor y las series solo para adultos (TV-MA) ya no salen «En familia»."
    ] },
    { id: "fase-7-plataforma", titulo: "Más rápida, avisos en tu teléfono y agrega desde cualquier app", items: [
      "La app abre más rápido: se descarga en dos archivos y las gráficas llegan solo cuando abres Estadísticas.",
      "Agregar desde cualquier app: en Android, comparte una película desde IMDb, Netflix o YouTube y elige la app del catálogo. Si ya la tienes, te lo dice; si no, la agregas a tu hoja con un toque.",
      "También desde el menú: «➕ Agregar película o serie».",
      "Avisos en el teléfono (en Ajustes): tus planes con alguien, los estrenos de tu catálogo y tu racha de trivia, aunque la app esté cerrada. Funciona en Chrome o Edge con la app instalada.",
      "Correcciones: la franja «Sin conexión» ya no tapa el botón del menú, el menú ya no se sale de la pantalla y los estrenos en cines de tus pendientes ya aparecen en Avisos."
    ] },
    { id: "fase-6-memoria", titulo: "Tu año en cine, tu diario visual y juegos con tu catálogo", items: [
      "Tu año en cine: tus historias del año (tus números, tu mes, la que más te movió y tu personalidad de cine) y una imagen para compartir. En diciembre te avisa cuando está lista.",
      "Diario visual: un calendario con los pósters de lo que viste, tu año en colores y tus notas.",
      "Logros: 20 medallas de bronce, plata y oro, con lo que te falta para cada una.",
      "Retos hechos para ti: cada mes, tres retos que salen de lo que ves (y de lo que no).",
      "Trivia del día sobre tu propio catálogo, con racha de días seguidos.",
      "Seis grados: cómo se conectan dos títulos a través de su reparto y su dirección.",
      "Todo está en Inicio, en «Tu memoria de cine». Logros, retos y trivia se apagan con «Juegos» en Ajustes."
    ] },
    { id: "fase-2-cine", titulo: "Modo Función, tema de la película y la app en computadora", items: [
      "Modo Función: al tocar «Empezar», la pantalla se oscurece con la luz del póster y te dice a qué hora termina.",
      "Inicio muestra la función en curso. Al terminar, te pregunta si la terminaste y Estela te pregunta qué te pareció.",
      "Tema de la película: la app toma el color del póster de lo que vas a ver. Se apaga en Ajustes.",
      "En computadora: barra lateral, Inicio en dos columnas, más pósters por fila y la ficha en un panel a la derecha.",
      "Corrección: el botón de configuración ya abre su ventana también desde Inicio."
    ] },
    { id: "cerebro", titulo: "Cerebro de gustos, tu ADN cinéfilo y Estela crítica", items: [
      "Las recomendaciones aprenden de ti: cada calificación cuenta respecto a tu promedio, y lo que descartas también enseña.",
      "Cada pendiente muestra cuánto coincide contigo y por qué: «77 % para ti: dirige Denis Villeneuve».",
      "Tu ADN cinéfilo: un radar de tus gustos que cambia mes a mes, con tus rasgos y tres pendientes que van contigo.",
      "Estela crítica: tres preguntas y Estela escribe tu reseña; tú la cambias si quieres."
    ] },
    { id: "tu-hoy-oraculo", titulo: "Tu Hoy, el Oráculo y la ficha de cine", items: [
      "Inicio abre con «Tu Hoy»: tu resumen de la semana, una sola propuesta para hoy con su porqué y una bandeja con todos tus avisos.",
      "El Oráculo: tres preguntas (tiempo, compañía y ánimo) y tres opciones con su porcentaje y sus razones. También hay Duelo y Torneo de 4.",
      "Para esta noche, ¿Cómo te sientes?, Sorpréndeme, Al azar, Noche temática y Duelo ahora abren el Oráculo.",
      "Ficha nueva: portada con los colores del póster, barra fija para marcar, dónde verla y tu historia con cada película.",
      "Los enlaces para compartir muestran una imagen completa con el póster, los datos y la calificación.",
      "Correcciones: fechas legibles, días guardados con tu hora local y el modo oscuro ya no tarda en aparecer."
    ] },
    { id: "fase-5", titulo: "Ecosistema", items: [
      "Calendario: los planes se sincronizan con Google Calendar en los dos sentidos (opcional, desde Yo).",
      "Enlaces directos: ?accion=noche abre «Elegir para esta noche»; ?accion=planes abre Planes.",
      "Importación de tu historial de Letterboxd (CSV) y Trakt (JSON).",
      "Compartir una recomendación con su razón (con la hoja del teléfono o copiada)."
    ] },
    { id: "fase-4", titulo: "Inteligencia y adaptación", items: [
      "«Otra» recuerda lo que rechazaste: en Ahora y en Cena, durante 7 días.",
      "«No me interesa» por director, género o actor, con lista para volver a mostrarlos."
    ] },
    { id: "fase-3", titulo: "Reglas automáticas", items: [
      "Reglas que avisan cuando pasa algo (por ejemplo, un viernes por la tarde).",
      "Puedes apagar cada regla, y exportar su estado a un archivo."
    ] },
    { id: "fase-2", titulo: "Navegación nueva", items: [
      "Barra de cinco secciones: Inicio, Películas, Planes, Vistas y Yo.",
      "Pendientes se llama ahora Planes. Yo reúne estadísticas, ajustes, diagnóstico, respaldo y guía."
    ] },
    { id: "fase-1", titulo: "Diseño y accesibilidad", items: [
      "Alto contraste y tamaño del texto, desde Ajustes.",
      "El alto contraste tiene prioridad sobre el modo premiere."
    ] },
    { id: "fase-0", titulo: "Base modular", items: [
      "La app está organizada en módulos, con interruptores en Ajustes para tema, búsqueda, curiosidades y más."
    ] }
  ];

  const CLAVE_VISTA = "novedades_vista";
  const ultima = () => NOVEDADES[0].id;
  const vista = () => { try { return localStorage.getItem(CLAVE_VISTA); } catch (e) { return null; } };
  const marcarVista = () => { try { localStorage.setItem(CLAVE_VISTA, ultima()); } catch (e) {} };

  function abrir() {
    const cuerpo = NOVEDADES.map(n =>
      '<h4>' + esc(n.titulo) + '</h4><ul class="reglas-lista">' +
      n.items.map(i => '<li>' + esc(i) + '</li>').join("") + '</ul>'
    ).join("");
    abrirVentanaSimple("novedades", "Novedades", cuerpo);
    marcarVista();
  }

  // Aviso único al abrir la app, si hay novedades que no has visto
  function avisarSiHayNovedades() {
    if (!document.body.classList.contains("con-sesion")) return;
    if (vista() === ultima()) return;
    if (typeof avisar === "function") avisar("Hay novedades en la app: abre Yo → Novedades.");
    try { localStorage.setItem(CLAVE_VISTA, ultima()); } catch (e) {}
  }

  if (window.Nucleo) {
    Nucleo.novedades = { abrir: abrir, lista: () => NOVEDADES.slice(), ultima: ultima };
    Nucleo.registrar("novedades", { version: "1.0", emite: [], escucha: [] });
  }
  setTimeout(avisarSiHayNovedades, 6000);
})();
