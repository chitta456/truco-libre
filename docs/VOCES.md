# Voces armadas (audios de los cantos)

Desde el 23/12/2026 los cantos suenan con audios incluidos en el juego. Suenan igual en la web y en la app, en
cualquier dispositivo y sin internet. Así lo pidió Adriano: "Sería lo ideal ya dejar las voces armadas […] eso haría
que todos los dispositivos las escuchen igual, además de abrir la puerta para subir voces nuevas a la tienda".

Si no hay voces, o si a una le falta una frase, ese canto se dice con la voz del celular o del navegador, como antes.
El código está en src/audio/voice.ts y la lista de frases en src/audio/cantos.ts.

## Dónde van

```
public/voces/
  voces.json          { "voces": ["voz-1", "voz-2", "voz-3", "voz-4"] }   ← el orden importa (ver abajo)
  voz-1/
    voz.json          { "nombre": "Voz 1", "frases": { "truco": "truco.mp3", "envido": "envido.mp3", … } }
    truco.mp3
    envido.mp3
    …
  voz-2/ …
```

- Para sumar una voz, se agrega su carpeta y su nombre en voces.json. No hace falta tocar el código.
- Los nombres de carpeta y de archivo van en minúsculas, con números y guiones, sin espacios ni tildes. Las
  extensiones que se aceptan son mp3, m4a, aac, ogg, opus y wav. Se usa mp3 porque anda en todos los navegadores,
  también en el iPhone.
- En voz.json, `frases` dice qué archivo corresponde a cada id. Si falta un id, esa frase sale con la voz del
  dispositivo.
- Hoy voces.json está vacío (`"voces": []`): todo sale con la voz del dispositivo hasta que lleguen los audios.

## Qué voz le toca a cada jugador

La voz de cada jugador depende de su asiento: la 1ª de voces.json es la del asiento 1, la 2ª la del asiento 2, y
así. En 1 contra 1 suenan la 1ª y la 2ª. En equipos, los asientos impares (1, 3, 5) son un equipo y los pares
(2, 4, 6) el otro.

Si hay menos voces que jugadores, se repiten un poco más lentas o más rápidas (−8 %, +8 %, …) para que se sigan
distinguiendo. Con la voz del dispositivo, cada jugador tiene su tono, como antes.

Cuántas voces conviene tener:

| Jugadores | Voces para que ninguna se repita | Con menos |
|---|---|---|
| 2 (1 contra 1) | 2 | con 1, el rival la oye un 8 % más lenta |
| 4 (2 contra 2) | 4 | con 2, cada compañero repite la de su compañero de equipo a otra velocidad |
| 6 (3 contra 3) | 6 | con 4, los asientos 5 y 6 repiten la 1ª y la 2ª a otra velocidad |

Recomendado: empezar con 4 voces bien distintas entre sí, dos de hombre y dos de mujer, en este orden en voces.json:
`["hombre-1", "mujer-1", "hombre-2", "mujer-2"]`. Así 1 contra 1 es hombre contra mujer, 2 contra 2 no repite
ninguna y cada equipo queda con voces del mismo tipo (asientos 1 y 3 hombres, 2 y 4 mujeres). En 3 contra 3 los
asientos 5 y 6 repiten la 1ª y la 2ª a otra velocidad, y los equipos siguen separados. Si en algún momento se eligen
voces en la tienda, cada paquete es una carpeta más.

## Las 33 frases (id = nombre del archivo)

El texto va tal cual, en rioplatense. Los cantos van con energía, como cantados en la mesa (¡Truco!, ¡Quiero
retruco!). Las respuestas van más tranquilas (No quiero, Son buenas). Los tantos van claros, como se dicen al
declarar el envido.

| Archivo | Se dice |
|---|---|
| `truco.mp3` | ¡Truco! |
| `envido.mp3` | ¡Envido! |
| `quiero.mp3` | ¡Quiero! |
| `no-quiero.mp3` | No quiero |
| `retruco.mp3` | ¡Quiero retruco! |
| `real-envido.mp3` | ¡Real envido! |
| `falta-envido.mp3` | ¡Falta envido! |
| `son-buenas.mp3` | Son buenas |
| `mazo.mp3` | Me voy al mazo |
| `vale-cuatro.mp3` | ¡Quiero vale cuatro! |
| `flor.mp3` | ¡Flor! |
| `tantos-0.mp3` | Cero |
| `tantos-1.mp3` | Uno |
| `tantos-2.mp3` | Dos |
| `tantos-3.mp3` | Tres |
| `tantos-4.mp3` | Cuatro |
| `tantos-5.mp3` | Cinco |
| `tantos-6.mp3` | Seis |
| `tantos-7.mp3` | Siete |
| `tantos-20.mp3` | Veinte |
| `tantos-21.mp3` | Veintiuno |
| `tantos-22.mp3` | Veintidós |
| `tantos-23.mp3` | Veintitrés |
| `tantos-24.mp3` | Veinticuatro |
| `tantos-25.mp3` | Veinticinco |
| `tantos-26.mp3` | Veintiséis |
| `tantos-27.mp3` | Veintisiete |
| `tantos-28.mp3` | Veintiocho |
| `tantos-29.mp3` | Veintinueve |
| `tantos-30.mp3` | Treinta |
| `tantos-31.mp3` | Treinta y uno |
| `tantos-32.mp3` | Treinta y dos |
| `tantos-33.mp3` | Treinta y tres |

