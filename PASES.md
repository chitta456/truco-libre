# Pases de temporada: cómo se arma uno

Guía para crear las temporadas (dic 2026). La Temporada 0 (`src/seasons/t0-beta.ts`) es el modelo: copiarla.
Objetivo: lanzar con varias temporadas ya hechas y que cada una nueva sea **un archivo de datos**, sin tocar CSS
ni dibujos.

## Reglas fijas (iguales para todas)

- **Duración:** unos 2 meses (el test acepta entre 6 y 10 semanas). Una detrás de otra, sin huecos ni superponerse:
  `start` de una = `end` de la anterior. Fechas locales `AAAA-MM-DD`; `end` no se incluye.
- **30 niveles.** Cada nivel da monedas **o** un artículo (nunca las dos cosas, nunca nada).
- **Experiencia (XP)**, en `src/pass.ts` (la usa también el servidor):
  - Partida terminada: 15 a 15 puntos, 30 a 30, 6 a 6 exacto. **Ganarla da el doble.**
  - Desafíos del día: 40 / 60 / 80 (fácil, medio, difícil).
  - `levelXp` = 300 por nivel (9000 en total).
- **Ritmo buscado** (lo revisa `src/pass.test.ts`): jugando ~30 min por día (3–4 partidas a 15 y los desafíos fácil
  y medio) se completa con margen, en unos 44 días de 62. Jugando 3 días por semana se llega más o menos al nivel 18.
- Los premios llegan solos al subir de nivel (no hay que "reclamarlos").
- Lo de temporada **no se vende** con monedas (la tienda lo muestra con 🎟️ Pase o 🎁 Regalo y cómo se consigue).
  Queda para siempre en el inventario del que lo ganó; **nunca borrar una temporada pasada** de
  `src/seasons/index.ts`.

## Premios del camino gratis (plantilla)

| Nivel | Premio |
| --- | --- |
| Todos los demás | 🪙 50 |
| 5 y 10 | 🪙 100 |
| 15 | **Dorso de la temporada** |
| 20 | 🪙 150 |
| 25 | 🪙 200 |
| 30 | **Mantel de la temporada** |

Total: 🪙 1750 + dorso + mantel. Con `track(50, { 5: { coins: 100 }, … })` de `src/seasons/tools.ts` se escribe en
una línea. Los números se pueden ajustar por temporada, pero conviene no cambiarlos mucho: la gente compara.

## Camino premium (propuesta: se decide cuando haya Google Play Billing)

- **Premio estrella: un mazo completo de la temporada**, en el nivel 1 del premium (pagás y lo tenés ya).
- Más monedas en cada nivel (por ejemplo 🪙 30 extra) y un dorso y un mantel premium en los niveles 10 y 20.
- Comprar niveles sueltos ("pagar para acelerar"), nunca nada que ayude a ganar.
- En los datos ya existe `premium` (30 niveles, igual que `free`); la app todavía no lo muestra.
- Temporada 0: no tiene premium. Su estrella, el mazo **Fundador**, se regala a todos los que entran con Google
  durante la beta (lo da el servidor; el día del lanzamiento se pone `REGALO_FUNDADOR = no` en el Worker).

## Cómo se dibujan los artículos (solo datos, en `src/looks.ts`)

- **Mazo:** es el naipe dibujado con otros colores: `paper` (fondo), `paperOro` (fondo de las de oro), `edge`
  (borde), `panel` (recuadro de las figuras), `gold` (dorados) y, por palo, `pip` (relleno), `pipInk` (contorno),
  `ink` (números y filete). Opcional: `seal`, texto chico abajo de cada carta (hasta 16 letras) y `sealInk`.
  - **Regla:** cada palo mantiene su familia de color (espada azul, basto verde, oro amarillo, copa rojo: lo pidió el
    usuario para no confundirse). Se cambian el tono, el papel, los bordes y el sello.
  - Que las pintas contrasten con el papel (probarlo en la mesa, no solo en la tienda).
- **Dorso:** `bg`, `inner`, `line`, `accent` y un dibujo de la lista: `aspas`, `rombos`, `franja`, `gema`, `sello`
  (con `text`, hasta 4 letras, por ejemplo "β").
- **Mantel:** tres tonos `hi` (centro), `mid`, `dark` (bordes), textura `pano` o `cuero` y dibujo `liso`, `cuadros`
  o `rayas`.
- Colores siempre `#rrggbb` (el test los valida).
- Si una temporada necesita un dibujo nuevo (otro dorso, otra textura), se agrega una vez a la lista en `looks.ts`,
  `CardView.tsx` y `styles/shop.css`, y después queda disponible para todas.

## Pasos para crear una temporada

1. Copiar `src/seasons/t0-beta.ts` como `src/seasons/tN-nombre.ts` y agregarla al final de `SEASONS` en
   `src/seasons/index.ts`.
2. `id` corto y que no se repita nunca (`t1`, `t2`…), `name` ("Temporada 1: Carnaval"), `short` ("Temporada 1"),
   `theme` (una línea), `start` = `end` de la anterior, `end` unos 2 meses después.
3. Artículos: el dorso (nivel 15), el mantel (nivel 30) y, cuando haya premium, el mazo estrella. Ids únicos dentro
   de su tipo (conviene el nombre de la temporada: `dorso:carnaval`). Nombre corto y una frase de descripción.
4. `npm test`: el test de temporadas revisa fechas, 30 niveles, que cada artículo exista y se pueda conseguir, los
   colores y el ritmo.
5. Mirarla: en la tienda (Personalizar) y en la mesa con cada artículo puesto (celular y PC).
6. **Servidor:** `npm run build:server` y pegar `server/worker.js` en Cloudflare **antes de que empiece la
   temporada** (si no, el servidor no la conoce y no paga sus niveles).
7. Publicar la actualización de la app **2–3 semanas antes** del `start` (la revisión de Play tarda de horas a 7
   días y la gente tarda en actualizar). Los artículos llegan escondidos y aparecen solos el día que empieza.

## Ideas de temporadas (para dejar varias hechas antes de lanzar)

Calendario sugerido desde el lanzamiento, cada una de 2 meses: Carnaval (feb–mar), Vendimia (abr–may), Fogón de
invierno (jun–jul), Primavera (ago–sep), Día de la Tradición / gauchos (oct–nov, el 10 de noviembre), Fiestas
(dic–ene). Sin marcas ni nombres registrados (nada de Mundial, clubes ni bebidas con marca).
