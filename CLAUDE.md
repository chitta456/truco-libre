# Truco Libre (nombre provisorio)

Truco argentino 1v1 con dos juegos: **truco normal** (reparto al azar, contra la compu, mazo que se gasta; v0.7) y
**elección libre** (las 40 cartas a la vista, cada jugador elige qué carta tirar; el concepto original).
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
TypeScript; motor de reglas puro compartido (cliente/servidor/IA) con tests (Vitest); React + Vite; fase 2 resuelta P2P (WebRTC/PeerJS), sin servidor propio.
Diseño de cartas básico al principio.

## Código
- `src/engine/`: motor puro (cards.ts, types.ts, game.ts). `applyAction(state, player, action)` devuelve estado nuevo; tira IllegalAction.
  Cualquier cambio de reglas: actualizar REGLAS.md + motor + tests (`npm test`).
- Truco normal (GameConfig.mode 'normal'; sin mode = 'libre'): engine/game.ts deal() con semilla (GameState.seed,
  mulberry32), HandState.dealt/hands/shown/florSung/florAward. Envido: el ganador muestra al final (reveal) y tiene que
  dar exacto; mazo no pierde un envido ganado. Flor (config.flor): 3, anula envido, flor contra flor 6. Tests en
  engine/normal.test.ts. IA: ai/normal.ts (Monte Carlo: 300 mundos con las cartas que no ve, pesados por lo que cantó
  y declaró el rival; minimax exacto por mundo; decide.ts lo deriva si mode==='normal'). Gana 30/30 a un jugador al
  azar, decide en <0,1 s. UI: GameView HandPanel (tus 3 cartas grandes + "Mazo" con lo que ya salió, tus cartas con
  borde azul), Mesa con columna "mostró", botones "Tengo N" (la verdad) y "Mentir" (grilla con los demás valores
  posibles 0-7 y 20-33; pedido dic 2026: si la mentira gana, al mostrar pierde el envido; sirve para despistar en el
  truco; la IA ya pesa mundos con mentiras).
  Setup: "Juego" (normal por defecto si no hay partida previa), rival compu o "En red", opciones mazo que se gasta / flor.
- `src/net/`: juego en red P2P. protocol.ts (NET_VERSION: subirlo si cambia GameState o los mensajes; códigos de 5
  letras sin I/O/0/1; peer id 'truco-libre-CODE'; redact() saca al invitado las cartas del anfitrión y la semilla;
  parse* validan lo que llega). session.ts: HostSession (anfitrión = jugador 0, corre el motor, valida jugadas del
  invitado, rechaza a un tercero 'full' por token) y GuestSession (jugador 1, manda acciones/ready, reintenta al
  cortarse, al volver a la pestaña reconecta). PeerJS se carga con import() solo al jugar en red. App.tsx: estado
  `net` + refs sincrónicas (commit/setNet/setReady); siguiente mano y revancha cuando tocan los dos (ready); se guarda
  en 'truco-libre/v1/net' y se retoma al recargar (el anfitrión reabre el mismo código; reintenta si el servidor no
  lo liberó). Invitación: ?sala=CODE. Sin deshacer en red. Pruebas e2e: servidor local `npx peer --port 9000
  --host 127.0.0.1` y build con VITE_PEER_HOST=localhost VITE_PEER_PORT=9000 (el servidor público 0.peerjs.com no
  se alcanza desde el contenedor). PeerJS trae STUN de Google y TURN propios por defecto.
- `src/ai/`: IA local (sin servidor ni LLM). search.ts = minimax alfa-beta exacto de la parte de cartas (info pública);
  decide.ts = cantos/respuestas/declaraciones comparando valores; estilos 'calculadora' (no miente) y 'picara' (BLUFF=0.3).
  Corre en Web Worker (worker.ts). Tests de partidas IA vs IA en todas las variantes. Decisiones hasta ~1 s desde el
  envido exacto (v0.6): con envido por demostrar agrupa cartas por simetría de palo (suitClasses) y las búsquedas
  hipotéticas tienen tope OBLIG_LIMIT=12000 nodos. `npm test` tarda ~3,5 min.
  Pendiente/futuro: más "psicología" (mentiras más finas, niveles de dificultad).
