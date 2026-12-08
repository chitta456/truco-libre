# Truco Libre — Reglas (v0.7, MVP)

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
