# Radio Fader

Radio por internet con **programación fija**: música y podcasts de Luis Fader, las 24 horas, sincronizada como una radio de verdad (todos los oyentes escuchan lo mismo en el mismo momento).

- **Radio Fader** (ruso): `ru/` · hora de Moscú
- **Radio Fader en español**: `es/` · hora de Mendoza · canciones cantadas en castellano + instrumentales de todos los mundos; los podcasts en castellano se suman solos cuando se registren en `PODCASTS.es` de litmir

- **Onda alla Fader** (italiano): `it/` · hora de Moscú (en la página: «In onda da Venezia · ora di Mosca») · canciones cantadas en italiano (incluida «Венецианская маска» y el álbum «Anima italiana») + instrumentales + podcasts «Pagine in onda»

- **Волны любви**: `onde/` · hora de Moscú · interfaz en ruso · solo la música del mundo «Волны любви»: todos sus discos en ruso + «Onde d'amore» (italiano) + «Ondas de amor» (castellano), con los títulos en su idioma original; sin podcasts

- **Faderok**: `faderok/` · hora de Moscú · interfaz en ruso · solo rock: todas las canciones de Luis con estilo rock o subgénero (ню-метал, rock-balada, épico…), en cualquier idioma, con títulos originales; elegidas por análisis de género del audio (musicnn) + estilos de Suno. Para sumar una canción: su id en `music.includeTracks` de `stations/faderok/station.json`

- **Radio Tango**: `tango/` · hora de Moscú («hora de Vinogrado») · interfaz en castellano · «Donde el ser es como una milonga» · solo tango: todo lo de Antitango (incluido «Milonga del fin del mundo»), «Estrellas de julio» y «El tango de la confusión», el programa diario **«La Guardia Vieja»** (09–10 y 22–23): 29 tangos de 1905–1923 en dominio público tomados de Wikimedia Commons y de la Library of Congress / Internet Archive (Villoldo, Arolas, Greco, Maglio, Firpo, Gardel…), y **«Tangos de siempre»** (15:00–15:25 y 02:00–02:25): 8 clásicos en grabaciones de 1926 a los años 40 del Great 78 Project (De Caro, Canaro, Los Provincianos, Bianco…), libres en Rusia pero no todavía en EE. UU.; suenan solo ahí (`specials` de `stations/tango/station.json`; mundo `tango-dominio-publico`, fuentes y licencias en `stations/tango/CREDITOS.md`; las demás radios excluyen ese mundo); **«Аргентинское танго»** (11 temas, mundo `tango-argentino`) en la rotación general, y el programa **«Electrotango»** (20:00–20:30 y 01:00–01:30): los 10 temas del disco «Electrotango» (mundo `tango-electrotango`), que suenan solo ahí; los dos mundos son exclusivos de Radio Tango (las demás radios los excluyen) y los títulos en ruso salen traducidos (`stations/tango/translations.json`); el programa **«Tango instrumental»** (12:00–12:30), que abre todos los días con «La tragedia» (`music.fixed`) y sigue con los instrumentales de dominio público; sin podcasts ni spots. Para sumar un tango: su id en `music.includeTracks` de `stations/tango/station.json` y `node tools/build-schedule.mjs tango`

- **Fader Waves** (inglés): `en/` · hora de Moscú · interfaz en inglés · las canciones cantadas en inglés (worldLang `en`, entran solas) + instrumentales de todos los mundos con título en inglés (`stations/en/translations.json` → `ids`; un instrumental nuevo sin traducción sale con su título original) + la clase «English on Radio Fader» todos los días 12:00 y 20:00 (`podcasts.fixed`). `node tools/build-schedule.mjs en`

## Dónde está el audio (límite de 1 GB de GitHub Pages)

El 20-dic-2026 el sitio pasó los 2 GB, así que el audio que ya estaba se mudó a tres repos aparte, cada uno con su GitHub Pages y con la misma ruta `audio/...`:

- `robertfader4-pixel/radiofader-musica-es` → `audio/music/{es,en,fr,tr}`
- `robertfader4-pixel/radiofader-musica` → `audio/music/{ru,it,programs}`
- `robertfader4-pixel/radiofader-podcasts` → `audio/podcasts`

Los spots (`audio/spots/`) siguen acá. Audio nuevo puede seguir subiéndose acá mientras el sitio quede por debajo de ~900 MB (`du -sh --exclude=.git .`); si se acerca, mudarlo igual: copiar a uno de esos repos (o uno nuevo, por debajo de 1 GB) y cambiar la URL completa en catálogos, `station.json` y `schedule.json`.

## App instalable

La portada (`index.html`) ofrece **«Descargar la app»**: el sitio es una app web instalable (PWA) que abre en el portal con todas las radios.

