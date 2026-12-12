# Trucardo — Reglas (v0.7, MVP)

Hay dos juegos (se elige al crear la partida):
- **Truco normal** (contra la computadora): se reparten 3 cartas a cada uno, como siempre, y el mazo se va gastando.
  Ver «Truco normal», al final.
- **Elección libre**: las 40 cartas a la vista y elegís cuál tirar. Es lo que explican las secciones de acá abajo
  (las de mano, bazas, truco y puntos valen para los dos).

## Base (elección libre)
- 1 contra 1, mazo español de 40 cartas (sin 8, 9 ni comodines). Sin flor.
- No se reparten cartas: las 40 están a la vista. En tu turno elegís cualquier carta disponible y la tirás.
  Una carta tirada (por cualquiera de los dos) ya no se puede usar.
- Toda la información es pública.

## Mano y bazas (como el truco normal)
- El mano se alterna cada mano.
- Hasta 3 bazas por mano. En cada baza cada uno tira una carta y gana la más alta.
- En la 1ª sale el mano; en las siguientes sale el que ganó la baza anterior (si fue parda, el mano).
- Gana la mano quien gana 2 bazas. Pardas: parda en la 1ª → define la 2ª (y si no, la 3ª);
  parda después de la 1ª → gana quien ganó la 1ª; todo pardas → gana el mano.

Jerarquía (de mayor a menor): ancho de espada · ancho de basto · 7 de espada · 7 de oro · 3 · 2 ·
ancho de copa y de oro · 12 · 11 · 10 · 7 de copa y de basto · 6 · 5 · 4.

## Truco
- Truco (2) · retruco (3) · vale cuatro (4). Sin cantar, la mano vale 1.
- No quiero: el que cantó gana lo anterior (1, 2 o 3).
- Irse al mazo: el rival gana lo que vale la mano en ese momento.
- **Mazo en primera** (regla fija desde el 12/12/2026; antes era una opción): si alguien se va al mazo antes de que
  termine la primera baza, sin que se haya cantado envido (ni flor) y sin truco querido, el rival suma además 1 por el
  envido que no se jugó (sin truco: 2 en vez de 1). Contestar un truco yéndose al mazo también cuenta (el envido estaba
  primero). Terminada la primera baza, irse al mazo da solo lo del truco (1 si no se cantó).

## Envido en elección libre (cambia respecto al truco normal)
- Se canta solo durante la 1ª baza. El envido está primero: si te cantan truco en la 1ª, podés responder con envido.
- Envido (2) · real envido (3) · falta envido (lo que le falta al que va ganando). Se encadenan como siempre.
  No quiero: el que cantó gana 1 (o lo último querido).
- Si se quiere, se declaran tantos: primero el mano ("tengo 33"); el otro dice un número mayor o "son buenas".
- **Los tantos se cuentan con las cartas que cada uno tira en esa mano**: dos del mismo palo = 20 + sus valores
  (1 a 7 valen su número; 10, 11 y 12 valen 0); sin pareja, la carta más alta. Máximo 33.
- Gana el envido el número más alto declarado (empate → mano; si el otro dice "son buenas", gana el que declaró).
- **Solo el ganador tiene que demostrar**: al final de la mano, sus cartas tienen que dar **exactamente** lo que declaró
  (ni más ni menos). Si no da exacto, los puntos del envido van al otro. El perdedor no demuestra nada.
- El rival te puede robar cartas: si declaraste 33 y él tira el 6 que necesitabas, ya no lo podés usar.
- Si la mano termina antes de que el ganador del envido haya tirado 3 cartas y con las que tiró no le alcanza,
  completa las que faltan eligiéndolas del pozo (sin pasarse). Solo el ganador y solo si le hace falta.
  La carta completada cuesta fichas (variante A) y se gasta (variante C), como si se hubiera tirado.
  Si no hay envido querido, no se completa nada.
- Irse al mazo con un envido querido sin resolver = perdés el envido.