- `src/ui/`: React (Setup, GameView, CardView, Rules, SettingsPanel). App.tsx guarda la partida en localStorage, tiene
  deshacer (contra la IA vuelve a la última decisión humana) y maneja el turno de la IA. GameConfig.ai = { player: 1, style }.
  GameView = todo en una pantalla sin scroll (celular parado: apilado; ancho/acostado: mesa izq, mano/pozo der).
  Rediseño dic 2026 (pedido: mejor en celulares, "madera con paño", menos cajas/texto, más movimiento): body de madera
  y .game = paño (texturas SVG feTurbulence en variables CSS --wood-grain/--felt-fuzz, sin imágenes). Sin barra de
  arriba en partida: botón ☰ en el TurnPanel abre GameMenu (hoja de abajo: sonido, historial, ajustes, reglas,
  nueva partida/salir; muestra variante y número de mano) y ↶ deshacer al lado. Mesa (rival arriba, vos abajo; bazas
  ganadas con brillo dorado, perdidas oscurecidas) + ScorePanel a la derecha (puntos grandes, Fosforos.tsx cuadrados de
  5 con malas/buenas a 30, mano, borde al que le toca, "pensando…", dorsos de las cartas que le quedan al rival,
  fichas truco/envido, "dijo N"/"son buenas"/flor). Se sacaron el contador de manos y el panel Bets (historial chico).
  Botones cortos (Truco/Retruco/Vale 4, Envido, Real, Falta N, Quiero, No quiero, Al mazo). Animaciones CSS:
  cartas que llegan a la mesa desde cada lado, reparto, globos de cantos (useBubbles con eventsBetween), fósforos,
  puntos. CardView: cartas grandes (mesa/mano) en SVG con 2 estilos por CardStyleContext: 'dibujado' (naipe español:
  pintas por número, marco cortado según el palo, figuras propias sota/caballo/rey) y 'moderno'; las chicas (mazo y
  pozo) son simples y se "aplanan" con @container si el lugar es bajo. prefs.ts: 'truco-libre/v1/prefs'
  {confirmPlay: true, poolOrder: 'palo', cardStyle: 'dibujado', deckView: 'boton'} (Ajustes > Aspecto, con vista
  previa). deckView 'boton' = botón "Mazo N" que abre una hoja; 'visible' = siempre abajo de la mano.
- `src/audio/`: todo sintetizado (sin archivos): synth.ts (cuerda Karplus-Strong, golpe de carta), music.ts (milonga
  generativa), voice.ts (speechSynthesis del dispositivo), events.ts (eventsBetween(prev, next) -> eventos de sonido),
  manager.ts (singleton `audio`; arranca con el primer toque por regla del navegador). Ajustes en localStorage
  'truco-libre/v1/sound': música on 0.35, efectos on 0.7, voz off. UI: botón 🔊 (silenciar) y ⚙ Ajustes.
