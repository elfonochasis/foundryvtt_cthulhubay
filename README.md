# Cthulhu Bay para Foundry VTT

> **No oficial.** Sistema hecho por un aficionado, sin relación con la editorial. *Cthulhu Bay* y sus textos pertenecen a sus autores y editoriales; para jugar necesitas los manuales originales. El sistema lo recuerda al iniciar un mundo.

Sistema no oficial en español para **Cthulhu Bay**, el juego de investigación y terror de **Jack Gentile** (Nigredo Press, edición española de Devir). Para **Foundry VTT v14**, compatible con la **v13**.

![Hoja del investigador y tarjetas de chat](docs/capturas/portada.jpg)

## Instalación

**Configuración → Sistemas de juego → Instalar sistema** y pega esta URL de manifiesto:

```
https://github.com/elfonochasis/foundryvtt_cthulhubay/releases/latest/download/system.json
```

Cada commit en `main` publica una versión nueva y Foundry avisa de la actualización.

La [wiki](https://github.com/elfonochasis/foundryvtt_cthulhubay/wiki) explica cómo se usa el sistema en Foundry: la hoja, las tiradas, las herramientas del director y los ajustes.

## Empezar una partida

1. Importa una Historia del compendio **Historias** (arrástrala a la pestaña Actores) y pulsa **Activar esta Historia**.
2. Crea un actor **Investigador** por jugador, dale permiso de propietario y que pulse **Preparar PJ**: rol, nombre, reparto de d8, d6, d6 y d4, Objeto y preguntas.
3. Lee el trasfondo y la primera escena con **Leer en el chat**.

El DJ tiene que estar conectado: su cliente guarda el Reloj, los PR y las Pistas.

## La hoja

Una plana de anuncios de los años veinte, con desplazamiento vertical. **El agua sube en cada anuncio con cada Tamaño perdido.**

| La hoja entera | Autocontrol agotado |
|---|---|
| ![Hoja](docs/capturas/hoja.jpg) | ![Recurso a 0](docs/capturas/agotado.jpg) |

- **Clic en un anuncio** para hacer el Chequeo. **Mayús+clic** tira sin preguntar.
- El diálogo reúne lo que da Ventaja o Desventaja: rol, Objeto, preguntas, heridas, fobias y Reacciones. Se anulan solas y se gastan al usarlas.
- Las preguntas con efecto propio (extorsionar a un monje, curar a otro PJ, buscar una Pista en sueños…) tienen su botón.
- El lápiz de la barra permite cambiar los dados a mano.
- Suelta un rol o un Objeto de los compendios sobre la hoja para aplicarlo.

## Qué hace solo

![Tarjetas de chat](docs/capturas/chat.jpg)

- **Fallos:** baja el Tamaño, suma 1 PR al fondo común y ofrece al DJ activar una Reacción.
- **Heridas y conmoción:** la tarjeta permite tirar o elegir, y aplica los doce resultados, incluida la tabla propia de El Monasterio.
- **Pistas:** el DJ entrega una (o al azar), el jugador elige entre las tres respuestas y se anota en la Hoja de Pistas.
- **Reacciones:** las de la Historia, las ocho genéricas o una propia, con su Chequeo, su Desventaja o su Pista borrada.
- **Reloj del Abismo:** avanza cada 5 Pistas, con cada escena de recuperación, con la Reacción (una vez y sin completar el último cuadrante) y al fallar cuando se Desentraña el misterio.
- **Recuperación:** calcula el gasto de PR y quita efectos negativos.
- **Desentrañar y Epílogo:** Valor de Investigación con su probabilidad, 1d20, consecuencias del fallo, orden de turnos y destino de cada PJ.

## La mesa

![La mesa](docs/capturas/mesa.jpg)

Se abre con **Mayús+M**, desde los controles de token, desde la hoja o pulsando el reloj que queda a la vista arriba. Todos ven la Hoja de Pistas, marcan las que encajan y escriben juntos las respuestas a las preguntas de la Historia. El DJ tiene además las opciones **Aumenta la tensión** (pág. 18) y **Completar la Historia en una sola sesión** (pág. 12).

## Historias

![Una Historia](docs/capturas/historia.jpg)

Las cuatro del manual completas: El Monasterio, La Estela en el Hielo, Planeta Desconocido y La Sauna. Puedes crear las tuyas con un actor de tipo **Historia**: roles, Pistas, Reacciones, localizaciones, PNJs y tablas propias.

**Compendios:** 4 Historias, 16 PJs, 27 PNJs, 16 roles, 32 Objetos, 8 tablas y las reglas del manual.

## Macros

```js
game.cthulhubay.chequeo("linternas");   // tu PJ o el token seleccionado: linternas, voz, fisico, autocontrol
game.cthulhubay.recuperacion();
game.cthulhubay.abrirMesa();
```

## Cómo resuelve el sistema lo que el manual deja abierto

- **Tope de recuperación:** no dice si un Recurso puede subir más allá del dado con el que empezó. Por defecto no puede; hay un ajuste para que el tope sea d8.
- **Huir en el Epílogo:** si se acierta al Desentrañar y los PJs deciden huir, el manual no da resultados aparte. Se anota la decisión y se usan los del acierto.
- **Chequeos del Epílogo:** solo deciden el destino; no bajan dados ni dan PR.
- **Preguntas sin «una vez por Historia»:** se pueden usar más de una vez.

## Traducir

Todo el texto del sistema está en `lang/es.json`. Para traducirlo, copia ese archivo como `lang/xx.json` (con el código del idioma), traduce los textos sin tocar las claves ni lo que va entre llaves, como `{nombre}`, y añádelo a `languages` en `system.json`. Los pasos y detalles están en la [wiki](https://github.com/elfonochasis/foundryvtt_cthulhubay/wiki/Traducir). Las traducciones son bienvenidas como *pull request*.

## Soporte

En **Configurar ajustes → Soporte y comunidad** puedes informar de un error con el diagnóstico ya rellenado y ver el resto de sistemas del autor. También en [Incidencias](https://github.com/elfonochasis/foundryvtt_cthulhubay/issues) y en el [recopilatorio](https://github.com/elfonochasis/recopilatorio_foundryvtt).

## Desarrollo

```bash
npm install
npm run check && npm test   # manifiesto, plantillas, reglas y diálogos
npm run packs               # compila packs-src/ en packs/
```

Las decisiones visuales están en [`DESIGN.md`](DESIGN.md).

## Licencia y créditos

Código bajo [MIT](LICENSE.txt). **Cthulhu Bay** es de **Jack Gentile**; editor original, **Nigredo Press**; edición española, **Devir**: <https://devir.es/ezines/>. El texto se usa según la licencia general del manual para productos compatibles. Proyecto de aficionados, gratuito y sin relación con ellos. Imágenes, iconos y tipografías, en [`assets/CREDITOS.md`](assets/CREDITOS.md).