- `manifest.webmanifest` (nombre, colores, accesos directos a cada emisora) e íconos en `app/` (`app/icon.svg` es el original).
- `sw.js`: solo guarda las páginas para abrir sin conexión; el audio y la programación van siempre a la red.
- Android/Chrome/Edge: el botón abre el diálogo de instalación. iPhone: muestra cómo usar «Compartir → Agregar a pantalla de inicio».
- Las páginas de cada emisora también enlazan el manifest, y el menú «Cambiar de radio» suma «🏠 Todas las radios».

## Cómo funciona

1. **Catálogo** (`catalog/`): se arma solo, a partir de lo que ya existe:
   - `catalog/music.json` ← `luisfadermusica/data.js` (246 pistas: título, duración, ánimo, voz/instrumental, URL).
     Los mundos de `data.js` marcados con `"radio"` (los álbumes «Radio Fader: в эфире», «Radio Fader: al aire» y «Onda alla Fader: in onda» del portal) no entran: sus pistas ya están en `catalog/extra.json`.
   - `catalog/podcasts.json` ← la constante `PODCASTS` de `litmir/index.html` (20 episodios; 18 en ruso).
   - Los MP3 **no se copian**: se reproducen desde los sitios donde ya están (`luisfader.github.io/...`).
2. **Estación** (`stations/<idioma>/station.json`): nombre, textos de la interfaz, zona horaria, qué música entra y la grilla del día (franjas, ánimos, cuánto instrumental, cuántos podcasts).
3. **Programación** (`stations/<idioma>/schedule.json` y `schedule.md`): la genera `tools/build-schedule.mjs`. Es una semana fija (lunes a domingo), siempre igual mientras no cambie el catálogo o la configuración.
4. **Reproductor** (`player/`): mira la hora de la estación, busca qué suena ahora y desde qué segundo, y sigue la programación. Si pausás y volvés, vuelve al «en vivo».

## Grilla de la estación rusa (hora de Moscú)

| Hora | Programa | Qué suena |
|---|---|---|
| 00–06 | Ночная волна | Solo música, sobre todo instrumental y tranquila |
| 06–07 | Рассвет | Solo música, luminosa |
| 07–10 | Доброе утро, Синея | Bloques de ~5 canciones + podcast corto |
| 10–13 | Страницы в эфире | Bloques de ~5 canciones + podcasts, con un episodio largo |
| 13–14 | Обеденный перерыв | Solo música |
| 14–17 | Дневной эфир | Bloques de ~5 canciones + podcasts, con un episodio largo |
| 17–19 | Вечерний драйв | Canciones con más energía, pocos podcasts |
| 19–20 | Большой выпуск | El gran episodio del día |
| 20–22 | Вечер любви | Canciones de amor + un episodio largo |
| 22–24 | Тихий час | Solo música, lluvia, misterio y ternura |

Reglas: una canción no suena más de 3 veces por día (`rules.maxPerDay`) y la rotación da prioridad a las que menos sonaron en la semana (`rules.varietyPower`); no se repite antes de 3 horas; nunca más de 2 seguidas del mismo mundo; los episodios cortos suenan dos veces por día (estreno y повтор ~7 h después), los largos una vez.

Música de la estación rusa: todas las pistas de los mundos en ruso (cantadas e instrumentales) + los instrumentales de los demás mundos (El misterio de los Fader, Ondas de amor…). Quedan fuera las canciones cantadas en castellano/italiano/inglés/serbio de mundos no rusos, y el disco «Onde d'amore» (son los mismos instrumentales de «Волны любви» con otro nombre). Todo eso se cambia en `station.json`.

## Actualizar cuando hay música o podcasts nuevos

```sh
node tools/build-catalog.mjs          # baja data.js y litmir/index.html de luisfader.github.io
node tools/build-schedule.mjs ru      # rehace la programación de la estación rusa
```

## Agregar una estación (por ejemplo, en español)

1. Copiar `stations/ru/station.json` a `stations/es/station.json`: traducir `name`, `tagline`, `strings` y los nombres de las franjas; poner `"lang": "es"`, la zona horaria (p. ej. `America/Argentina/Mendoza`), `"worldLangs": ["es"]` y `"podcasts": {"langs": ["es"]}`.
2. `node tools/build-schedule.mjs es`
3. Copiar `ru/index.html` a `es/index.html` y cambiar `data-station="../stations/es/"` y los textos fijos.

## Estudio: salir al aire con la voz

- `estudio/` es la página privada: se elige la radio, se toca «Al aire» y la voz interrumpe la programación. Se entra con una clave (una sola vez por navegador); en el repositorio la clave de firma está cifrada.
- `player/live.js` va en cada reproductor: recibe la voz por el mismo broker MQTT público que cuenta los oyentes, comprueba la firma, baja o corta la música y, al terminar, la devuelve al punto que corresponde a la hora.
- El broker es público y gratuito, sin garantías: sirve para probar y para pocos oyentes. Para algo más grande hay que cambiar `BROKER` en `player/live.js`.
- Para sumar una radio de otro repositorio: conectar `live.js` en su reproductor como en `player/player.js` y ponerla con `ready: true` en `estudio/studio.js`.