## Puntos (se elige al crear la partida)
- Todo se anota al terminar la mano: primero el envido, después el truco (a 15 y a 30, si el envido ya define, el truco no se suma).
- **A 15** o **a 30**: como siempre.
- **A 6 exacto**: hay que llegar justo a 6; si te pasás, perdés. Sin falta envido.
  - Se suma todo (envido y truco) y recién ahí se mira: el que quedó justo en 6 gana; si no, el que se pasó pierde.
    Ej.: tenés 3, ganás un real envido (3) y también la mano (1): llegás a 7 y perdés.
    Ojo: el mano casi no puede perder la mano a propósito (las pardas las gana él).
  - Si los dos quedan justo en 6, o los dos se pasan, se tira una moneda.
  - Ej.: van 0 a 0 y se quiere el envido: se juega la mano entera y al final se anota todo junto (por ejemplo 3 a 0: 2 del envido + 1 de la mano).
  - Regalar puntos es parte del juego. Ej.: van 4 a 4 y se canta real envido: el que quiere y gana suma 3, llega a 7 y pierde.
  - **No hay mazo**: la mano se juega hasta el final (irse al mazo servía para pasar al rival a propósito).

## Variantes de elección libre (se eligen al crear la partida; A y C se pueden combinar)

### Original
Elección libre, sin restricciones. Sirve de comparación.

### A — Fichas
Cada carta cuesta fichas según su fuerza:

| Carta | Costo | Carta | Costo |
|---|---|---|---|
| Ancho de espada | 14 | 12 | 7 |
| Ancho de basto | 13 | 11 | 6 |
| 7 de espada | 12 | 10 | 5 |
| 7 de oro | 11 | 7 de copa / basto | 4 |
| 3 | 10 | 6 | 3 |
| 2 | 9 | 5 | 2 |
| Ancho de copa / oro | 8 | 4 | 1 |

- Para tirar una carta tenés que poder pagarla y guardar al menos 1 ficha por cada carta que te falte tirar en la mano.
- Si no te alcanza para ninguna carta disponible, tirás la más barata y quedás en 0.
- Dos modos:
  - **Fijas**: 30 fichas por mano. Lo que no gastás se pierde.
  - **Con recarga**: empezás con 30, cada mano nueva suma 20, tope 50. Lo que no gastás queda guardado.
- Todos los números son configurables.

### C — Mazo que se gasta
Las cartas tiradas no vuelven en las manos siguientes. Si al empezar una mano quedan menos de 6, se rearma el mazo completo.

## Truco normal

Truco de siempre, 1 contra 1: contra la computadora (que no ve tus cartas: juega con lo que se sabe) o en red,
cada uno en su dispositivo (uno crea la sala y el otro entra con el código o el link; para la siguiente mano tocan
los dos).

- **Reparto**: 3 cartas a cada uno, al azar. Mano, bazas, truco y puntos (15, 30 o 6 exacto) como arriba.
- **Mazo que se gasta** (opción, viene activada): las cartas que se **tiran** o se **muestran** salen del mazo y no
  vuelven en las manos siguientes. Las que nadie vio vuelven al mazo. Cuando al empezar una mano quedan menos de 6,
  se rearma el mazo completo. En pantalla se ve qué cartas ya salieron.
- **Envido**: como siempre (envido, real envido, falta envido; con las 3 cartas que te tocaron). Se dicen los tantos
  (primero el mano; el otro dice uno mayor o "son buenas"; empate → mano).
  - El que gana **muestra al final de la mano** las cartas que hacen sus tantos y tienen que dar **exacto** lo que dijo.
    Si no da, los puntos son del otro. Las cartas mostradas salen del mazo.
  - Se puede **mentir** (cualquier número posible, de 0 a 33): si la mentira gana, al mostrar se pierde el envido;
    sirve para despistar al rival en el truco.
  - Irse al mazo no pierde un envido ya ganado: igual se muestra.
- **Flor** (opción, viene desactivada): tres cartas del mismo palo.
  - Solo la podés cantar si la tenés, antes de tirar tu primera carta. También como respuesta a un envido.
  - Vale 3 y anula el envido. Flor contra flor: 6 para la más alta (20 + los tres valores; empate → mano).
  - La flor se muestra al final de la mano.

## Truco por equipos (2 contra 2 y 3 contra 3)

Truco normal (cartas repartidas) por parejas o tríos. Contra la computadora (vos con compañeros de la computadora) o
en red: el que crea la sala pasa el código, cada uno entra desde su celular y antes de empezar puede cambiar a
alguien de equipo; los lugares que quedan libres los juega la computadora. Si alguien se va en medio de la partida,
sigue la computadora en su lugar; si se le corta la conexión, se lo espera cuando le toca jugar.

- **Mesa**: los compañeros se sientan alternados con los rivales y se juega hacia la derecha. El mano cambia en
  cada mano (pasa al de la derecha).