Del 8 al 19 no hay: en el envido nadie puede tener esos tantos. La lista sale de src/audio/cantos.ts; si se agrega
algo que se dice, va ahí, y cantos.test.ts avisa si falta.

## Formato

- **Tipo**: MP3, mono, 48 kbps CBR, 44,1 kHz (24 kHz también sirve). Es voz: más calidad solo agrega peso.
- **Duración**: lo natural, sin estirar. ¡Truco! y los tantos cortos andan entre 0,5 y 0,9 s, las frases largas
  hasta 1,6 s. Nunca más de 2 s.
- **Silencio**: como mucho 30 ms al principio, porque es lo que tarda en oírse después de la jugada, y 100 ms al
  final. Hay que recortar los silencios.
- **Volumen**: todas las frases y todas las voces al mismo nivel, normalizadas a −16 LUFS, con picos de −1 dBFS
  como máximo. El volumen de la voz lo maneja el juego. En frases tan cortas (menos de 0,4 s) los LUFS no se miden
  bien: normalizar las 33 frases de cada voz juntas (como un solo audio) y aplicarles a todas la misma ganancia.
- **Codificador**: LAME (el de casi todos los programas). Guarda en el archivo cuánto silencio agrega al codificar,
  y así el navegador lo saca. Con otros, Safari puede sumar unos 25 ms al principio.
- **Limpio**: voz seca, sin música, efectos, eco ni ruido de fondo.
- **Peso**: a 48 kbps son unos 6 KB por segundo, unos 180 KB por voz (33 frases) y unos 0,7 MB con 4 voces. La app
  pesa eso de más. La web baja las dos primeras voces con el primer toque si la voz está prendida, y las demás
  recién cuando juega alguien en esos asientos (equipos). En trucardo.com.ar los mp3 quedan una semana en la caché
  del navegador sin volver a preguntar (public/_headers): **si se regraba una frase, va con otro nombre de archivo**
  (por ejemplo `truco-2.mp3`) y se cambia en su voz.json. Las listas (voces.json y voz.json) se revalidan siempre.
- **Derechos**: hace falta licencia para usar las voces en la app y en la web, y para venderlas si van a la tienda.
  Si una voz imita o clona la de una persona, hace falta su consentimiento por escrito.

## Cómo se cargan (para quien toque el código)

- Con el primer toque y la voz prendida, warmVoice baja voces.json y las dos primeras voces (las de 1 contra 1), de a
  una. Las demás se bajan cuando juega alguien en ese asiento (needVoice, desde manager.ts). Los archivos quedan en
  memoria tal como vienen, que es poco. Cada archivo tiene un tope de 12 s; uno que no está y vuelve como la página
  del juego (HTML) cuenta como que falta.
- Se decodifican al usarlos y quedan los últimos 30 decodificados (cada segundo de audio ocupa unos 190 KB). De las
  dos primeras voces, los 11 cantos quedan decodificados de entrada.
- Si un canto llega mientras baja la lista, o mientras baja su voz y esa frase todavía no llegó, se espera hasta
  1,2 s, una sola vez (la lista una vez, cada voz una vez). Si no, sale con la voz del dispositivo.
- Suenan por el mismo Web Audio que los efectos, con el volumen de los efectos, en la misma cola que la voz del
  dispositivo: en orden y sin pisarse. A la voz del dispositivo los cantos se le mandan sin esperar (su motor los
  dice de a uno y prepara el siguiente mientras suena el anterior); un audio armado espera a que ella termine. Si
  un audio o la voz del dispositivo no avisan que terminaron, se los corta a tiempo. Silenciar corta todo.
- iPhone: con el primer toque se le hace decir algo mudo a la voz del navegador (Safari no deja hablar sin un toque
  la primera vez); si igual un canto no empieza ni avisa nada, a los 1,5 s la cola sigue.
- El reporte de "¿Algo que debamos mejorar?" muestra, en `voz`, las voces cargadas (por ejemplo "audios 4 voces, 2
  bajadas (66/66 frases)"), cuántos cantos sonaron con audio, la demora (la primera y la mediana: desde que se pidió
  el canto, o desde que terminó el anterior si todavía sonaba, hasta que empieza a sonar), cuántos llegaron tarde y
  cuántos de la voz del dispositivo no avisaron nada ("sin aviso").
