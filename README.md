# TwinePlus · edición visual para libro-juegos

Una versión personal de [Twine 2](https://twinery.org) (la herramienta de código abierto de Chris Klimas para crear historias interactivas), pensada para quien quiere **escribir ficción interactiva y libro-juegos sin tener que programar**, pero sin renunciar a la potencia de Twine cuando se necesita.

Es un *fork* de [klembot/twinejs](https://github.com/klembot/twinejs) (v2.12.1) y se publica bajo la misma licencia, GPL-3.0. Todo el trabajo se encuentra en la rama `editor-visual`.

> **Estado:** proyecto en desarrollo activo y de uso personal. Funciona, pero no es una versión oficial de Twine y puede cambiar sin previo aviso. Haz copias de seguridad de tus historias (Biblioteca → Archivar).

## Qué aporta esta versión

### Editor visual (WYSIWYG)
- Escribes viendo el resultado final: negritas, cursivas, títulos, separadores, enlaces e imágenes se muestran formateados, no como código.
- Barra de herramientas con botones para los elementos habituales y acceso al **código** cuando quieras controlarlo.
- Los enlaces entre pasajes se editan con un selector, sin memorizar la sintaxis.
- Funciona con los formatos de historia habituales (Harlowe, SugarCube, Chapbook, Snowman).

### Plantillas
- Plantillas reutilizables para insertar estructuras repetidas en los pasajes.

### Importación de ePub
- Convierte un libro en formato ePub en una historia de Twine (pasajes y enlaces), como punto de partida para adaptar libro-juegos existentes.
- **Reparto de puntos:** el autor define un total (p. ej. 9) y los atributos que lo comparten, con un mínimo opcional por atributo. Al crear el personaje, el jugador ve avisos en directo («te faltan 2», «te pasas en 1») y no puede empezar hasta que cuadre.
- Busca reglas en las primeras páginas (atributos con valor inicial o dados, puntos a repartir, equipo inicial) y las muestra en una pantalla de revisión: el autor marca y corrige lo que quiera aplicar; nada se crea sin su permiso. Las reglas de dados que no se pueden convertir solas se listan como referencia.

### Imágenes
- Adjuntar imágenes (se reducen y se incrustan en la historia) o enlazarlas desde una dirección web.

### Persistencia más robusta
- Las historias se guardan en IndexedDB, que admite mucho más contenido que `localStorage`, necesario cuando hay imágenes y sonidos incrustados.

### Sonido
Sistema de sonido independiente del formato de historia:
- **Biblioteca de sonidos** (botón *Sonidos*): adjunta archivos o enlaza audios, ajusta el volumen de cada uno y organízalos en **grupos** plegables (*Música* y *Efectos* de serie; puedes crear otros, por ejemplo *Diálogos*).
- **Cuatro funciones por pasaje:** música de fondo (continúa entre pasajes), música de evento (pausa la de fondo mientras se muestra), efecto puntual y parar la música. Los fundidos se ajustan por inserción.
- **Para el lector:** botón 🔊 con control de volumen separado para música y efectos, y silenciar. Respeta el bloqueo de autoplay de los navegadores.
- En el editor, los sonidos aparecen como etiquetas que se pueden quitar con ×, y las tarjetas de pasaje muestran un icono para localizar fácilmente dónde hay sonido.

### Objetos y mapas (Nivel 1 de las mecánicas de libro-juego)
- **Biblioteca de objetos** (botón *Objetos*): objetos y mapas con descripción e imagen, organizados en grupos (Equipo, Armas, Tesoros…).
- **En los pasajes:** el lector *obtiene* o *pierde* un objeto (una sola vez, aunque repita el pasaje), y se puede **mostrar un texto o una opción solo si el lector tiene —o no tiene— cierto objeto**. Lo bloqueado se oculta, o se muestra apagado si lo prefieres.
- **Mochila para el lector:** botón con el inventario por grupos y visor de mapas; avisos al obtener o perder objetos.
- Cada objeto se define **una sola vez** y se reutiliza en todos los pasajes; renombrarlo actualiza todos los usos.

### Hoja de personaje y dados (Nivel 2)
- **Ficha de personaje** (botón *Ficha*): define atributos con una fórmula de valor inicial (`1d6+6`, `2d6+12` o un número fijo) y un tope opcional (no superar el valor inicial). Incluye el preset de «Aventura sin fin» (Destreza, Resistencia, Suerte).
- **Ficha en blanco que rellena el lector:** al empezar la historia aparece la pantalla «Crea tu personaje»: el lector escribe su nombre y, para cada atributo, pulsa «🎲 Tirar» las veces que quiera (se confía en su honestidad, como en el papel) o escribe el valor a mano. El autor puede desactivar esta pantalla en el diálogo de la ficha y entonces los atributos se tiran solos.
- El atributo actual y el inicial se muestran en la **Hoja de Aventura** (botón 📋), con el diseño que haya hecho el autor. El texto puede incluir el nombre del personaje con la opción «Nombre del personaje» del botón *Ficha*.
- **En los pasajes:** cambiar un atributo (`-2`, `+1`, `-1d6`; una sola vez), **pruebas de atributo** (el lector pulsa, tira los dados y ve el texto de éxito o de fallo; opcionalmente resta 1 al atributo, como en las pruebas de Suerte) y **tiradas de dados** sueltas.
- El resultado de cada prueba o tirada se recuerda si el lector vuelve al pasaje, y lo que está dentro de un resultado que no ocurrió (un objeto, un cambio) no tiene efecto.

### Diseñador de fichas de personaje
El autor diseña la ficha que necesita su juego, con el aspecto de las hojas de aventura clásicas, en la pestaña **«Diseño de la ficha»** del diálogo *Ficha*:
- **Bloques** que se ordenan, se anchan o estrechan en una rejilla de 12 columnas (en móvil se apilan): cabecera con título e imagen, campos de texto (nombre, identidad secreta…), atributos (en caja o en línea), contadores (casillas o barra), casillas marcables (misiones 1–10, provisiones), listas de objetos filtradas por grupo (equipo, armas, tesoros…), notas, imágenes y texto fijo.
- **Aspecto:** colores principal, de fondo y de texto, estilo de borde (caja, doble, sombra, marco, ninguno) y familia de letra (clásica, cómic, máquina de escribir, limpia), con **vista previa** en directo, al crear y jugando.
- **Cuatro plantillas** de partida con decoración propia: fantasía clásica, superhéroes, ciencia ficción y rol moderno. Al aplicarlas se crean los atributos que necesitan.
- La misma ficha se usa en la **pantalla de creación** (el lector escribe su nombre y rellena los atributos, tirando los dados o escribiendo el valor) y en el **panel de juego** (valores vivos, casillas y notas que el lector puede marcar y escribir, y los objetos que lleva). Los atributos numéricos solo cambian por lo que ocurre en la historia.

### Condiciones avanzadas (Nivel 3, primera parte)
- **Botón «Condición»** en el editor: muestra el texto o la opción seleccionados **solo si se cumple** lo que elijas, combinando **objetos y atributos**: «tiene el objeto», «NO tiene el objeto», «atributo ≥ / ≤ / = / ≠ valor», unidos con *todas* (y) o *alguna* (o). Se pueden ocultar o mostrar apagados.
- Para usuarios avanzados, la condición puede escribirse a mano: `'Llave' y 'Magia' ≥ 8`, `no 'Espada' o 'Suerte' ≤ 0` (también se aceptan `&&`, `||`, `!`, `>=`, `<=`, que se convierten solos).
- Las condiciones se reevalúan al cambiar un atributo o la mochila; renombrar un objeto o atributo las actualiza, y el editor avisa (⚠) si se refieren a algo que ya no existe.

### En preparación
Un bloque de combate listo para usar y sugerencias guiadas al importar un ePub para convertir progresivamente un libro-juego (siempre con revisión del autor, nunca de forma automática).

## Cómo funciona (y por qué es compatible con varios formatos)

Las mecánicas (sonido, objetos…) **no dependen del formato de historia**: se guardan en el *JavaScript de la historia* y los pasajes llevan marcas invisibles. Un pequeño motor incluido en la historia publicada reacciona a esas marcas. Así, el mismo contenido funciona en Harlowe 3, SugarCube 2, Chapbook 2 y Snowman 2 (Paperthin no es compatible; versiones anteriores, sin probar). El editor avisa de la compatibilidad del formato elegido, y actualiza el motor automáticamente al abrir historias hechas con versiones anteriores.

## Limitaciones conocidas
- Las funciones de *deshacer/volver* y de *guardar/cargar partida* propias de cada formato no rebobinan ni incluyen el inventario.
- Volver al pasaje inicial reinicia la mochila y vuelve a tirar el personaje.
- Los sonidos y mapas incrustados aumentan el tamaño del archivo y el tiempo de carga; para historias grandes conviene enlazarlos desde una dirección web.
- Probado en Chromium; Safari y móviles aún sin verificar.

## Probarlo en tu ordenador

Necesitas [Node.js](https://nodejs.org) y Git.

```bash
git clone https://github.com/LVDLM/TwinePlus.git
cd TwinePlus
git checkout editor-visual
npm install
npm start        # abre http://localhost:5173
```

Para actualizar más adelante: `git pull`. Si da conflicto con `package-lock.json`, ejecuta antes `git checkout -- package-lock.json`.

Otras órdenes útiles: `npm test` (pruebas), `npm run build` (versión publicable en `dist/`). Los detalles de compilación de la aplicación de escritorio (Electron) y de la documentación son los del proyecto original de Twine: consulta [CONTRIBUTING.md](CONTRIBUTING.md) y la carpeta [docs](docs).

## Créditos y licencia

Twine es obra de Chris Klimas y muchos colaboradores (Lorenzo Ancora, Leon Arnott, Daithi O Crualaoich, Ingrid Cheung, Thomas Michael Edwards, Micah Fitch, Juhana Leinonen, Michael Savich, Ross Smith…). Los formatos de historia viven en repositorios aparte: [Harlowe](https://foss.heptapod.net/games/harlowe/), [Paperthin](https://github.com/klembot/paperthin), [Snowman](https://github.com/klembot/snowman) y [SugarCube](https://github.com/tmedwards/sugarcube-2).

Las ampliaciones de esta versión se han desarrollado con la ayuda de Claude (Anthropic). Licencia: [GPL-3.0](LICENSE).

## Copia automática en disco

Mientras el servidor local (`npm start`) está en marcha, TwinePlus guarda tras cada cambio una copia de toda la biblioteca en `datos-twineplus/biblioteca.html` (más una copia diaria en `datos-twineplus/historial/`, de las últimas 14 jornadas). Si el navegador pierde sus datos, al abrir la biblioteca vacía ofrece restaurarla. Los archivos son un archivo de Twine normal, así que también se pueden importar a mano. El servidor usa siempre el puerto 5173 (si está ocupado, falla en lugar de abrir otro, que tendría una biblioteca vacía).
