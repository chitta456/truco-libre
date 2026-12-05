# Truco Libre (nombre provisorio)

Variante del truco argentino 1v1: las 40 cartas a la vista, cada jugador elige qué carta tirar al momento de jugar.
Reglas completas y vigentes: ver REGLAS.md (fuente de verdad; actualizarla con cada cambio de reglas).

## Decisiones clave (cerradas)
- Bazas como truco normal (sale el ganador). Sin flor.
- Envido: se declaran tantos y se verifican al final con las cartas efectivamente tiradas. El rival puede "robar" cartas.
- Modos de puntos: 15, 30, 6 exacto (pasarse = perder, sin falta envido).
- Variantes a testear: Original, A (fichas: fijas por mano o con recarga tipo "elixir" por mano), C (mazo que se gasta). A+C combinables.
- Opciones configurables por los jugadores al crear partida.
- Nota: el usuario dicta por voz; "en vivo"/"en Vido" = envido, "regalen Vido" = real envido.

## Plan por fases
1) Web hot-seat (mismo dispositivo; todo es público, no hay nada que esconder)
2) Online 1v1 con código de sala (LAN/internet)
-> usuario elige variante final
3) IA offline  4) perfiles, amigos, matchmaking aleatorio, rangos  5) app (Capacitor; Play USD 25 único, Apple USD 99/año)

## Stack
TypeScript; motor de reglas puro compartido (cliente/servidor/IA) con tests (Vitest); React + Vite; Node + WebSockets en fase 2.
Diseño de cartas básico al principio.

## Código
- `src/engine/`: motor puro (cards.ts, types.ts, game.ts). `applyAction(state, player, action)` devuelve estado nuevo; tira IllegalAction.
  Cualquier cambio de reglas: actualizar REGLAS.md + motor + tests (`npm test`).
- `src/ui/`: React (Setup, GameView, CardView, Rules). App.tsx guarda la partida en localStorage y tiene deshacer.
- Deploy: GitHub Actions -> GitHub Pages (https://chitta456.github.io/truco-libre/) en cada push a main.
- Repo: github.com/chitta456/truco-libre (público).

## Estado
Reglas v0.3. Envido: solo el ganador por declaración demuestra; si no cumple, puntos al otro.
Si la mano termina antes de 3 cartas, SOLO el ganador del envido completa del pozo y SOLO si le faltan tantos (cuesta fichas en A, se gasta en C).
Todo se anota al final de la mano (envido primero); en modo 6, si el envido solo define, no se suma el truco.
Fichas: fijas 30, recarga 30/+20/tope 50 (configurables).
Fase 1 (hot-seat web) implementada y publicada. Próximo: feedback de pruebas con conocidos, luego fase 2 (online con salas).