- Colores de palo: espada azul, basto verde, oro amarillo (fondo #fde68a, el usuario pidió que no se confunda con copa), copa rojo.
- Ícono y "app" en el celular (dic 2026; el usuario la agregó a la pantalla de inicio del iPhone y el ícono automático
  era una "T" fea): public/icon.svg (los dos anchos, espada y basto, sobre el paño) -> PNG 180 (apple-touch-icon),
  192 y 512 renderizados con Playwright; manifest.webmanifest (standalone). index.html con apple-mobile-web-app-capable
  y status bar black-translucent: desde el ícono abre a pantalla completa; .app y .modal respetan env(safe-area-inset-*).
  iOS guarda el ícono viejo: hay que borrar el acceso y volver a agregarlo. Ojo: desde el ícono el localStorage es
  aparte del de Safari.
- Deploy: GitHub Actions -> GitHub Pages (https://chitta456.github.io/truco-libre/) en cada push a main.
- Repo: github.com/chitta456/truco-libre (público).

## Estado
Reglas v0.7 (agrega el truco normal; lo de abajo es de elección libre). Envido EXACTO: el ganador tiene que mostrar exactamente lo declarado (más o menos = pierde; al completar
no se ofrecen cartas que lo pasen). A 6 exacto: no hay mazo (se usaba para pasar al rival a propósito); se suma TODO (envido + truco) y recién
ahí se decide (exactResult): justo 6 gana, pasado pierde; los dos a 6 o los dos pasados -> moneda (Math.random, HandState.coin).
El usuario sabe y acepta que el mano casi no puede perder la mano a propósito (pardas al mano). Envido: solo el ganador por declaración demuestra; si no cumple, puntos al otro.
Si la mano termina antes de 3 cartas, SOLO el ganador del envido completa del pozo y SOLO si le faltan tantos (cuesta fichas en A, se gasta en C).
Todo se anota al final de la mano (envido primero); a 15/30, si el envido solo define, no se suma el truco.
Fichas: fijas 30, recarga 30/+20/tope 50 (configurables).
Fase 1 (hot-seat web) + modo contra la computadora (adelantado de la fase 3) implementados y publicados. Diseño PC: mesa izq / pozo der.
Próximo: feedback de pruebas con conocidos, luego fase 2 (online con salas).
Feedback del usuario (dic 2026): los modos de elección libre (Original/A/C) le parecen complicados, repetitivos o que
gana el mano. Idea nueva: truco NORMAL (manos ocultas, reparto al azar) con mazo que se gasta: las cartas que se
llegan a mostrar salen del mazo; cuando quedan pocas se rearma. Decidido: se rearma con menos de 6; solo contra la
compu (IA sin ver tus cartas); los modos libres quedan como opción; flor se elige al crear la partida.
Implementado (dic 2026). Pendiente: feedback del usuario jugándolo.
Juego en red (pedido dic 2026): decidido "código de sala" P2P (WebRTC con PeerJS; su servidor público gratis solo
para encontrarse), sin servidor propio; anda en LAN y por internet desde el mismo link. El que crea la sala es el
árbitro (corre el motor; el usuario aceptó que tiene las cartas del otro en memoria). Primero solo truco normal con
mazo que se gasta; después "metemos todos" (elección libre también). Implementado (dic 2026), solo truco normal;
en Setup el rival "En red" aparece siempre (elegirlo pasa a truco normal) y abajo el panel "Jugar en red" tiene
"Crear sala" directo + unirse con código (el usuario no encontraba cómo crear sala: la opción estaba oculta si la
última partida era de elección libre). Pendiente: probarlo el usuario en celulares reales;
elección libre en red.

## Pendientes antes de lanzar la app
- "Aprendé a jugar al truco" (pedido dic 2026): modo tutorial para gente que no sabe, jugando contra la IA
  (manos guiadas con explicaciones, sugerencias de qué tirar/cantar y por qué). Sin diseñar todavía.

## Ideas de monetización (brainstorm, nada decidido)
- Usuario NO quiere: vidas (pagar por jugar) ni publicidad forzada.
- Candidatas: cosméticos (mazos, mesas, avatares, voces para cantar), modo historia de pago (gaucho que arranca en el
  colegio y llega a torneos; 1er capítulo gratis; rivales = IA con personalidades), premium/suscripción (análisis de
  partidas con la IA, ligas privadas entre amigos, estadísticas), pase de temporada en ranked (solo cosméticos),
  mazos patrocinados por marcas. Regla: nada que dé ventaja en ranked (no pay-to-win).
- Ojo: torneos con inscripción y premio en plata pueden caer en regulación de juegos de azar (consultar antes).
- Requisito previo: cuentas/perfiles (fase 4) para guardar compras. Monetizar recién cuando haya jugadores que vuelvan.
