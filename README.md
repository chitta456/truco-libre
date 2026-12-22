# Trucardo

Truco argentino en el navegador (1 contra 1, y 2 contra 2 o 3 contra 3 en el truco normal), con dos juegos:

- **Truco normal** contra la computadora, con **mazo que se gasta**: las cartas que se tiran o se muestran no vuelven
  hasta que quedan menos de 6 (flor opcional).
- **Elección libre**: no se reparten cartas. Las 40 están a la vista y cada jugador elige qué carta tirar en el
  momento de jugar. Una carta tirada ya no la puede usar nadie.

Reglas completas: [REGLAS.md](REGLAS.md) (también se ven dentro del juego, botón **Reglas**).

**Jugar:** https://chitta456.github.io/truco-libre/

## Fase actual: MVP 1 (mismo dispositivo)

- 2 jugadores en el mismo celular o compu (como todo es público, no hace falta esconder nada), o **contra la computadora**
  (estilo *calculadora*, que no miente, o *pícara*, que a veces miente). La IA corre en el navegador, sin servidor.
- Truco normal: contra la computadora o **en red** (cada uno en su celular o compu: uno crea la sala y le pasa el
  código o el link al otro; anda en la misma WiFi y por internet). Conexión directa entre los dos (WebRTC con
  [PeerJS](https://peerjs.com/); para encontrarse usan nuestro servidor, con el público
  de PeerJS de respaldo).
- Elección libre, variantes para probar: **Original**, **A · Fichas** (fijas o con recarga), **C · Mazo que se gasta** y **A + C**.
- **Equipos**: 2 contra 2 o 3 contra 3 en el truco normal, contra la computadora o **en red** (cada uno en su celular
  con el código de sala; la computadora juega en los lugares que queden libres); en 3 contra 3, pica-pica opcional;
  señas entre compañeros.
- Puntos: a 15, a 30 o a 6 exacto.
- Botón **Deshacer** para corregir toques equivocados. La partida se guarda si se recarga la página.
- Mesa de madera con paño, tanteador con fósforos y globos con los cantos. Cartas **dibujadas** (estilo naipe
  español) o **modernas**, y el mazo siempre a la vista o con un botón (en **Ajustes**).

## Desarrollo

Requiere Node 22.

```bash
npm install
npm run dev        # servidor local en http://localhost:5173
npm run dev -- --host   # para abrirlo desde un celular en la misma red WiFi (usar la IP que muestra)
npm test           # pruebas del motor de reglas
npm run build      # build de producción en dist/
```

Cada push a `main` se publica solo en GitHub Pages.

## Estructura

- `src/engine/`: motor de reglas puro (sin React). Lo van a usar también el servidor online y la IA.
- `src/ai/`: IA. `search.ts` calcula todas las jugadas de cartas hasta el final de la mano (minimax con poda);
  `decide.ts` decide cantos, respuestas y declaraciones comparando esos cálculos; `worker.ts` la corre en segundo plano.
- `src/ui/`: pantallas (configuración, mesa, reglas, ajustes).
- `src/audio/`: sonido sintetizado con Web Audio (efectos, milonga de fondo) y voz del dispositivo para los cantos.
- `REGLAS.md`: reglas vigentes (fuente de verdad).