- **Bazas**: tiran todos; gana la carta más alta. Si las más altas son de compañeros, gana ese equipo; si son de los
  dos equipos, es **parda**. La siguiente la empieza el que ganó la baza (si fue parda, el mano). La mano la gana el
  equipo que gana dos bazas, con las mismas reglas de pardas que en 1 contra 1.
- **Contestar un canto**: cuando le cantan a un equipo, **contestan todos los del equipo** en una votación privada
  (en cualquier orden; lo que dice cada uno lo ven solo sus compañeros; los rivales ven solo el resultado, en boca
  del que lo dijo) y recién cuando contestaron todos vale **lo más fuerte**: una subida (retruco, real
  envido…; si suben distinto, la más alta) le gana a "quiero", y "quiero" le gana a "no quiero". O sea: para no
  querer tienen que decir que no todos. Mientras contestan no hay mazo ("no quiero" es lo mismo).
- **Truco**: lo canta el que tiene que tirar; contesta el equipo rival. Si suben (retruco, vale cuatro), contesta el
  equipo del que había cantado. Después puede subir cualquiera del equipo que quiso, en su turno.
- **Envido**: lo cantan solo **los pies**, el último y el anteúltimo en tirar en la mano (uno de cada equipo), en la
  primera baza y antes de tirar su carta. Contesta el equipo rival (para querer o subir vota todo el equipo; si suben,
  contesta el equipo del que lo había cantado). El envido está primero: si a tu equipo le cantan truco en la 1ª baza,
  el pie puede contestar con envido; después del envido, el truco se vuelve a contestar entre todos.
- **¿Tienen tantos?**: en la primera baza (o mientras se contesta un envido) cualquiera puede preguntarles a sus
  compañeros si tienen tantos, una vez por mano. Cada compañero contesta en privado sus tantos de verdad o "poco".
  Los rivales no ven ni la pregunta ni las respuestas. Querido, **se dicen los tantos dando una vuelta desde el mano**: cada uno dice un número mayor que el
  más alto hasta ahora o "son buenas"; si el que va ganando es de tu equipo, no hablás. El que queda con el número
  más alto muestra al final y tiene que dar exacto (si no, los puntos son del otro equipo). Se puede mentir.
- **Flor**: si cantan flor solo los de un equipo, 3 por cada flor. Si cantan de los dos equipos, la más alta se
  lleva 6 (empate: la más cerca del mano).
- **Al mazo** (votación, desde el 12/12/2026): cualquiera del equipo lo propone, en su turno o no, y el equipo entero
  se va solo si dicen que sí todos ("Me voy también"). Un "Seguimos" la cancela; si alguien no contesta, se cae al
  terminar la baza. El otro equipo no se entera. Mientras se contesta un canto no se vota (el "no quiero" ya es lo
  mismo). La compu dice que sí solo con la mano perdida. En el pica-pica, cada duelo es de a uno: el mazo es individual.
  Mazo en primera: igual que en 1 contra 1 (1 más por el envido si no se cantó y no hay truco querido).
- **Mazo que se gasta**: igual que en 1 contra 1, pero se rearma cuando no alcanza para repartir (menos de 12 cartas
  en 2 contra 2, menos de 18 en 3 contra 3).
- **Pica-pica** (3 contra 3, opción al crear la partida): cuando el que va ganando tiene entre 5 y 5 menos del final
  (de 5 a 24 jugando a 30), se alterna una mano normal ("redonda") con una de pica-pica. En la de pica-pica cada uno
  juega con el que tiene enfrente, uno por vez, como un 1 contra 1 (con su truco y su envido), y los puntos van al
  equipo. Empieza el duelo del mano.
- **Señas**: en las manos redondas podés hacerles señas a tus compañeros (botón **Señas**); los rivales no las ven.
  En pantalla aparece solo el gesto: qué quiere decir cada uno lo tienen que saber. Cambian según la zona; las del
  juego son:

  | Gesto | Quiere decir |
  | --- | --- |
  | Levantar las cejas | ancho de espada |
  | Guiñar un ojo | ancho de basto |
  | Torcer la boca a la izquierda | siete de espada |
  | Torcer la boca a la derecha | siete de oro |
  | Morderse el labio | un tres |
  | Tirar un beso | un dos |
  | Inclinar la cabeza | ancho falso (de oro o de copa) |
  | Inflar los cachetes | flor |
  | Abrir la boca | envido de 27 o más |
  | Cerrar los ojos | nada (ninguna carta buena) |

  La computadora les hace señas a sus compañeros (también a vos) y lee las tuyas.

