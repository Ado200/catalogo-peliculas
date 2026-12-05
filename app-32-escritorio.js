/* ===== Fase 2 · Módulo «escritorio»: la app en computadora =====
   En pantallas de 1100 px o más, estilos-escritorio.css convierte la barra inferior en una barra
   lateral, ensancha el contenido, pone Inicio en dos columnas y abre la ficha como panel lateral.
   Aquí solo se agrega la marca de la barra lateral y el tamaño de los pósters de la cuadrícula
   (el botón de columnas pasa de 3 a 4 en el teléfono; aquí, de 6 a 8 pósters por fila en una pantalla de 1440 px). ===== */
(function () {
  const tabbar = document.getElementById("tabbar");
  if (!tabbar) return;

  // Marca arriba de la barra lateral (en el teléfono no se ve)
  if (!tabbar.querySelector(".lado-marca")) {
    const marca = document.createElement("div");
    marca.className = "lado-marca";
    marca.setAttribute("aria-hidden", "true");
    marca.innerHTML = '<img src="icon.svg" alt="" width="34" height="34"><span>Mi catálogo</span>';
    tabbar.insertBefore(marca, tabbar.firstChild);
  }

  function celda() {
    let cuatro = false;
    try { cuatro = localStorage.getItem("columnas_rejilla") === "4"; } catch (e) {}
    document.documentElement.style.setProperty("--celda-escritorio", cuatro ? "128px" : "160px");
  }
  celda();
  // app-24 cambia el ajuste al tocar el botón de columnas: se lee después de su cambio
  document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest("#btnColumnas")) setTimeout(celda, 0);
  });

  if (window.Nucleo && Nucleo.registrar) Nucleo.registrar("escritorio", { version: "1.0", emite: [], escucha: [] });
})();
