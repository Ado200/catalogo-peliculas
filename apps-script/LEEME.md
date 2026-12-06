# Apps Script del catálogo

Los dos archivos van en el **mismo proyecto de Apps Script**, el que ya tienes ligado a tu hoja. Comparten la llave `TMDB_TOKEN` de Propiedades del script; ninguna llave va en estos archivos.

| Archivo | Qué hace | Cuándo corre |
|---|---|---|
| `Código.gs` (aquí, `Codigo.gs`) | Completa los títulos nuevos: portada, sinopsis, reparto y tráiler. También responde el chat de Estela. | `completarTodo`, cada 10 minutos |
| `Datos.gs` (nuevo) | Llena fondo, logo, dónde verla, calificación de TMDB y clasificación. Revisa tus series (estado, próximo capítulo, temporadas nuevas) y guarda la filmografía de tus actores. | `ponerDatosAlDia`, cada hora |

## Instalar Datos.gs (una sola vez, unos 5 minutos)

1. Abre tu hoja del catálogo y entra a **Extensiones › Apps Script**.
2. Junto a «Archivos», toca **＋ › Secuencia de comandos** y ponle de nombre `Datos`.
3. Borra lo que trae el archivo nuevo. Copia **todo** `apps-script/Datos.gs` de este repositorio, pégalo y guarda (💾).
4. Arriba, elige la función **`probarDatos`** y toca **Ejecutar**.
   - La primera vez Google pide permiso: «Revisar permisos» › tu cuenta › «Configuración avanzada» › «Ir a… (no seguro)» › «Permitir». Es tu propio script.
   - En el registro debe decir `TMDB_TOKEN: sí está.` y mostrar una película de prueba. `probarDatos` no escribe nada en la hoja.
5. Elige **`crearDisparadoresDatos`** y toca **Ejecutar**. Desde ahora, `ponerDatosAlDia` corre sola cada hora. Si no hay nada pendiente, termina en segundos.
6. Opcional, para no esperar la primera hora: ejecuta **`ponerDatosAlDia`**. Trabaja hasta 4 minutos y medio; lo que falte lo sigue la siguiente vuelta. La primera vez puede tardar unas horas en terminar todo, sobre todo los capítulos de las series.

## Qué cambia en tu hoja

- **Hoja principal:** al final aparecen las columnas `fondo`, `logo`, `donde_ver`, `donde_ver_link`, `calificacion_tmdb`, `clasificacion`, `etiquetas` (las palabras clave de TMDB, en inglés; la app las usa para saber el tono de cada título) y `tmdb_revision` (la fecha en que se revisó cada fila).
- **Pestaña `series`:** se suman `estado_serie`, `proximo_episodio`, `proximo_episodio_info`, `ultimo_episodio`, `ultimo_episodio_info` y `revisada`.
- **Pestaña `episodios`:** se cargan los capítulos que falten, con su fecha de estreno, también los de temporadas nuevas.
- **Pestaña nueva `actores`:** la filmografía más conocida de cada actor que sale en 2 o más de tus títulos (o que protagoniza alguno).

## Reglas que respeta

- Una fila con `a mano` en `tmdb_revision` no se toca nunca.
- `fondo`, `logo` y `clasificacion` solo se llenan si están vacíos: lo que cambies a mano se queda.
- Si una fila ya tenía dónde verla o calificación escritas por ti, solo se llena lo vacío y queda `a mano`.
- `donde_ver`, `donde_ver_link` y `calificacion_tmdb` se actualizan cada 30 días. Las filmografías, cada 60.
- Las series se revisan una vez al día. Una serie con `revisar: …` en `estado_carga` espera a que tú decidas.
- No bloquea el proyecto mientras trabaja: Estela sigue respondiendo.

## Series: qué ya no hace falta

- Ya no necesitas ejecutar `cargarEpisodios`, ni volver a ejecutar `cargarSeries` para las que quedaron «no encontrada»: `Datos.gs` lo hace solo.
- Para sumar una serie nueva sigue igual: agrégala a `SERIES_CATALOGO` en `Código.gs` y ejecuta `cargarSeries`. En la siguiente hora, `Datos.gs` carga sus capítulos y la mantiene al día.

## Otras funciones de Datos.gs

| Función | Para qué |
|---|---|
| `completarDatosTmdb` | Solo la hoja principal |
| `revisarSeries` | Solo las series y sus capítulos |
| `completarFilmografias` | Solo la pestaña `actores` |
| `quitarDisparadoresDatos` | Apaga la vuelta de cada hora |

Si algo sale mal, el registro de cada ejecución (**Ejecuciones**, a la izquierda en Apps Script) dice qué hizo y qué quedó pendiente.
