# Historia y detalle de Trucardo

Detalle histórico y técnico que antes estaba en CLAUDE.md (movido sin cambios el 17/12/2026). CLAUDE.md tiene lo
vigente para trabajar; abrir esto solo cuando haga falta el detalle de una pieza (buscar por el nombre del archivo,
la función o la fecha). Si algo de acá cambia, actualizarlo acá; si es una regla vigente, también en CLAUDE.md.

## Nombre, dominio y servicios (cabecera original)
Nombre DECIDIDO (11/12/2026): **Trucardo** (al usuario "Truco Libre" no le gustaba; la otra candidata era Trucazo).
Ojo: suena a "trucado"; se juega a favor con un gaucho mascota/personaje (sirve para el modo historia). Título en
Play: "Trucardo · Truco argentino". appId **com.trucardo.app** (cambiable solo hasta la primera subida a Play).
Correo oficial (público, lo dio el usuario): trucardo.app@gmail.com (va en privacidad.html, con el nombre del
responsable que dio el usuario para la política). Dominio: **trucardo.com.ar**, registrado y pagado por el usuario en nic.ar el 11/12/2026 ($8.500 por año;
se renueva cada año, NIC avisa por mail; trucardo.ar también estaba libre y no se sacó). Zona agregada en Cloudflare (plan
Free, misma cuenta que el Worker) el 11/12/2026; nameservers riya.ns.cloudflare.com y vicky.ns.cloudflare.com
(se cargan en nic.ar → Delegaciones). Servidor en **https://api.trucardo.com.ar** desde el 12/12/2026: en el Worker,
Domains → Add Route `api.trucardo.com.ar/*` (zona trucardo.com.ar, fail closed; "Add Domain" decía "No zones match")
+ registro DNS AAAA `api` → `100::` con proxy (naranja). El secret FEEDBACK_URL ya apunta ahí. Web en
**https://trucardo.com.ar** desde el 12/12/2026 (Cloudflare Pages, ver Deploy). Falta: correo
(Email Routing) en el dominio y marca en INPI
(clases 9 y 41; búsqueda por nombre idéntico en portaltramites.inpi.gob.ar → MARCAS → Consultas, 11/12/2026: "No se
encontraron registros"; falta la fonética y registrarla antes de lanzar). Ya existen: Truco Argentino, Truco Blyts, Gran Truco Argentino, Truco Argento, Truco FJD.
Lo INTERNO sigue con el nombre viejo a propósito (no romper nada): repo y dirección de Pages /truco-libre/,
proyecto de Firebase truco-libre, Worker truco-libre-reportes, D1 truco-libre, claves 'truco-libre/v1/…', peer id
'truco-libre-CODE', name de package.json y el APK de prueba truco-libre-prueba.apk (link fijo).

Truco argentino 1v1 con dos juegos: **truco normal** (reparto al azar, contra la compu, mazo que se gasta; v0.7) y
**elección libre** (las 40 cartas a la vista, cada jugador elige qué carta tirar; el concepto original).
Reglas completas y vigentes: ver REGLAS.md (fuente de verdad; actualizarla con cada cambio de reglas).
MAPA.md (12/12/2026, pedido del usuario: "no sé casi nada de programación… me gustaría empezar a entender"): mapa
en lenguaje simple de piezas, servicios, carpetas y glosario. Actualizarlo si cambia una pieza grande. Al terminar
algo, explicarle en 1–2 líneas qué se tocó y por qué.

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
- `src/net/`: juego en red P2P. protocol.ts (NET_VERSION, definido en src/compat.ts: subirlo si cambia GameState o los mensajes; códigos de 5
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
  hipotéticas tienen tope OBLIG_LIMIT=12000 nodos. `npm test` tarda ~3,5 min (en contenedores lentos, 8 min y los
  tests de partidas libres pueden pasarse del tiempo: es la máquina, pasa igual en commits viejos).
- Valor de un marcador (ai/equity.ts, las 3 IA: normal.ts outcome, search.ts utility, team.ts outcome; no en "a 6
  exacto"): matchValue = (2·P(ganar la partida) − 1)·scale, con P de un modelo simple (cada mano uno de los dos se
  lleva 1–5 puntos) y scale tal que 1 punto al empezar ≈ 1. Antes era "ganar = 1000, si no la diferencia de puntos":
  yendo 25 a 5 quería un falta envido con 5 tantos (el 3% de ganar ya la partida pesaba más que quedar 25 a 10).
  wantsEnvido: querer un envido solo si supera a no querer por 0,25 (salvo que no querer pierda la partida). La
  pícara de la elección libre ya no quiere un falta envido de mentira (después no hay nada que asustar).
  Pendiente/futuro: más "psicología" (mentiras más finas, niveles de dificultad).
- Cantos de la IA 1v1 (12/12/2026, por reportes: tiraba el ancho en la tercera sin cantar truco, nunca subía a
  retruco ni al envido): trucoCall/envidoCall de normal.ts suponían un rival que ve todo (quiere solo si gana), y así
  cantar nunca convenía. Ahora el rival quiere siempre si le conviene y, si no, con BLUFF_ACCEPT_TRUCO [0,.15,.1,.08]
  / BLUFF_ACCEPT_ENVIDO .15. Medido con partidas compu nueva contra vieja (200 a 15, mismas cartas con lugares
  cambiados; script en el scratchpad h2h/): 145 de 200 (la vieja contra sí misma daba 104). El modelo de umbrales de
  tantos de la IA de equipos (ai/rival.ts) aplicado al envido 1v1 perdía 63 a 137: no usarlo ahí. Canta truco ~4
  veces por partida. Tests en ai.test.ts ("truco normal: cantar y subir").
  Fin de partida (reporte "va 29 y prefiere no quiero a cantar falta", aprobado por el usuario 12/12/2026): los
  márgenes fijos de normal.ts (0,3 envido, 0,05 truco, 0,25 de wantsEnvido) se multiplican por pointWeight
  (equity.ts: cuánto vale un punto ahora contra al empezar, 0,02–1; la IA de equipos no lo usa). Y al contestar un
  envido: si faltaPoints <= envidoNoQuieroPoints, el falta nunca es peor que no querer; si además ganarlo da la
  partida, se canta falta siempre. Medido contra la versión anterior: 101/200 a 15 y 56/100 a 30 (igual o mejor).
  Truco querido (reporte 61f80a8, 15/12/2026: "pudiendo matar mi dos en primera se guardó el 3"): weight() pesaba
  como fuerte solo al rival que había QUERIDO el truco; ahora también al que lo cantó y se lo quisieron
  (h.trucoLevel > 0). 101/200 contra la anterior (igual). La jugada del reporte NO cambia y está bien: con 3 + un 4
  o 5 de tercera, contra un 2, guardarse el 3 gana la mano 45% y matar 29% (cuenta exacta sobre las 630 manos
  posibles); matar conviene solo si el rival tiene ancho o siete bravo con más de 73%. Con un 6 o más alto, mata.
  Se le preguntó a Adriano si prefiere que mate igual (más "humano", pierde más).
  Retruco (mismo reporte; Adriano 16/12/2026: "en la última… tenía un 3 y si lo tiraba, ganaba… ¿Por qué no lo
  cantó?"): el historial es 1ª cortada (ganó Adriano con su 2), 2ª 5 de oro contra 10 de copa, 3ª 3 de basto contra 4
  de espada. Con el 3 la compu ganaba 7 de cada 10 y no subía, porque trucoCall suponía un rival que sabe cuándo pierde
  (no quiere 9 de 10). Ahora el rival decide con SUS cartas contra RIVAL_SAMPLES 16 manos posibles de la compu (pesadas
  como fuertes porque canta): quiere si le conviene, suave (ACCEPT_SOFT 0,35; con esa ventaja quiere 3 de cada 4), y
  nunca menos que BLUFF_ACCEPT_TRUCO. Medido contra la anterior: 100/200 a 15 y 59/100 a 30 (+338 puntos); canta
  truco ~35% más. Cada decisión tarda ~2 veces más (la compu igual espera 0,7 s). Test en ai.test.ts.
- `src/storage.ts` (dic 2026): TODO lo guardado pasa por acá (read/readWith/write/remove con StoreKey: game, config,
  team, teamconfig, net, home, prefs, sound, learn, anotador, feedback, inventory, progress, account; claves reales 'truco-libre/v1/<clave>', las de siempre).
  Lecturas sincrónicas de una copia en memoria (devuelve copias); escrituras en orden a un Backend (web: localStorage;
  Capacitor: Preferences, porque el sistema puede borrar el localStorage de la WebView). main.tsx hace initStorage()
  antes de mostrar. STORAGE_VERSION + MIGRATIONS para cambios de forma. No usar localStorage directo.
- `src/app/` (dic 2026, App.tsx partido): boot.ts (lo guardado + invitación ?sala, una vez; al VOLVER A ABRIR la app o
  el navegador —navegación que no es 'reload' según PerformanceNavigationTiming— una partida sin red sin terminar no se
  retoma sola: queda en m.parked y el inicio muestra "Seguir la partida" (Home ResumeCard); sigue guardada hasta
  empezar otra. Al recargar se sigue adentro como siempre; las de red se retoman siempre. Adriano 15/12/2026, en dev), net.ts (tipos Net/
  SavedNet, seatNames), useMatch (game/team/net/ready con refs sincrónicas, historial para deshacer, últimas opciones,
  useAutosave), useNet (anfitrión/invitado, retomar, lobby y avisos de conexión, guestSend), usePlay (empezar, jugar,
  deshacer —contra la IA vuelve a la última decisión humana—, abandonar), useComputer (worker de IA, turnos, señas y
  tantos de la compu, ritmo), useCoach, useLesson, useSettings (+useError), sounds.ts. Regla: lo que atiende
  mensajes de red o temporizadores usa solo refs y set* (puede ser de un render viejo). App.tsx (~170 líneas) solo
  arma y elige pantalla.
- App de Android (dic 2026): Capacitor 9 (capacitor.config.ts, carpeta android/ versionada; el CLI pide Node 24: acá
  está en /opt/node24/bin, en Actions se usa 24). appId com.trucardo.app (hasta 11/12/2026 fue com.trucolibre.app; no se cambia
  después de subirla a Play). src/native.ts: en la app el guardado va a @capacitor/preferences. app/useBackButton.ts (@capacitor/app):
  "atrás" cierra la última .modal/.sheet-backdrop (les hace click), en la partida abre el menú, en la sala pregunta,
  si no vuelve en el historial y en el inicio minimiza. Íconos/splash renderizados desde public/icon.svg (primer plano
  = las dos cartas al 70%, fondo = paño; splash sobre madera #3A2416). SystemBars style DARK (íconos claros).
  .github/workflows/android.yml: APK de prueba (artifact) en cada push; AAB firmado (artifact "trucardo-aab-play")
  si están los secrets ANDROID_KEYSTORE_BASE64 + ANDROID_KEYSTORE_PASSWORD (alias por defecto "upload" y la misma
  contraseña para la clave; ANDROID_KEY_ALIAS/ANDROID_KEY_PASSWORD solo si se cambia de clave); VERSION_CODE =
  run_number. Primera subida a Play: versionCode 50 = commit 5d509db (14/12/2026, prueba cerrada en revisión). La app
  trae el juego ADENTRO (webDir dist, sin server.url): queda fija hasta subir otra; la web y el APK de prueba sí se
  actualizan en cada push. Compatibilidad con versiones viejas de Play: no subir NET_VERSION ni cambiar la forma del
  estado de partida sin subir otra versión a Play; el Worker (se actualiza solo cuando el usuario pega worker.js)
  tiene que seguir aceptando lo que mandan las apps viejas; temporadas nuevas del pase van en la app (la vieja no
  las conoce). Cartel "¡Hay una versión nueva!" (pedido 14/12/2026, "como el clash royale, pidiendo actualizar la app
  para funciones online"; en dev): src/compat.ts tiene NET_VERSION (red) y API_VERSION (servidor; subirlas solo si la
  versión nueva deja de entenderse con la anterior). El Worker publica las suyas en GET /version (server/src/index.ts);
  src/update.ts + app/useUpdate.ts preguntan al abrir, al volver internet y al volver a la app (cada 1 h); si el
  servidor tiene números más altos: ui/UpdateNotice.tsx (una vez solo; después al tocar Crear sala/Unirme o la
  cuenta). Bloquea solo lo online: la cuenta no sincroniza (status 'outdated', lo ganado queda pendiente en el
  celular), no deja entrar con Google ni comprar con cuenta. "Actualizar" = link a la ficha de Play en la app,
  recargar en la web. En la sala: el rechazo por versión ahora lleva la versión del anfitrión (reject.v) y cada uno ve
  quién tiene que actualizar (versionClash en protocol.ts); al que está atrasado le sale el cartel. El worker.js con
  números nuevos se pega el día del lanzamiento DESPUÉS de publicar en Play. Probado con dos builds (NET 6 y 7) y un
  servidor falso; falta probar el link a Play en un Android real.
  Segundo nivel (aprobado 14/12/2026, "Sí, sumalo"): GET /version también trae `ultima` = APP_VERSION (package.json,
  define __APP_VERSION__ también en server/vite.config.ts); si es más nueva que la de la app (isNewer en compat.ts),
  ui/UpdateNotice.tsx UpdateBanner: cartelito arriba del inicio "Hay una versión nueva" [Actualizar] [✕], sin bloquear
  nada; "✕" guarda la versión en storage 'update' {later} y no vuelve por esa. Por eso en cada lanzamiento: subir
  la versión de package.json en dev antes de armar el AAB, y pegar el worker.js de esa versión el día del
  lanzamiento (después de publicar en Play). No se usó In-App Updates de Play (plugin nativo, sin probar acá).
  Lo sin conexión SIEMPRE abierto (14/12/2026, "las funciones offline, como el anotador, siempre te deje abrirlas, y
  las competitivas deban estar actualizadas"): con red/api atrasados, al cerrar el cartel grande queda el
  UpdateBanner kind 'vieja' ("Actualizá Trucardo para jugar en red…"; ✕ lo esconde hasta volver a abrir la app);
  useUpdate().banner decide 'vieja' / 'nueva' / nada. Release sin minificar (minifyEnabled false, igual que el APK de prueba; R8 sin probar en un celular).
  Clave de subida de Play (upload key) creada el 14/12/2026 en el contenedor y entregada al usuario (PKCS12, alias
  upload, vence 2054, CN=Trucardo; SHA-1 40:FB:F8:B8:E0:0F:A5:76:3A:7C:C5:F9:4D:0E:E8:02:0F:ED:21:92). NUNCA va al
  repo (.gitignore: *.jks); la guarda el usuario. Play firma con su propia clave (Play App Signing): para el login con
  Google en la app de Play hay que agregar en Firebase el SHA-1 de "Certificado de la clave de firma de apps" (Play
  Console > Integridad de la app); si se pierde la de subida, se pide cambiarla ahí.
  APK de prueba con link fijo (pedido dic 2026, el usuario no podía bajar el artifact desde el iPhone):
  https://github.com/chitta456/truco-libre/releases/download/prueba/truco-libre-prueba.apk (release "prueba",
  prerelease, se pisa en cada push; deja de ser público si el repo pasa a privado: entonces servirlo desde la web).
  Firmado con android/app/debug-prueba.keystore (versionado, clave "android"; NO es la de Play) para que cada APK se
  instale encima del anterior.
  Sin Android SDK en el contenedor: no se compila acá.
- Reportes "¿Algo que debamos mejorar?" (pedido dic 2026: que el jugador no salga de la app, solo toque Enviar):
  ítem en el menú de la partida (GameMenu, solo si FEEDBACK_URL no está vacío) -> ui/FeedbackModal.tsx (mensaje,
  contacto opcional, campo trampa para robots) -> src/feedback.ts hace POST a un Cloudflare Worker
  (server/src/reportes.js, tests en reportes.test.js; el Worker es server/worker.js GENERADO, ver Cuentas; deploy.sh
  con la API de Cloudflare) que lo manda por mail con Resend (gratis: 100/día, 3000/mes; sin dominio propio sale de
  onboarding@resend.dev y solo llega al mail de la cuenta de Resend). Secretos del Worker RESEND_API_KEY y REPORT_TO
  (los carga el usuario en el panel; el mail del usuario NUNCA en el repo). Adjunta versión (__APP_VERSION__ de
  package.json + __BUILD_ID__ = commit, definidos en vite.config.ts), plataforma, userAgent (trae el modelo en
  Android), pantalla, idioma, modo, mano, red y últimas 8 líneas del log. Sin internet / 429 / 5xx: queda en
  storage 'feedback' (máx. 20) y se reintenta al abrir y con el evento 'online'. CORS: github.io, https://localhost
  (Android), capacitor://localhost (iOS), localhost:5173/4173. Límite opcional 3 por minuto por IP (binding LIMITER).
  La dirección entra al compilar por VITE_FEEDBACK_URL: en Actions sale del secret del repo FEEDBACK_URL (la carga el
  usuario en GitHub; el proxy de este contenedor no deja tocar secrets). Pruebas locales: el Worker corre en Node con
  un Resend falso. Publicado (dic 2026) desde el panel de Cloudflare: Worker truco-libre-reportes en el workers.dev de
  la cuenta del usuario, que lleva su nombre: NO escribir esa dirección en el repo; el usuario aceptó que vaya dentro
  de la app mientras la prueben amigos y familia, y la quiere sacar más adelante (dominio propio). En esa cuenta está
  "tera", otro proyecto del usuario: no tocarlo ni cambiar el subdominio. Para actualizar el Worker: `npm run build:server` y pegar
  server/worker.js en "Edit code" del panel, o deploy.sh con un token. Sin el binding LIMITER por ahora. Desde el
  contenedor no se llega a workers.dev (proxy): lo prueba el usuario. Desde el 12/12/2026 la app usa
  https://api.trucardo.com.ar (GET / responde {"ok":true,"servicio":"reportes de Trucardo"}); el workers.dev sigue
  prendido para los APK instalados antes: apagarlo antes de lanzar.
  Con dominio propio: verificarlo en Resend y poner REPORT_FROM (o pasar a Cloudflare Email Service).
- Mazo en primera (pedido dic 2026 por el formulario de reportes): irse al mazo con bazas.length 0, trucoLevel 0 (sin
  truco querido), envido 'none' y sin flor cantada -> envidoAward de 1 para el otro (mazoGivesEnvido en game.ts;
  endHand de team.ts). REGLA FIJA desde el 12/12/2026 (el usuario: "que no sea opción, que sea fijo"; se jugó una
  partida en red con la opción apagada en el celular del que creó la sala): GameConfig/TeamConfig.mazoEnvido quedó
  solo por partidas guardadas y no se mira. NET_VERSION 5. Los reportes ahora mandan también la fase de la mano y los puntos (un reporte
  "después de un mazo" mostraba solo "Mano 1 · es mano Pedro": el motor SÍ anota el mazo; lo más probable es que
  se haya deshecho la jugada o empezado otra partida antes de mandarlo).
- Tienda e inventario (pedido dic 2026: "que todos tengan infinitas monedas porque son los que van a probarla"):
  src/shop.ts (CATALOG: 6 mazos, 6 dorsos, 6 manteles; lo de precio 0 se tiene siempre; comprar descuenta
  monedas (hasta dic 2026 fueron infinitas para la prueba); storage 'inventory' {coins, owned: ['mantel:azul'…]}; usable() vuelve a lo de
  por defecto si lo elegido no se tiene). Lo que se usa va en prefs: cardStyle (= id del mazo), dorso, mantel.
  ui/Shop.tsx en Personalizar: Tienda | Inventario, Cartas | Dorsos | Manteles, ficha con muestra y "Comprar por"
  -> "Usar ahora". Ajustes > Aspecto muestra solo los mazos que tenés. Mazos nuevos = el dibujado con otros colores
  (.card.style-antiguo/acuarela/noche/lujo en styles/shop.css); dorsos: CardBack lee DorsoContext (back-<id>, dibujo
  propio en BackPattern); manteles: html[data-mantel] cambia --mesa-hi/--mesa/--mesa-dark/--mesa-texture/
  --mesa-pattern (los usan .game y .sheet; .mantel-swatch para las muestras). Todo local: en red el otro no ve tus
  cosas. Precios (dic 2026, con monedas reales): mazos 600/800/1200/2000, dorsos 300–1500, manteles 400–1800.
- Economía (dic 2026; pedido: "que jugar siempre sea accesible, pero que no sea súper sencillo conseguir todo
  jugando, sino nadie pagaría"; se terminaron las monedas infinitas): src/rewards.ts (puro, con tests):
  gameFacts/teamFacts sacan lo que pasó al terminar cada mano (envido ganado/querido/cantos/tus tantos, truco
  querido, no quiero) y cada partida (ganada, puntos, rival calculadora/picara/red); nada en el mismo celular
  (me null) ni en las lecciones; pica-pica cuenta solo la partida. applyFacts: monedas por partida (matchCoins),
  3 desafíos del día (dailyFor(fecha local): uno por dificultad de CHALLENGES, 40/70/100) y logros (ACHIEVEMENTS
  sobre Stats). 'progress' en storage {stats, daily, claimed, seen}: seen = últimas 60 manos contadas (clave número
  de mano + tus cartas), así deshacer y volver a jugar no paga dos veces. app/useRewards mira m.game/m.team y suma
  al inventario (+ avisos .toast arriba, 3,2 s). ui/Rewards.tsx: DailyStrip en Jugar (monedas + "x de 3 hechos") ->
  pantalla 'desafios' de Home; Toasts. START_COINS 300 (alcanza justo para lo más barato); STORAGE_VERSION 2:
  migración que suma 300 a los inventarios de la prueba (lo comprado queda). La tienda dice "Te faltan 🪙 N".
  Todo local: se puede hacer trampa tocando el localStorage; con cuentas pasa al servidor.
  Más fuentes de monedas decididas: video de publicidad solo si el jugador quiere (AdMob) y comprarlas con plata
  (Play Billing). Las dos después de las cuentas.
- Cuentas (pedido dic 2026: "si pueden loguearse con Google sería lo más cómodo"; implementado dic 2026):
  Firebase Authentication con Google + el mismo Worker de Cloudflare con D1 (binding DB). Opcional: sin cuenta todo
  sigue local. Firebase: proyecto truco-libre (plan Spark gratis; no pasar a Blaze, pide tarjeta); config pública
  en src/account/config.ts (FIREBASE_CONFIG, GOOGLE_WEB_CLIENT_ID 493645088751-318m7…; NO son secretos). App
  Android con SHA-1 del APK de prueba (debug-prueba.keystore, alias androiddebugkey; registrada para com.trucolibre.app;
  com.trucardo.app con el mismo SHA-1 agregada por el usuario en Firebase el 11/12/2026)
  63:B4:EA:00:FA:7F:05:04:B5:E2:35:D4:D5:08:15:1B:52:93:A3:C5 (la de Play se agrega aparte cuando exista).
  Cliente: account/auth.ts (Firebase JS 13 con import() perezoso; web signInWithPopup; Android plugin
  @capgo/capacitor-social-login (Credential Manager, solo webClientId) -> idToken -> signInWithCredential),
  account/api.ts (POST /cuenta entrar, /cuenta/hechos, /cuenta/compra, DELETE /cuenta; Bearer = ID token de
  Firebase; ACCOUNTS_URL = FEEDBACK_URL + /cuenta), account/sync.ts (storage 'account' {uid, name, synced, pending
  (hechos sin mandar, máx. 300), poke}; sync en tandas de 50; withPending muestra servidor + lo pendiente).
  app/useAccount.ts: useRewards le pasa los hechos nuevos (FactsSink) -> cola -> sync; sincroniza al abrir y con
  'online'; compras con cuenta las cobra el servidor (Shop onBuy async, "Comprando…"); sesión vencida -> "Volver a
  entrar". ui/Account.tsx (AccountCard arriba de la tienda en Personalizar: Continuar con Google / Cerrar sesión /
  Borrar mi cuenta). Se ve solo si hay FEEDBACK_URL.
  Página web de borrado (la pide Google Play; 13/12/2026): https://trucardo.com.ar/borrar-cuenta = segunda página
  del build (borrar-cuenta/index.html + src/borrar/main.ts, sin React; vite.config.ts rolldownOptions.input main +
  borrar, por eso el bundle del juego se llama main-*.js). Entrar con Google (signInWithGoogle) -> "Borrar mi cuenta"
  = DELETE /cuenta + deleteFirebaseUser + salir; si el juego de ese navegador tenía esa cuenta, borra 'account' del
  storage. Si no puede entrar: mail a trucardo.app@gmail.com, asunto "Borrar mi cuenta de Trucardo", en 7 días.
  privacidad.html: sección 3 #borrar-cuenta (fecha 13/12/2026). Dominios autorizados en Firebase (verificado
  13/12/2026 con GET identitytoolkit.googleapis.com/v1/projects?key=<apiKey pública>): localhost,
  truco-libre.firebaseapp.com, truco-libre.web.app, chitta456.github.io, trucardo.com.ar (no www).
  Servidor: server/src/ (TS; index.ts reparte, cuentas.ts, token.ts verifica RS256 con las claves de Google,
  reportes.js) usa src/rewards.ts y src/shop.ts (cleanProgress/sanitizeFacts/cleanInventory) -> `npm run
  build:server` genera server/worker.js (versionado; volver a generarlo si cambian reglas de monedas o el server).
  Tabla cuentas(uid, coins, owned, progress, day, day_coins, version…) se crea sola; versión optimista. Al crear
  la cuenta importa lo local (monedas hasta 2000). Monedas de partidas topeadas a 500/día; fecha del desafío ±1 día
  de UTC y nunca para atrás. Sigue confiando en lo que el cliente dice que pasó (validado y topeado): para que sea
  a prueba de trampas, las partidas tendrían que correr en el servidor. No guarda nombre ni mail. Tests con D1
  imitado (server/src/testing.ts, node:sqlite) y fakeGoogle. D1 + binding DB + worker.js: los hizo el usuario el
  11/12/2026; anda en la web, en el APK (Samsung) y desde el ícono del iPhone. Antes de eso, el 11/12/2026 el login con Google ya andaba en la web, pero el Worker publicado
  seguía siendo el viejo (sin /cuenta: el preflight no deja pasar Authorization) y no había base truco-libre. La app
  decía "Sin conexión"; ahora, si falla con internet, dice "El servidor no responde". Para diagnosticar: el
  conector de Cloudflare de esta sesión puede LEER (workers_get_worker_code truco-libre-reportes,
  d1_databases_list; ahí también está tera-db, que es de tera: no tocarla). No publica código ni bindings.
  Regla (11/12/2026, la web quedó en blanco en la PC con la cuenta abierta): la app puede ser más nueva que el
  Worker publicado; withPending (sync.ts) pasa SIEMPRE lo del servidor por cleanInventory/cleanProgress. Un campo
  nuevo en Progress tiene que tener valor por defecto en cleanProgress. ui/Crash.tsx (CrashGuard en main.tsx): si
  algo falla al dibujar muestra el error y "Recargar" en vez de una pantalla vacía.
- Login desde el ícono del iPhone (web app instalada; 11/12/2026 el usuario reportó "Entrando…" para siempre en
  un iPhone 11; en Android anduvo): ahí el popup de Firebase se abre en Safari y no puede devolver el resultado.
  account/handoff.ts: si navigator.standalone, la app abre Google por su cuenta (response_type=id_token, nonce,
  state = id.clave; redirect_uri = carpeta de la app) en otra ventana; la vuelta (main.tsx parseReturn ->
  ui/GoogleReturn.tsx, en Safari) cifra el token con AES-GCM y lo deja en el Worker (POST /cuenta/traspaso, sin
  sesión, tabla traspasos, 10 min, server/src/traspaso.ts); la app lo retira (/cuenta/traspaso/buscar, una vez,
  cada 2,5 s y al volver), revisa el nonce y entra con signInWithIdToken (como Android). Storage 'login' = entrada
  pendiente (sobrevive a una recarga). Si window.open falla, la app misma va a Google (here) y usa el token directo.
  Botón Cancelar mientras entra. Requiere https://chitta456.github.io/truco-libre/ en "URIs de redireccionamiento
  autorizados" del cliente web de Google (lo agrega el usuario). Probado simulado (Playwright con
  navigator.standalone y Safari como otro contexto) y CONFIRMADO por el usuario en su iPhone 11 real (11/12/2026,
  con la URI agregada en Google y el worker.js nuevo pegado).
- Pase de temporada (dic 2026; pedido: "camino gratis de prueba" + reglas para armar los próximos y lanzar con
  varios ya hechos). Metodología completa: PASES.md (leerla antes de crear una temporada). src/pass.ts (puro, lo usa
  también el servidor): PASS_LEVELS 30, matchXp (15/30/6 = 15/30/6, ganar x2), DAILY_XP [40,60,80], Season {id,
  name, short, theme, start, end (excluido), levelXp 300, free[30], premium?, star?, items}, seasonAt/levelFor/
  freeItemsUpTo/unlockText. src/seasons/: un archivo por temporada (t0-beta.ts = modelo; tools.ts track()), lista en
  index.ts (NUNCA borrar una pasada: sus artículos siguen en el inventario). src/looks.ts: los cosméticos de
  temporada son DATOS (DeckLook = colores del dibujado por palo + sello; DorsoLook = colores + dibujo de
  DORSO_PATTERNS; MantelLook = 3 tonos + textura + dibujo) -> variables CSS (deckVars/dorsoVars/mantelVars; reglas
  .deck-data/.back-data en styles/shop.css); validLook los valida en pass.test.ts. shop.ts: CATALOG = STORE (lo que
  se vende) + artículos de temporadas (price 0 + unlock = cómo se consigue; forSale() false, buy y el servidor los
  rechazan). rewards.ts: Progress.pass {season, xp, level}; applyFacts suma XP y paga cada nivel una vez (Gain con
  item, source 'pass'); al cambiar de temporada vuelve a 0; sin temporada activa no suma. UI: ui/Pass.tsx
  (PassStrip arriba de los desafíos en Jugar -> pantalla 'pase' de Home: estrella, nivel, camino gratis, cómo se
  gana). Servidor (cuentas.ts): recalcula XP/niveles y entrega los artículos; al crear cuenta topea la XP importada
  a 3000 y rearma los artículos de temporada desde el nivel. Regalo de la beta: BETA_GIFT 'mazo:fundador' (estrella
  de la T0, "Fundador", sello FUNDADOR abajo a la izquierda) lo da el servidor al entrar con Google salvo variable
  del Worker REGALO_FUNDADOR = "no" (cortarlo al lanzar; decisión del usuario: "hasta que lo corte yo"). Premium:
  propuesto en PASES.md, sin implementar (necesita Play Billing). Config remota de temporadas (bajarlas del
  servidor sin actualizar la app): pensada, postergada; hoy van en la app y en worker.js.
- Amigos (15/12/2026, en dev; decisiones de Adriano en LANZAMIENTO.md "Próxima versión"): solo con cuenta. Compartido
  app/servidor: src/friends.ts (cleanName 2–20, searchKey sin tildes, código de amigo de 6 letras, ChallengeRules
  {points 15|30, flor}, FriendsState, CHALLENGE_TTL_MS 2 min, ONLINE_MS 90 s). Servidor server/src/amigos.ts
  (rutas POST /cuenta/amigos…, tablas perfiles/amistades/bloqueos/retos/partidas_amigos creadas solas; "conectado" se
  escribe como mucho cada 45 s; 5 retos por minuto; bloquear no avisa; borrar la cuenta borra todo eso). Cliente:
  account/friendsApi.ts, app/useFriends.ts (pregunta cada 15 s, 60 s jugando, 3 s esperando un reto y 4 s en el
  inicio si algún amigo está conectado y sin jugar —EVERY_READY_MS; Adriano 17/12/2026: el reto tardaba 10–20 s en
  llegar, ahora ~3 s—; pausa con la app oculta; 'online' pregunta ya), ui/Friends.tsx (FriendsPanel arriba de "Sala con código" en Con amigos;
  FriendSheet con .over-tabbar z 22; ChallengeModal). Retar = hostRoom(config, RetoLink) -> con el código de la sala
  POST retar; el amigo acepta -> joinRoom(sala, nombre, RetoLink). El que reta ve un cartel en el medio
  (Lobby ChallengeWait, 17/12/2026, Adriano: "la envías y queda en nada… parece que se trabó"): pasos Enviado → Que
  acepte → ¡A jugar!, "Esperando que X acepte…", cuenta regresiva de 2 min, "Cancelar el reto"; tocar afuera no hace
  nada y el atrás de Android pregunta. useFriends.accepted (state.mine 'aceptado') muestra "¡X aceptó! Entrando…". Net host/guest llevan reto {id, code, name,
  played}; al terminar cada partida las dos puntas mandan resultado (reto, n) y el servidor cuenta la primera.
  Link ?amigo=CODE (takeFriendLink en boot; Home abre "Con amigos"). Links que se mandan desde la app: links.ts
  publicBase() (en Android la página propia es https://localhost: antes los links de sala salían rotos; la 50 los
  tiene rotos). Prueba de punta a punta: e2e/amigos.cjs + e2e/amigos-server.ts (Worker real en Node con D1 en
  memoria y fakeGoogle; GET /token?uid=) + build con VITE_TEST_AUTH=1 (auth.ts idToken lee localStorage
  'prueba/token'; las builds normales no lo traen, verificado). Corre en e2e.yml (mide que el reto llegue solo en < 7 s). Escala: polling = ~240 pedidos por hora por jugador
  con la app abierta, ~900 con un amigo conectado (plan gratis de Workers: 100 000 por día).
  AVISOS (fase A de ESCALA.md, 17/12/2026, Adriano: "Si"; en dev, sin lanzar): server/src/buzon.ts = Durable Object
  `Buzon` por uid (binding BUZON, migración new_sqlite_classes ["Buzon"], exportado en index.ts) con WebSocket
  hibernable. GET /cuenta/amigos/avisos (cuentas.ts): token de Firebase como 2º subprotocolo ['trucardo', token]; el
  Worker lo pasa al buzón con X-Uid (sin el token). notifier: el Worker avisa {"t":"amigos"} en pedir/responder
  (aceptar)/borrar/retar/reto, NUNCA al bloquear, y solo si perfiles.ws = 1 (no despierta buzones de gente sin
  WebSocket). Presencia: perfiles.ws (ALTER) = 1 con el primer socket, 0 al irse el último; alarma cada 5 min corta
  sockets sin ping en 90 s; online = (ws=1 y visto < 30 min) o visto < 90 s; con ws=1 "visto" se reescribe cada 20
  min (no cada 45 s). El estado trae push: true si hay BUZON. Cliente (useFriends): con push abre el WebSocket (ping
  cada 30 s, lo cierra con la app oculta, reintenta 1/3/10/30/60 s); pregunta cada 60 s con la lista de amigos a la
  vista (FriendsPanel → viewing()), 5 min si no, 20 s esperando un reto; sin push (servidor sin buzón, como
  producción hasta el lanzamiento) quedan los tiempos de antes. Pruebas: server/src/buzon.test.ts (fakeBuzones en
  testing.ts), e2e/amigos-server.ts atiende WebSocket de verdad (GET /stats cuenta pedidos, /cortar corta los
  sockets, NO_PUSH=1 sin buzón); amigos.cjs mide: reto en 0,4 s (antes 2,7), 0 pedidos de estado en 12 s con 3
  personas (antes ~9), reconexión sola. e2e.yml corre amigos con y sin avisos. Subida: la hace el canal de Trucardo
  por la API (bindings + migración, server/README.md "Avisos").
  Revisión aparte (subagente revisor, 17/12/2026): 1ª pasada NO APRUEBO → arreglado: ws=1 en CADA accept (con
  try/catch; si D1 falla cierra 1011), solo cuentan sockets con readyState 1 (Cloudflare puede dejar cerrados en la
  lista), prune también al avisar, revisión cada 10 min y deleteAlarm al irse el último, offline() vuelve a mirar si
  entró otro, irse no toca "visto"; avisos con ctx.waitUntil (Deps.defer: la demora no delata quién está conectado),
  /borrar avisa solo si borró algo; cliente: reintentos 1/3/10/30/60/120 s con azar y sin rendirse (vuelve a empezar
  tras 60 s estable), sin "pong" en 10 s se da por muerta, pedidos numerados (una respuesta vieja no pisa una nueva),
  oculta cierra a los 30 s, lo que llega oculta se pide al volver, si a los 5 s de volver no abrió pregunta igual,
  espera más tras errores, el reto se esconde a los 2 min de visto. 2ª pasada: APRUEBO. Falta probar en
  trucardo-prueba (101 + subprotocolo por el Worker, pong de la auto-respuesta, modo avión 3 min, salir y volver,
  duración GB-s del DO en métricas) antes de pasar a main.
  Si ya te retó, no se lo puede retar (0.1.1, Adriano 17/12/2026: "como en clash Royale, que bloquea ese botón,
  sino se superponen las notificaciones"): useFriends.challengeFrom(code) = su reto pendiente (aunque hayas cerrado el
  cartel: `later` va aparte de `answered`); en la lista dice "te reta" + "Aceptar" en vez de "Retar" y la hoja muestra
  "X te está retando" (Aceptar su reto / No, gracias). Servidor: /retar inserta con INSERT…SELECT…WHERE NOT EXISTS (una
  sola sentencia: si se retan a la vez entra uno) y si el otro ya te retó da 409 "X ya te está retando: aceptá su
  reto." (el que retó ve el mensaje al cerrarse la sala); el reto anterior se cancela recién después de insertar
  (rowid menor que el nuevo: si la misma cuenta reta dos veces a la vez, queda el último). Revisión aparte
  (subagente, 17/12/2026): APRUEBO; sus menores ya aplicados. worker.js de dev con esto: sha256 1e5f35b6…b1e7
  (incluye la fase A; ninguno de los dos subido todavía a trucardo-prueba).
  "El reto vuelve a tardar 10–20 s" (18/12/2026, Adriano con trucardo-prueba ya con BUZON, iPhone 11 web del ícono ↔
  web en la PC, en los dos sentidos). Revisado con la API de Cloudflare (solo lectura): el worker de trucardo-prueba
  es el de dev (sha 1e5f35b6…b1e7, bindings BUZON + DB). Métricas (GraphQL httpRequestsAdaptiveGroups, host
  api-prueba): la PC abrió el WebSocket (101) y el iPhone NUNCA pidió /cuenta/amigos/avisos; iPhone → PC llegó en ~1
  s, PC → iPhone en 11 s; el iPhone preguntaba cada 15–18 s = código de ANTES del 17/12 16 h (345c5a5). Causa: la web
  desde el ícono del iPhone retoma la página en memoria y no se vuelve a cargar (corría la versión de un día antes).
  Arreglo en dev: la web se pone al día sola (src/webUpdate.ts + app/useWebUpdate.ts; vite.config.ts escribe
  version.json {build, version} con el mismo BUILD_ID): pregunta al abrir, al volver a la app, al volver internet y
  al volver al inicio (cada 30 s como mucho, tiempo límite 8 s) y recarga solo en el inicio sin nada a medio hacer
  (sin partida, sala ni invitación, lección, reto en pantalla, pedido de amigos, login ni link de amigo); una vez por
  versión publicada y pestaña (sessionStorage 'trucardo/recargada'); la recarga sola cuenta como abrir la app
  ('trucardo/recarga-sola' → boot.ts: la partida contra la compu se ofrece, no se retoma). En Android no hace nada (el
  juego va en el APK). Para ver qué corre: "Versión X · commit" al pie de Personalizar y ⚡ al lado de "Amigos" con el
  WebSocket abierto. La revisión aparte encontró otra demora: con la pantalla apagada iOS congela los temporizadores,
  el cierre de los 30 s no corre y el WebSocket queda muerto sin aviso (el buzón lo da por vivo 90 s; el ping lo
  descubre a los 10 s): ahora, si estuvo oculta 30 s o más, al volver abre otro (useFriends, hiddenAt). accept deja
  busy hasta entrar a la sala. Pruebas: webUpdate.test.ts, amigos.cjs (⚡ y pantalla apagada), script de navegador
  (no recarga en partida, recarga al volver al inicio, sigue ofreciendo la partida guardada). Revisión aparte
  (subagente): 1ª NO APRUEBO (invitación de ?sala= y partida guardada) → arreglado; 2ª APRUEBO (su menor: busy
  mientras va el "cancelar" del reto, aplicado). Sin cambios de servidor.
  Escala: version.json es estático (Pages), 5–20 pedidos por jugador por hora, sin Worker ni D1; cada publicación
  recarga a cada jugador web una vez (~3–4 pedidos al Worker y 2 escrituras D1 por jugador). Ojo: deploy.yml publica
  en cada push a main, también los de solo documentos (pendiente en LANZAMIENTO.md).
- Servidor de prueba (15/12/2026, Adriano: "Servidor de prueba"; lo publicado no se toca hasta lanzar): Worker aparte
  `trucardo-prueba` con su propia base D1 `trucardo-prueba`, en https://api-prueba.trucardo.com.ar (route + DNS AAAA
  `api-prueba` → 100:: con proxy, como api). Pasos en server/README.md. La web de prueba (pages-prueba.yml, en main)
  y el APK de prueba (android.yml) compilan con VITE_SERVER_URL = esa dirección: cuentas, amigos y GET /version van
  ahí (account/config.ts SERVER_URL); los reportes siguen yendo a FEEDBACK_URL (el de siempre, que tiene Resend). El
  AAB de Play se arma con una segunda build SIN VITE_SERVER_URL (servidor de siempre). Cada vez que cambia
  server/worker.js en dev, hay que pegarlo en trucardo-prueba (el de siempre, recién el día del lanzamiento).
  ARMADO el 15/12/2026 por el canal de Trucardo con su conector de Cloudflare (a pedido de Adriano): D1 y Worker
  trucardo-prueba (binding DB, sin Resend ni LIMITER), ruta y DNS; Adriano confirmó /version. Subido el worker.js de
  dev con sha256 57af9b9e…c590 (comparar con `sha256sum server/worker.js`). Para subir uno nuevo: avisarle al canal.
  15/12/2026: worker.js nuevo en dev (perfiles.sala para "Mirar" desde amigos), sha256 df11c640…72bc7: SUBIDO a
  trucardo-prueba por Adriano (16/12/2026: "ya está subida y funciona"). Los canales de Cloudflare terminaron: el
  próximo lo pega Adriano o un canal nuevo.
- Reacciones (15/12/2026, Adriano; en dev): src/reactions.ts = lista FIJA (8 emojis, 8 frases con "¡Tomá!" en vez de
  "¡Te la di!", 6 stickers dibujados en ui/Stickers.tsx con animación CSS); nada de chat libre (condiciones de Play).
  Ids estables ('e:risa', 'f:toma', 's:mate'…): más adelante, paquetes por monedas. Red: GuestMsg/HostMsg {t:'react'}
  (parse valida contra la lista; la 50 ignora mensajes desconocidos, sin subir NET_VERSION); el anfitrión reenvía a
  todos en equipos y deja pasar una cada 2,5 s por invitado. app/useReactions.ts: una cada 3 s (botón 😀 apagado),
  "Silenciar al rival / a los rivales" por partida, la compu reacciona a veces (aiReaction al terminar la mano,
  "¡Suerte!" al empezar, aiReply 1 de cada 4 a lo tuyo); no en el mismo celular ni en las lecciones. UI: botón 😀 a la
  derecha de la cabecera del turno, ReactSheet (hoja), ReactionPop en la mesa (1v1: a la derecha, arriba el rival y
  abajo vos; equipos: sobre el asiento). Probado en regress.cjs (contra la compu, red 1v1 con silenciar, red 2v2).
- Mirar / modo espectador (15/12/2026, Adriano; en dev): solo partidas en red. Se entra con el código ("👀 Mirar" al
  lado de "Unirme" en Con amigos) o desde la lista de amigos ("👀 Mirar" si el amigo juega en una sala que deja).
  Hasta 4 (MAX_WATCHERS); el que crea la sala decide (switch "Dejar mirar" en la sala, prendido por defecto; apagarlo
  saca a los que miran). Red: GuestMsg {t:'watch'} (la 50 no lo conoce: no contesta y el que mira ve a los 10 s "No se
  puede mirar esa partida…"); el anfitrión guarda a los que miran aparte (HostSession watchConns; no ocupan lugar) y
  les manda redactWatch (1v1) / redactTeam(s, -1) (equipos): sin manos, sin semilla, sin señas ni votos; 'state'
  lleva watchers (nombres; null = no deja mirar; opcional, la 50 lo ignora); reject 'nowatch'/'full'. Sin subir
  NET_VERSION. Net role 'watch' (useMatch: me null, watching; no juega la compu ni suma monedas; se retoma al recargar
  como un invitado). Pantalla del que mira: la mesa desde el lugar del que creó la sala, WatchBox en lugar de las
  cartas ("Dejar de mirar"), equipos como "Equipo de X". Todos ven "👀 N" en la cabecera del turno (tocándolo, los
  nombres). Los que miran mandan SOLO emojis (el anfitrión lo controla; lugar WATCH_SEAT0 + n), que se ven a la
  izquierda de la mesa con el nombre (WatcherPops). Amigos: la app manda watch = código de la sala con el estado
  (useFriends watchCode: en partida en red que deja mirar); el servidor lo guarda en perfiles.sala (columna nueva:
  FRIENDS_ALTER hace ALTER TABLE al arrancar e ignora el error si ya está; va en la misma escritura que "conectado") y
  se lo muestra solo a los amigos mientras juega. Probado en regress.cjs (1v1: mirar, emojis, dejar de mirar; 2v2:
  sala que no deja y "Equipo de").
- Avisos de conexión (dic 2026): session.ts HINT_SERVER (no llega al servidor de encuentro, desde el 2º intento) y
  HINT_DIRECT (el invitado no abre la conexión directa en 12 s: típico con datos móviles sin TURN); callback onHint
  -> useNet `hint` -> Lobby (.net-hint) o debajo del .net-banner en la partida. Se borra al conectar.
- Modo avión en una partida en red (18/12/2026, Adriano con f076989: iPhone 11 web del ícono, que había creado la
  sala, contra la PC). Pasaba: (1) al sacar el modo avión el iPhone seguía con "Se cortó la conexión con…" y no
  volvía nunca; (2) la PC nunca se enteró del corte. Causas en session.ts: el anfitrión, sin internet, destruía el
  Peer y armaba otro con OTRO token; el servidor de PeerJS guarda la registración vieja hasta 90 s (alive_timeout de
  peerjs-server) y contesta ID-TAKEN; como la sala no era "resuming" se mudaba a otro código y el invitado no la
  encontraba más. Y sin aviso del otro lado WebRTC tarda 30 s o más en cerrar (PeerJS cierra recién con ICE "failed").
  Además, el servidor real NO manda OPEN si se vuelve con el mismo token y la registración vieja sigue (no llega el
  'open' de PeerJS). Arreglo: token fijo por sala (roomToken, sessionStorage 'trucardo/sala/<código>': sobrevive a
  recargar; se borra al cerrar la sala); una vez abierta el código no cambia y ante errores del servidor de
  encuentro no se destruye el Peer (keepAlive vuelve con mismo id y token: 1, 2, 4, 8, 10 s; enseguida con 'online'
  y al volver a la pestaña); watchIce: ICE "disconnected" 3 s = conexión cortada (anfitrión: ausente; invitado:
  reconectando), sin mensajes nuevos (anda con la 50); el invitado sin servidor de encuentro arma otro Peer
  (renew: uno nuevo siempre recibe OPEN) y no espera al viejo; reintentos de conexión directa a los 7 s si ya anduvo
  (12 s la primera vez). Invitado 1v1: "Se cortó la conexión con <anfitrión>. Reconectando…". mini-peer.cjs no manda
  OPEN al volver con el mismo token (como el real). Pruebas: src/net/session.test.ts (PeerJS de mentira; 6 de 9
  fallan con el código anterior) y e2e/avion.cjs (modo avión real: anfitrión en otro Chromium como usuario "avion",
  iptables + `ss -K` del socket de encuentro; solo con root, no en CI): la PC ve el corte en ~9 s, el anfitrión
  también, y al sacar el modo avión vuelven en ~2 s con el mismo código; con el código anterior ninguno se enteraba y
  la partida no seguía. Sin cambios del servidor propio. Sigue pendiente lo de PUBLICACION.md etapa 0 (servidor de
  encuentro propio + TURN).
  Revisión aparte (subagente, 18/12/2026): APRUEBO con menores, aplicados: "ocupado" después de abrir espera 3 s
  (hasta 60 veces); connect() cancela el reintento en camino y no rehace una conexión abierta; un peer nuevo sin
  'open' en 15 s se reemplaza (START_MS); el invitado arma peers con espera creciente (3, 6, 12, 15 s; `gen` evita
  peers duplicados) y 'online'/volver a la app lo apuran; serverTries vuelve a 0 con cada conexión (el servidor no
  manda OPEN al volver con el mismo token); token con crypto.getRandomValues y guardado en la instancia; HINT_DIRECT
  también después de 3 intentos fallidos; esperas con 20% de azar; volver después de 20 s oculta rehace la conexión
  con el servidor de encuentro (iOS congela la página y el WebSocket puede estar muerto sin aviso). De antes: el
  invitado marcado cerrado por "chau"/rechazo no soltaba el peer (close() salía sin destruirlo): arreglado. 2ª pasada:
  APRUEBO; sus menores aplicados: el invitado arma su propio id ('truco-libre-g-<hex>', sin GET /id: un peer
  reemplazado antes de abrir no deja una conexión sin dueño), HINT_DIRECT recién a los 6 intentos (~1 min) si ya
  anduvo, 60 reintentos de "ocupado" solo si la sala ya abrió o se retoma. Ojo: si el ANFITRIÓN tiene la 50 o la web
  lanzada, lo de la sala que cambia de código sigue hasta que actualice.
- Galaxy A06: lento y sin voz en la app (22/12/2026, Adriano con la 0.2.0 878822f en un SM-A065M, gama baja, Android
  15, WebView 159, 384×853 @1.875x, es-US: "todo va lento" y "el sonido cuando cantas algo… no se escucha"; en su
  Chrome la web también va lenta y ahí la voz sí suena, con demora; en la PC todo bien). No se leyó el mail del
  reporte (regla: no leer el correo buscando reportes); los datos del celular los pasó el canal.
  - Medido en Chromium con ese tamaño de pantalla y CPU 6x más lenta (scripts en el scratchpad, no en el repo). OJO:
    el gesto táctil sintético de CDP (synthesizeScrollGesture con gestureSourceType 'touch') NO desplaza esta página
    (scrollY queda en 0); con 'mouse' sí. La primera medición ("desplazar no repinta") estaba mal por eso.
  - CAUSA del desplazamiento trabado: el fondo de madera era el del body con `background-attachment: fixed` →
    Chrome repinta la pantalla entera (con la textura de feTurbulence) en CADA cuadro del desplazamiento. Desplazar
    Personalizar 600 px en celular: hilo principal ~1.450 ms cada 1,8 s y raster ~2.950 ms (antes) → ~390 ms y ~0 de
    raster (ahora). Arreglo: en celulares táctiles que no son iPhone (`@media (hover: none) and (pointer: coarse)` +
    `@supports not (-webkit-touch-callout: none)`) la madera va en `body::before` position: fixed (top/right/bottom/
    left 0; no lvh, que el build igual convierte), una capa que se dibuja una vez. Capturas antes/después: 0 píxeles
    distintos (dif. máx. 4/255 en celular, 0 en PC). En la PC queda el fondo de siempre (la revisión aparte avisó que
    una capa fija puede cambiar el suavizado del texto en Windows al 100 %) y en el iPhone también (Safari ignora el
    fixed). Sacar texturas o sombras, con el arreglo, ya no cambia nada. En la partida el raster baja ~25 %.
  - Lo demás de la app es barato: quieta, la partida no dibuja ningún cuadro; la música ~1 % del hilo principal;
    tocar una carta → en la mesa 70–170 ms a 6x (varía mucho de una vez a otra); layout de toda la pantalla de juego
    1,7 ms a 1x. Sin backdrop-filter; las animaciones infinitas de la partida son de opacidad ("pensando…").
  - La compu: search() de ai/normal.ts recorría todas las jugadas aunque ya tuviera la mejor. La mano vale solo dos
    cosas (la gana uno o el otro): ahora corta apenas el que juega consigue la mejor para él (Leaf = [si gana 0, si
    gana 1], calculado una vez por mundo y no en cada hoja), bitmask en vez de Set por nodo y los tantos del rival una
    vez por mundo (World.oppT). MISMAS jugadas: 483 decisiones de 12 partidas (15/30/6 exacto, con y sin flor, las dos
    compus) y 101 consejos idénticos a los de antes con el mismo azar; search.cut.test.ts compara con la búsqueda
    completa en 3.000 posiciones (y falla si se rompe el corte). Tiempo por decisión en esta máquina: antes p50 33 /
    p90 219–246 / máx 355–438 ms, ahora p50 14 / p90 51 / máx 89 ms (3,6x menos en total). En un celular 4–6x más
    lento, las jugadas difíciles pasan de ~2 s a ~0,5 s (casi siempre dentro de la pausa de 0,7 s de AI_DELAY).
  - Voz en la app (audio/voice.ts): el plugin arranca el motor del sistema al abrir y, si falla, no reintenta (cada
    speak se rechazaba y el .catch(() => {}) lo tragaba); el idioma salía de getLanguages (vacío si el motor no
    había arrancado → 'es-AR'). Ahora: UNA preparación compartida (primer toque, primer canto y Ajustes llegan juntos;
    la revisión aparte mostró que si no, cada uno llamaba a initialize() y el plugin crea otro TextToSpeech sin cerrar
    el anterior: el canto se perdía callado); espera ~4 s a que arranque solo, después initialize() como mucho una
    vez cada 30 s y ~6 s más; un canto que esperó más de 2,5 s no se dice (cuenta "tarde"). Idioma: de getLanguages,
    primero el del celular (navigator.language) y después la lista de siempre (para un celular en es-AR, lo mismo que
    antes); isLanguageAvailable solo dice si hay ALGÚN español bajado (Android mira el idioma, no el país): si no hay,
    habla igual con "es" y Ajustes avisa cómo bajarlo ("Texto a voz"; en Samsung, Administración general › Salida de
    texto a voz). Errores por evento ('error'), sin contar los de cortarla a propósito. Sin el teléfono no se puede
    saber cuál era la causa: lo dice el reporte.
  - 23/12/2026, APK 20b54c2 en el A06: "Ya no funciona lento pero no se escuchan los cantos desde la apk
    actualizada" (Chrome sí). El reporte: "voz: app; motor sin usar; …; pedidos 4, empezó 0 (sin errores)". CAUSA
    (la encontró el canal de Trucardo leyendo dev; confirmada en node_modules/@capacitor/core, registerPlugin):
    loadNative devolvía el plugin suelto desde un `.then()`. Capacitor arma el plugin como un Proxy que devuelve una
    función para CUALQUIER propiedad, también `then`: la promesa lo toma por "thenable", llama a ese `then` (que no
    existe del lado nativo) y no se cumple nunca. Sin error, sin voz. La 878822f y la 50 de Play tenían el mismo
    patrón: la voz de la app no anduvo nunca. Los tests no lo veían porque el plugin falso era un objeto común.
    Arreglo: el plugin va envuelto ({ tts }) en loadNative/prepareNative/stopSpeaking; voice.test.ts usa el
    registerPlugin REAL de Capacitor con una implementación web falsa (con la voice.ts anterior fallan 11 de 12); el
    reporte muestra la etapa ('cargando', 'esperando el motor', 'eligiendo idioma', 'listo', 'no arranca'), así una
    preparación colgada se ve. Los otros plugins (Preferences en native.ts, App en useBackButton.ts, SocialLogin en
    auth.ts) se usan sin devolverlos desde una promesa: bien. Regla nueva en CLAUDE.md (Código).
  - 23/12/2026, APK e02f3f6 en el A06: "Se escucha la voz en esta versión pero tarde llega como uno o 2 segundos
    tarde". Reporte: "motor listo; idioma es-US (español: es-ES,es-US); pedidos 2, empezó 2 (sin errores ni tarde)";
    en Chrome del mismo celular también había demora (22/12): es lo que tarda su motor en armar cada frase (el plugin
    además hace setLanguage/setPitch/setSpeechRate en cada speak). Sin el teléfono no se midió la causa exacta.
    Primero armé (sin commitear) la grabación en el celular: synthesizeToFile de cada canto con el primer toque,
    Web Audio y Cache Storage; andaba en las pruebas. Adriano eligió otra cosa: "Sería lo ideal ya dejar las voces
    armadas […] eso haría que todos los dispositivos las escuchen igual, además de abrir la puerta para subir voces
    nuevas a la tienda" → VOCES ARMADAS: audios incluidos (public/voces, formato y lista en docs/VOCES.md); los consigue
    él por otro lado (no generarlos). Si algún día hace falta algo para el celular sin audios: synthesizeToFile anda
    (esperar el 'end' de su id; el archivo en getFilesDir se lee con fetch(Capacitor.convertFileSrc(ruta)); el
    plugin numera los archivos desde 0 en cada arranque).
    Cómo quedó (voice.ts + cantos.ts):
    - cantos.ts: las 33 frases con id (= nombre del archivo), texto de manager.ts y lo que se graba ("27" →
      "Veintisiete"). cantos.test.ts: no falta ninguna y la tabla de docs/VOCES.md es la misma lista.
    - Voces: public/voces/voces.json (lista, en orden) + una carpeta por voz con voz.json (id → archivo). Sumar una
      voz no toca el código. Hoy voces.json está vacío: todo sale con la voz del dispositivo. Jugador p →
      voz p % n; si hay menos voces que jugadores, las repetidas a otra velocidad (×0,92, ×1,08…). Solo se piden
      nombres de archivo simples (sin rutas).
    - Con el primer toque y la voz prendida (manager.ts ahora también si se prende después): voces.json y las dos
      primeras voces, de a una (en memoria tal cual, ~180 KB por voz), con los 11 cantos ya decodificados; las de 3
      en adelante, cuando juega alguien en ese asiento (needVoice desde manager.play). Se decodifica al usar (quedan
      los últimos 30; ~190 KB por segundo de audio). Un canto espera hasta 1,2 s, una vez, a la lista y una vez a su
      voz (si esa frase ya bajó, no espera). fetch con tope de 12 s; HTML con 200 (Pages con lo que no está) = falta.
    - Una sola cola, web y app: audio armado si está; si no, la voz del dispositivo. A ella se le manda sin esperar
      (como antes: su motor prepara la siguiente mientras suena la anterior) y `device` dice cuándo terminó todo lo
      mandado; un audio armado lo espera (no se pisan). Tarde (LATE_MS 2,5 s) = lo que el canto esperó por su cuenta
      (motor, bajar voces), sin lo que sonaron los de antes. Silenciar corta lo que suena, lo mandado y la cola.
    - Respaldos por tiempo que cortan: un audio sin onended se corta a su duración + 300 ms; la voz del dispositivo
      sin 'end' a los 8 s desde que le tocaba, o a los 4 s de empezar (y al empezar uno, los de antes se dan por
      terminados: dice de a uno); si había empezado, se la corta antes del audio que sigue; si no empezó nunca, se
      vacía el motor y se cortan los que esperaban. Navegador: si a 1,5 s no empezó y no tiene nada pendiente
      (speaking/pending; Safari ignora sin avisar lo que no sale de un toque), sigue; y con los toques (pointerdown y
      pointerup, uno cada 2 s como mucho) se le hace decir algo mudo hasta que lo dice (touchVoice).
    - Voz del dispositivo en la app, por id (getVoices): local antes que de red; de las locales, "<idioma>-language"
      (Google) o la primera. Hasta que esa voz empieza a hablar una vez, se espera cada canto: si da error, la del
      idioma y se repite el canto; si no avisa nada en 8 s, la del idioma (ese canto se pierde y queda como "sin
      aviso"). Esa espera cuenta como canto sonando, no como tarde.
    - Reporte: `audios N voces[, M bajadas] (x/y frases)` (o "no hay"), `voz <id> (local|red)`, `empezó N (M con
      audio)`, `demora 1ª X ms, mediana Y ms` (desde que se pidió, o desde que terminó el anterior si sonaba; con
      audio suma baseLatency + outputLatency), `tarde`, `sin aviso`. privacidad.html al día. Ajustes: "voces propias
      del juego" (se actualiza al terminar de bajar; si se prende la voz con Ajustes abierto, las pide él) y sin los
      avisos de la voz del celular si están todas las frases.
    - public/_headers (solo Cloudflare Pages = trucardo.com.ar): /voces/*.mp3 con max-age de una semana (los
      _headers suman valores si dos reglas ponen el mismo encabezado: una sola regla). Frase regrabada = otro nombre.
    - Chromium de verdad: e2e/voces.cjs (también en CI) pone dos voces de prueba en la web compilada y toca Ajustes ›
      Probar: suena la 2ª voz sin la del navegador; si le falta la frase, la del navegador. MP3 mono 48 kbps:
      decodeAudioData da la duración exacta (sin el retraso del codificador).
    - Revisión aparte (subagente): APROBÓ CON CONDICIONES. Lo grave: con la primera versión (esperar el final de cada
      canto de la voz del dispositivo antes de mandar el otro) se perdían cantos en ráfaga con un motor lento (4 de
      6 tantos en el A06 simulado) y cada canto pagaba su arranque entero. Arreglado (ver arriba), con todo lo demás
      que marcó. Segunda pasada: APROBÓ CON CONDICIONES (las pruebas a mano de LANZAMIENTO.md "23/12/2026" y, el día
      del lanzamiento, `curl -I https://trucardo.com.ar/voces/<voz>/<frase>.mp3` con max-age=604800); sus
      recomendaciones (motor que avisa el comienzo y no el final, touchVoice con reintento, Ajustes, tests) también
      quedaron. voice.test.ts: 57 tests; de 22 mutaciones de voice.ts detecta 20 (no: el `late` después de esperar a
      la voz del dispositivo y `pack.waited`, casos de borde).
  - 23/12/2026, APK 45db8f8 en el A06 (1v1): Adriano "te envié el reporte, sigue andando mal"; reporte "Sigue
    llegando super tarde", `audios no hay; motor listo; idioma es-US; voz es-US-language (local); pedidos 2, empezó 2,
    demora 1ª 2278 ms, mediana 0 ms`. Con dos cantos la mediana toma el menor: no mostraba cuánto tardó el segundo.
    Sin audios todavía, cada canto paga lo que tarda el motor en arrancar la frase (~2,3 s en ese celular).
    Arreglo (pedido del canal de Trucardo, que propuso synthesizeToFile): CANTOS PREPARADOS EN EL CELULAR
    (docs/VOCES.md "Cantos preparados en el celular"): en la app, si las voces armadas no están completas, se arman
    las 33 frases en dos tonos (PITCH[0] y PITCH[1], los de 1v1) con la misma voz que la voz en vivo, al abrir la app
    con la voz prendida, de a una y con la cola libre (un canto en vivo suelta la frase que se arma: tts.cancel, y se
    rearma después; si llega antes de saber el id, también: el pedido llega al motor antes que el cancel). Cada WAV
    se lee al llegar su 'end' y se guarda en Cache Storage "trucardo-voz" con clave
    `/__voz/1/<voz>/<tono>/<id>-<texto>.wav` (cambia la voz o el texto = se arma de nuevo; lo que no se usa se borra
    al terminar; con voces armadas completas se borra la caché). Suenan por playClip (Web Audio) como las armadas:
    orden armada → preparado → en vivo. Se leen del guardado al usarlos (66 ≈ 3,5 MB, no quedan en memoria) y entran
    en el mismo LRU de 30 decodificados. 15 s de tope por frase (si no, tts.cancel); 3 fallas seguidas = no se
    prepara más en la sesión. Una vez por sesión (apply llega con cada cambio de Ajustes). Los WAV del plugin quedan
    en files/ (no hay cómo borrarlos sin otro plugin; se pisan por nombre).
    Reporte: `preparados <estado> x/66`, `empezó N (k con audio, m preparados)` y al final `cantos` con cada uno (el
    primero y los últimos 11): a/p/v + ms desde que le tocaba, y `/N` ms desde que se pidió si esperó a otro (en
    lugar de "demora 1ª/mediana"). En el navegador no cambia lo que hace (no hay synthesizeToFile en la Web Speech);
    el texto del reporte, sí.
    Revisión aparte (subagente): APROBÓ CON CONDICIONES. Arreglado lo que marcó: (1) cambiar la voz en los ajustes de
    Android no cambia el id ("es-US-language") → frase testigo en cada arranque (largo distinto dos veces seguidas =
    otra voz: se borra y se arma todo); (2) empieza a los 5 s de abrir (no compite con el arranque ni con
    initialize() en frío) y retoma 3 s después del último canto (`lastCanto`: fin de la cola y fin de cada canto en
    vivo); (4) con voces armadas incompletas arma solo lo que les falta a las dos primeras; (5) un error al armar ya
    no llama a voiceFailed (no cambia la voz en vivo); (6) solo Android (`getPlatform()`: en iOS el plugin arma .caf y
    no avisa el final); (7) si las voces bajan antes del primer toque, los 11 cantos se decodifican al recibir el
    audio (setVoiceOutput → predecode); (8) fetch del WAV con cache 'no-store' (el nombre se repite); (10) la clave
    se calcula después de esperar la cola; (11) un solo store.keys() por arranque y "(en memoria)" en el reporte si
    no se pudo guardar. Pruebas que pidió, sumadas: web y iPhone sin preparar, un canto largo con nada armado detrás,
    voces "algunas", audio suspendido, una vez por sesión, voiceOk desde lo armado, error al armar, tope de 15 s,
    WAV que no decodifica, guardado que falla, testigo (cambia y no cambia), decodificar al recibir el audio, pausa
    de 3 s. De 22 mutaciones de lo nuevo detectaba 22 (y se sacó una línea redundante que ninguna prueba podía ver).
    Segunda pasada (otro subagente): APROBÓ CON CONDICIONES; la condición: al volver a abrir, `prepared` quedaba vacío
    hasta terminar la testigo (5 s + motor + una frase: los cantos de ese rato, en vivo y tarde) → ahora lo guardado
    se carga al abrir, antes del motor (y lo de otro id de voz se saca apenas arranca). También: la testigo queda en
    el reporte (`testigo igual/distinta una vez/voz nueva/no se pudo`, `listos (voz nueva)`); leer del guardado con
    tope de 0,5 s (un match colgado trababa la cola); con voz nueva se guarda la segunda testigo (no se arma 3 veces);
    pruebas de silenciar durante la pausa, clave con la voz de después de esperar, y no-store (el fetch falso imita la
    caché de la WebView; el contador del plugin vuelve a 0 en cada arranque). El `!opened.length` del corte en
    nativeSay queda por las dudas (con cantos en el motor no se arma nada: no se puede probar). voice.test.ts: 83
    tests (87 en src/audio); las 11 mutaciones de la segunda pasada, detectadas. Queda
    para medir en el A06: que soltar la frase que se arma no demore el canto (motor neuronal) y que no ponga lenta la
    primera partida (LANZAMIENTO.md "45db8f8").
  - 23/12/2026, APK 3cb29e7 en el A06 (1v1 contra la compu), dos reportes: "Ahora funciona bien" (`preparados
    armando 37/66 … cantos p118 p48 v208 v1`) y, ya `listos 66/66`, `cantos p118 v1 p104 p100 p97 p84 v225 v226 p49
    p86 p79 p38/804`: los preparados salen en 38–118 ms; los `v` ~200 ms son de mientras armaba. El segundo: "El
    quiero vale 4 se sale del cartel de texto" (pantalla 384×853 @1.875x). Causa: el globo (.bubble, game.css) tenía
    max-width 90% y white-space: nowrap; en 384 px la mesa deja 226 px → "¡Quiero vale cuatro!" se salía 11 px (en
    320 px también "¡Quiero retruco!"). Arreglo (Adriano: "Sí, subilo y armá el APK"): width: max-content,
    max-width: calc(100% - 8px) y text-wrap: balance: en un renglón si entra en la mesa; si no, dos parejos. Medido
    en 320/360/384/412/1280: nada se sale y los de un renglón quedan del mismo alto. Equipos (.seat .bubble,
    max-width: none) igual que antes. Falta de Adriano: la 2v2 y el reporte después de cerrar y abrir ("testigo
    igual"). Revisión aparte (subagente): APRUEBA (91 textos × 8 anchos × 3 fuentes; equipos idéntico; sin
    text-wrap: balance parte normal y queda bien; solo CSS). Encontró dos problemas VIEJOS, sin arreglar (consultar
    a Adriano): en 3v3 el globo de los lugares de los costados se sale de la pantalla (.seat .bubble con max-width:
    none; "¡Quiero vale cuatro!" 19 px en 384, 31 px en 320; en 2v2 solo en 320, 7 px), y con "quitar animaciones" /
    "reducir movimiento" los globos no se ven nunca (cards.css: animaciones a 0,01 ms y .bubble termina en
    opacity 0; arreglo: animation: none + translateX(-50%) en ese @media).
  - 24/12/2026, los dos arreglados (Adriano: "Sí, arreglá los dos"). Equipos: `keepInTable` (TeamView.tsx), ref de
    cada globo de asiento: mide una vez al aparecer (offsetLeft/offsetWidth, sin la escala de la animación) y lo corre
    con margin-left para que no se salga de .team-table; centrado si entra. El más nuevo queda arriba (z 5, los otros
    4; las reacciones están en 6): canto y respuesta de vecinos de fila (equipos contrarios) se pisan. En 3v3 de menos
    de 360 px, globo de asiento más chico (team.css: 0.9rem, padding 4px 8px), porque las señas de los dos compañeros
    (salen juntas) se pisaban al quedar corridas. `.seat .bubble` sin transición (reducir movimiento y efectos
    livianos les ponen 0,01 ms a todos y el primer cuadro salía sin corregir). Reducir movimiento y "Prueba: efectos
    livianos" (html.liviano tenía el mismo problema): .bubble sin animación, fijo y centrado hasta que React lo saca
    (1900 ms). Medido en partidas reales 320–1280 px, 2v2 y 3v3: 0 fuera de la mesa y de la pantalla ya quieto (el
    rebote de escala 1,12 pasa hasta ~8 px del borde de la mesa ~110 ms, nunca de la pantalla). Revisión aparte
    (subagente): APRUEBA CON CONDICIONES (transición del margin y documentación; hechas, más efectos livianos y el
    más nuevo arriba). Quedan, aceptados: girar la pantalla con el globo visible deja el corrimiento viejo hasta 1,9 s
    (peor 5 px en 2v2); dos señas del mismo compañero en una jugada salen encimadas (viejo; las fichas las muestran).
  - Reporte de "¿Algo que debamos mejorar?" (feedback.ts), dos datos nuevos, sin nada personal (el servidor no
    cambia: meta acepta hasta 20 claves de 1500): `voz` (app o navegador; motor listo / no arranca; idioma elegido y
    españoles instalados; pedidos, cuántas empezó de verdad y el último error) y `rendimiento` (src/perf.ts, medido en
    ESE dispositivo: toques de tocar a ver el cambio con Event Timing, que incluye la GPU; cuadros largos y % de JS
    con Long Animation Frames; cuadros/s al desplazar, rAF solo mientras se desplaza; compu p50/máx; núcleos,
    memoria y nombre de la GPU por WebGL). privacidad.html lo nombra (22/12/2026).
  - Solo en la de prueba (TEST_BUILD = servidor api-prueba): Ajustes › "Prueba: efectos livianos" (html.liviano: sin
    texturas, sombras, filtros ni animaciones) para comparar en el A06 cuánto pesa el dibujo, que acá no se puede
    medir. En la de Play no aparece ni se aplica aunque haya quedado guardado (prefs.liviano).
- Política de privacidad: public/privacidad.html (completa desde 11/12/2026), link en
  Personalizar (.legal-link). Textos de la ficha de Play y respuestas de Seguridad de los datos: PUBLICACION.md.
- `e2e/`: regress.cjs (Playwright, recorre toda la app; correrlo antes y después de cambios grandes) y mini-peer.cjs
  (servidor de encuentro mínimo propio, sin dependencias; instalar el paquete `peer` quedó bloqueado por permisos).
  En CI: .github/workflows/e2e.yml en cada push (instala playwright 1.63.0 sin tocar package.json; no frena el deploy).
- `src/ui/`: React (Home, GameView, TeamView, CardView, Rules, SettingsPanel, Lobby, Lesson, Anotador, TopBar,
  LogModal). GameConfig.ai = { player: 1, style }.
  GameView = todo en una pantalla sin scroll (celular parado: apilado; ancho/acostado: mesa izq, mano/pozo der).
  Rediseño dic 2026 (pedido: mejor en celulares, "madera con paño", menos cajas/texto, más movimiento): body de madera
  y .game = paño (texturas SVG feTurbulence en variables CSS --wood-grain/--felt-fuzz, sin imágenes). Sin barra de
  arriba en partida: botón ☰ en el TurnPanel abre GameMenu (hoja de abajo: sonido, historial, ajustes, reglas,
  nueva partida/salir; muestra variante y número de mano) y ↶ deshacer al lado. Mesa (rival arriba, vos abajo; bazas
  ganadas con brillo dorado, perdidas oscurecidas) + ScorePanel a la derecha (puntos grandes, Fosforos.tsx cuadrados de
  5 con malas/buenas a 30, mano, borde al que le toca, "pensando…", dorsos de las cartas que le quedan al rival,
  fichas truco/envido, "dijo N"/"son buenas"/flor). Dorsos grandes (pedido 12/12/2026: el dorso comprado "solo se ve
  chiquito"; 13/12/2026, el hermano del usuario: "se ve muy poco en partida", el usuario confirmó A + B):
  A) 1v1 truco normal = .rival-fan: las cartas que le quedan al rival, boca abajo en abanico del tamaño de las
  tiradas, asomando por el borde de arriba de .mesa-cards (franja --fan = 0,8·--t; .mesa-cards.with-fan la reserva
  siempre en truco normal para que no salte; --t ahora se define en .mesa-cards y --cols va ahí). No tapa la fila del
  rival; los globos (z-index 5) van encima. PC: --t-max-h = (100dvh − 210px)/3,8; acostado 15dvh (antes 17).
  B) Reparto: tus cartas llegan boca abajo con tu dorso (CardView cover -> .card-cover) y se dan vuelta una por una
  (keyframes deal + deal-cover, 0,75 s, --deal = i·80 ms; < 1 s); las del rival (fan-in) y las de cada lugar en
  equipos (.slot-back, back-in) llegan desde el medio. CardsPanel round = número de mano (key) para repartir de
  nuevo aunque se repita una carta. prefers-reduced-motion: sin reparto ni vuelta. El aro de consejos usa translate
  (no transform) para no pisar el reparto. Equipos: siguen las cartas boca abajo en cada lugar (.slot-back).
  Quedaron para más adelante: C (en red el rival ve tu dorso) y D (mazo en la mesa). Se sacaron el contador de manos y el panel Bets (historial chico).
  Botones cortos (Truco/Retruco/Vale 4, Envido, Real, Falta N, Quiero, No quiero). Orden (Adriano 14/12/2026, "La 2";
  en dev): de izquierda a derecha Flor · Quiero · No quiero · Tengo N · Mentir · Son buenas · Envido · Real · Falta ·
  Truco (Truco siempre a la derecha; antes la fila iba al revés y el envido se leía Falta · Real · Envido). "Al mazo"
  (Adriano 14/12/2026, "Sí, así", por un reporte: estaba pegado a Truco): MazoButton a la izquierda del pie de la mano
  (CardsPanel prop mazo; en elección libre, .pool-foot abajo del pozo) y pregunta "¿Te vas al mazo?" Sí / No (portal a
  body, .modal.update-modal; en equipos agrega "Se van si tus compañeros también quieren"). Con Señas y Tantos en
  celulares de ≤420px el botón del mazo queda solo con el dorso y el número (.deck-word oculto); el pie puede pasar a dos
  renglones antes que cortar un botón. Acostado, el pie queda al lado de la fila de botones (la pregunta lo cubre). Animaciones CSS:
  cartas que llegan a la mesa desde cada lado, reparto, globos de cantos (useBubbles con eventsBetween), fósforos,
  puntos. CardView: cartas grandes (mesa/mano) en SVG con 2 estilos por CardStyleContext: 'dibujado' (naipe español:
  pintas por número, marco cortado según el palo, figuras propias sota/caballo/rey) y 'moderno'; las chicas (mazo y
  pozo) son simples y se "aplanan" con @container si el lugar es bajo. prefs.ts: 'truco-libre/v1/prefs'
  {confirmPlay: true, poolOrder: 'palo', cardStyle: 'dibujado', deckView: 'boton'} (Ajustes > Aspecto, con vista
  previa). deckView 'boton' = botón "Mazo N" que abre una hoja; 'visible' = siempre abajo de la mano.
- Doble toque (0.1.1, Adriano 17/12/2026 en su iPhone 11: "al tocar 2 veces en la carta para tirarla, lo sentía
  lento"): base.css pone `touch-action: manipulation` a todo (sin "doble toque = zoom" de iOS, que se comía o demoraba
  el segundo toque; pellizcar para agrandar sigue andando) y .card-hand.chosen crece desde abajo (scale 1.08,
  transform-origin abajo; antes subía 10 px y un toque en el borde de abajo no la tomaba). Medido en Chromium: del 2º toque a la carta en la mesa
  ~35 ms: la app no estaba trabada. Sin iPhone acá: lo confirma él en la web de prueba.
- `src/audio/`: todo sintetizado (sin archivos): synth.ts (cuerda Karplus-Strong, golpe de carta), music.ts (milonga
  generativa), voice.ts (speechSynthesis del dispositivo), events.ts (eventsBetween(prev, next) -> eventos de sonido),
  manager.ts (singleton `audio`; arranca con el primer toque por regla del navegador). Ajustes en localStorage
  'truco-libre/v1/sound': música on 0.35, efectos on 0.7, voz ON (desde 12/12/2026, pedido por los reportes; la
  migración 2 -> 3 de storage.ts la prende una vez a todos). En la app (Android/iOS) la voz va por el motor del
  sistema con @capgo/capacitor-speech-synthesis (la WebView de Android no trae speechSynthesis); el manifest declara
  <queries> TTS_SERVICE (sin eso, desde Android 11 el motor no arranca). UI: botón 🔊 (silenciar) y ⚙ Ajustes.
  OJO (23/12/2026): hasta 20b54c2 la voz de la app NUNCA sonó (tampoco en la 50 de Play): ver "Galaxy A06", el plugin
  devuelto suelto desde una promesa.
- Colores de palo: espada azul, basto verde, oro amarillo (fondo #fde68a, el usuario pidió que no se confunda con copa), copa rojo.
- Ícono y "app" en el celular (dic 2026; el usuario la agregó a la pantalla de inicio del iPhone y el ícono automático
  era una "T" fea): public/icon.svg (los dos anchos, espada y basto, sobre el paño) -> PNG 180 (apple-touch-icon),
  192 y 512 renderizados con Playwright; manifest.webmanifest (standalone). index.html con apple-mobile-web-app-capable
  y status bar black-translucent: desde el ícono abre a pantalla completa; .app y .modal respetan env(safe-area-inset-*).
  iOS guarda el ícono viejo: hay que borrar el acceso y volver a agregarlo. Ojo: desde el ícono el localStorage es
  aparte del de Safari.
- Deploy: GitHub Actions (deploy.yml) en cada push a main -> GitHub Pages (https://chitta456.github.io/truco-libre/)
  y Cloudflare Pages: proyecto "trucardo" (https://trucardo.pages.dev) con dominio propio https://trucardo.com.ar
  (CNAME @ -> trucardo.pages.dev, "Active" el 12/12/2026). El paso usa wrangler con los secrets del repo
  CLOUDFLARE_API_TOKEN (permiso solo Cloudflare Pages: Edit) y CLOUDFLARE_ACCOUNT_ID (no va en el repo); sin token
  se saltea. CORS del Worker incluye https://trucardo.com.ar. Para el login en el dominio: dominio autorizado en
  Firebase + https://trucardo.com.ar/ en las URIs de redirección del cliente web de Google + worker.js nuevo pegado
  (pasos dados al usuario el 12/12/2026; CONFIRMADO: entró con Google en trucardo.com.ar desde el iPhone y le llegó
  el regalo Fundador). Ojo: cada dirección tiene su propio guardado local (en trucardo.com.ar el nombre arrancó vacío;
  lo de la cuenta sí se trae). Desde el 14/12/2026 github.io es la WEB DE PRUEBA (rama dev, pages-prueba.yml por
  workflow_run, porque Pages solo deja publicar desde main); trucardo.com.ar sale solo de main (deploy.yml "Web y
  pruebas", que en dev solo prueba y arma).
- Revisión de reportes: hasta el 14/12/2026 la hacía esta sesión con la tarea programada "Revisar reportes de
  Trucardo" (trig_018zKGo11CwiKe81udsPHMfJ, 19:34 hora argentina). PAUSADA el 14/12/2026 por pedido del usuario
  ("que deje de revisar el mail"): ahora los revisa otro canal dos veces por día y pasa los que el usuario decide
  trabajar. No leer el mail buscando reportes. Siempre: "nunca cambies nada sin consultar"; no marcar/mover/borrar mails.
- Próxima versión (después de la 50; en dev): lista y decisiones en LANZAMIENTO.md "Próxima versión". Amigos
  (decidido por Adriano 14/12/2026): solo con cuenta de Google, código de amigo + link de WhatsApp y búsqueda por
  nombre, el servidor guarda el nombre de Personalizar (actualizar privacidad.html), retos solo con la app abierta,
  1v1 (equipos después), conectado / ganadas-perdidas por amigo / borrar y bloquear; SIN chat. Deshacer: sacarlo,
  solo en el tutorial y sin monedas ahí.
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

Equipos 2v2/3v3 (pedido dic 2026). Respuestas del usuario: jugadores "red + compu" (cada uno en su celular con
código de sala, la compu completa los lugares vacíos; también solo vos con compañeros IA); en "normal y elección
libre" (la libre por equipos necesita reglas nuevas: proponérselas ANTES de implementar); pica-pica "que se elija" al
crear 3v3; señas con botones, pero eligiendo entre TODAS las señas (no sugerir la seña que corresponde a tus cartas:
hay que saberlas). Plan por etapas: 1) normal 2v2/3v3 contra la compu con pica-pica [HECHO]; 2) señas [HECHO];
3) en red con IA en lugares vacíos [HECHO]; 4) elección libre por equipos: el usuario dijo "por ahora no se hace"
(dic 2026).
- Red de equipos (NET_VERSION 2): HostMsg 'state' lleva seat y away (asientos desconectados) y ready: boolean[];
  'lobby' {seats (nombre o null = compu), you, summary} antes de empezar. HostSession(cb, {code, tokens, maxGuests})
  multi-invitado (onGuest devuelve false para rechazar; sendState/sendLobby/sendError por token). App: Net
  'teamHost' {config, players: {token,name,seat,away}[]}; los invitados toman el primer lugar libre (nombres
  repetidos -> "Ana (2)"); "Cambiar de equipo" (swapTeam) mueve a un lugar libre del otro equipo o cambia con una
  persona; Empezar (startNetTeam): la compu ('calculadora') en los lugares sin persona con nombres AI_PARTNER_NAMES/
  AI_RIVAL_NAMES. Empezada la partida no entra nadie nuevo ('full'). Si un invitado se va (bye), en la partida su
  lugar pasa a la compu; si se corta (away), se lo espera en su turno pero no frena "Siguiente mano" (markTeamReady
  vuelve a mirar al irse/cortarse alguien). La IA y las señas de la compu corren solo en el anfitrión. Al recargar,
  el anfitrión reabre la sala con los invitados como desconectados hasta que vuelven. Lobby.tsx: vistas
  'teamHosting'/'teamJoined' (TeamSeats). Setup: "En red" también para equipos (sección "Con quién"; rivales de la
  compu se llaman "Calculadora"/"Pícara"). e2e: scratchpad team-net.cjs / team-net3.cjs (servidor peer local).
- Señas: acción {type:'sena', sign} (cualquier asiento, cuando sea, en manos redondas, máx. 6 por mano; se guardan en
  hand.senas). SENAS/SENA_TEXT/SENA_MEANING/senaMatches/senasFor en engine/team.ts; tabla en REGLAS.md (aclara que
  varían por zona). UI: botón "🤫 Señas" al pie de la mano abre una hoja con los 10 gestos (ui/senas.ts: ícono +
  "Levantar las cejas"…, SIN el significado); las de tu equipo se ven como fichas con el ícono en cada asiento y en un
  globo; tocar la ficha muestra 2,5 s un cartel con el nombre ("😏 Torcer la boca…", SenaPeek en TeamView,
  portal a body, se acomoda para no salirse de la pantalla). La compu: App aplica aiSenas (senasFor: flor, cartas buenas de mayor a menor, envido ≥27, "nada"; hasta 3)
  de todos los asientos de la compu a los 500 ms de empezar la mano (sin historial; si se deshace, se vuelven a
  hacer); la IA pesa los mundos con las señas de sus compañeros (0.05 si no coinciden).
- Motor: engine/team.ts (TeamState con `team: true`; isTeamState). Asientos 0..n-1 en orden de juego, equipo =
  asiento % 2, enfrente = asiento+3. teamApply/teamActor/teamAvailable (misma forma Available que 1v1).
  Bazas: gana la más alta; tope de los dos equipos = parda; empieza la siguiente el ganador (parda: el mano).
  Respuestas (pedido dic 2026: "tenía muchísimo y mi compañero dijo no quiero sin que yo pueda opinar"): cuando le
  cantan a un equipo CONTESTAN TODOS (hand.answers por asiento, teamActors(s) = los que faltan; teamActor = el
  primero que falta) y al final vale lo más fuerte: subida de envido/"envido está primero" (la más alta) > retruco >
  quiero > no quiero (empate: el primero desde el que contesta). Sin mazo al contestar. Al subir se borran las
  respuestas del equipo al que le cantan; con un canto nuevo, todas; después del envido el truco pendiente se vuelve
  a contestar. App: la compu contesta por sus asientos sin esperar a las personas; "Esperando que contesten X y Y".
  Votación PRIVADA (pedido dic 2026: "cantan todos a la vez, todos superpuestos"): sin línea en el log por voto;
  redactTeam borra las respuestas del otro equipo; TeamView muestra tag-answer solo de tu equipo; un solo globo/voz
  con el resultado en boca de hand.answerWinner (el que dijo lo que valió) y el log "Tito: quiero (Truco)".
  Envido solo de los PIES (isPie: fromMano >= n-2, el último y el anteúltimo; también "el envido está primero");
  querer/subir un envido cantado lo vota todo el equipo. Preguntar tantos: acciones {type:'ask'} (canAsk: 1ª baza,
  envido none/pending, sin flor, una vez por mano cada uno) y {type:'tell', points|null} (pendingAsk; tiene que ser
  la verdad o null = "poco"); hand.asks [{seat, replies[]}], privadas del equipo (redactTeam); la compu contesta
  sola en 0,9–2 s al azar (App, tellPace) y la IA pesa los mundos con lo que dijeron (0.02 si no coincide; con número, arma las
  manos del compañero entre las combinaciones que dan justo eso: al azar casi nunca salía un 33). La compu pie
  pregunta antes de cantar el envido (shouldAsk: si puede cantar, tiene < 31 y algún compañero no dijo sus tantos)
  y App espera las respuestas hasta ASK_WAIT = 8 s. Ritmo de la compu en equipos (pedido dic 2026: "el 3v3 va muy
  rápido… para simular a un humano"): teamPace en App, al azar: tirar 1,3–2,6 s, cantar 1,1–2 s, contestar/declarar
  0,9–1,7 s y, si un compañero ya votó ese canto, 0,3–0,7 s (votan casi a la vez). El 1v1 sigue con AI_DELAY 700 ms. Al contestar un envido cada compu vota con sus tantos y los que
  le dijeron (unknownPartners): con que uno quiera se quiere, así que no cuenta con tantos de compañeros que no sabe. UI: botón "🗣️ Tantos" al
  pie (junto a Señas), AskBar "X pregunta si tenés tantos" [Tengo N] [Poco], tag "tiene N"/"poco". NET_VERSION 4 (5 desde mazo en primera).
  Mazo por VOTACIÓN (pedido 12/12/2026): {type:'mazo'} = proponer o sumarse, {type:'mazoNo'} = "seguimos"; cualquier
  asiento, fuera de turno, solo en fase 'play' y manos redondas (en pica-pica el duelo es individual). hand.mazoVote
  {team, by, votes, baza, no}: todos sí -> endHand mazo; un no lo cancela; se cae al terminar la baza (openMazoVote
  mira baza === bazas.length). canMazo/mazoAsked/openMazoVote; redactTeam la borra para el otro equipo. Compu:
  aiMazoVote (ai/team.ts: sí solo si irse no vale menos que seguir; en primera sin envido casi siempre "seguimos"),
  la aplica useComputer como las respuestas de tantos. UI: MazoButton en la cabecera si canMazo; MazoBar en TeamTurn
  ("X quiere irse al mazo" Me voy también / Seguimos; "esperando a…"; "X dijo: seguimos"). Invitados: mazo y mazoNo
  van como "talk" (no frenan). NET_VERSION 6. La compu nunca propone irse.
  Truco: contesta el equipo de asiento+1; si sube, el del que cantó; trucoHolder = equipo. Envido: en la 1ª baza antes
  de tirar; contesta el equipo de asiento+1 (o el del que cantó, al subir o "el envido está primero"); declaración: una vuelta desde el mano,
  se saltean los del equipo que va ganando, hay que decir más o son buenas. Flor: un equipo 3 c/u; los dos: 6 a la
  más alta (empate: más cerca del mano). Mazo = pierde el equipo (por votación, ver arriba). Mazo que se gasta: rearma con < 3n.
  Pica-pica (config.picaPica, solo 3v3): entre 5 y target-5 (máximo de los dos) se alternan redonda/pica; la de pica
  son 3 duelos seguidos con el motor 1v1 (createGame con reparto/mano/pool/puntos del equipo; fase 'duelOver' entre
  duelos, nextHand pasa al siguiente). redactTeam(s, viewer) para la red (señas solo del equipo). SENAS/SENA_TEXT
  definidos (lista provisoria, se usa en la etapa 2).
  Reglas que elegí yo (avisarle al usuario, dudosas): quién empieza después de una parda (el mano), el orden de los
  duelos del pica-pica (empieza el del mano), mazo = pierde todo el equipo, la lista de señas.
- Inicio (dic 2026, el usuario: "está todo mezclado… no debería verse toda la configuración apenas abrís la app"):
  ui/Home.tsx con barra de pestañas abajo (.tabbar): Jugar · Anotador · Aprender · Personalizar (Historia irá dentro de Jugar; la Tienda
  ya está dentro de Personalizar). Jugar: abanico de cartas + tarjetas (.mode-card) Contra la compu /
  Con amigos (en red: crear sala + unirse con código) / En este celular (elección libre de a dos). Cada una abre su
  pantalla (history.pushState: "atrás" vuelve al menú) con lo justo; mazo/flor/pica-pica o variante quedan plegados en
  "Más opciones" (More, con resumen). Lo elegido se recuerda en 'truco-libre/v1/home' (Choices, compartido entre
  pantallas). Al volver de una partida se vuelve a la misma pantalla (nav a nivel de módulo). El nombre vive en
  prefs.name (Personalizar; antes se escribía en cada partida). Aprender: lecciones, interruptor Consejos y reglas. Personalizar:
  nombre + tienda/inventario (ver Tienda). Field/Chips/Switch/More en ui/controls.tsx. Ya no existe Setup.tsx.
  Anotador (dic 2026, pedido del usuario: "hay gente que entra solo para anotar"): pestaña propia, la app igual abre
  en Jugar (lo eligió el usuario). ui/Anotador.tsx: dos lados con nombre editable (Nosotros/Ellos), a 15 o a 30
  (cambiar = otra partida), fósforos grandes (Fosforos con .anotador), tocar el lado suma 1, −1/+1, deshacer (pila de
  estados, también deshace "Otra partida"), aviso al entrar en las buenas, "Partida para X" al llegar, partidas
  ganadas, pantalla siempre prendida (Wake Lock). Se guarda en 'truco-libre/v1/anotador'.
  Ocupa todo el alto (.app:has(.anotador) a 100dvh; pedido dic 2026: "sobra mucho espacio abajo"): los fósforos van
  en columna (a 30: malas arriba, raya, buenas abajo) y el tamaño del cuadrado sale del alto del lado (.anot-tap con
  container-type: size, unidades cqh); si no entran 6 de ~46px (@container max-height 424px), malas y buenas van en
  dos columnas.
  Capas (z-index): hojas 15, barra de pestañas 20, ventanas .modal (reglas, ajustes) 25, avisos de error 30. Si
  la barra queda arriba de una ventana, la tapa y se puede cambiar de pestaña con la ventana abierta (bug dic 2026).
- Aprender a jugar (dic 2026, el usuario eligió "lecciones cortas + consejos"): 5 lecciones en la pestaña Aprender
  (progreso en 'truco-libre/v1/learn'): 1 Las cartas (explicación + escalera de fuerza + 6 "¿cuál gana?"), 2 Las bazas,
  3 El truco (2 manos: cantás y te quieren; te cantan con cartas malas → no quiero), 4 El envido (cómo contar + 4
  "¿cuántos tantos?" + mano donde cantás y declarás 33), 5 Partida guiada (partida común contra la calculadora a 15 sin
  flor con Consejos prendidos; cuenta hecha al terminar una partida con consejos). Contenido y guion en ui/lessons.ts
  (Step: info/which/count/hand; las manos se arman pisando dealt/hands; la compu de las lecciones es rivalAction,
  simple y obediente al guion; guide(s) devuelve texto + restrict + hint según el estado). ui/Lesson.tsx las corre
  (LessonView, App la muestra con estado `lesson`; pushState → "atrás" sale). GameView acepta restrict (limita
  botones/cartas), coach (recuadro en el panel del turno), hint (carta o botón con aro dorado que late) y
  summaryButtons. ui/lessons.test.ts recorre TODOS los caminos de cada mano armada (nunca sin opciones, siempre
  termina): si se cambia un guion, correrlo.
  ai/coach.test.ts tarda ~8 s en GitHub Actions: lleva timeout de 60 s (el de 5 s por defecto rompió el deploy).
- Consejos (prefs.tips; interruptor en Aprender y en Ajustes; ✕ en el recuadro lo apaga): solo contra la compu en
  truco normal 1 contra 1. En tu turno App le pide a un segundo worker (newAiWorker, kind 'coach') advise() de
  ai/coach.ts: la jugada de decideNormal (calculadora, azar fijo) + el porqué en palabras (carta más baja que gana,
  "ganás la mano X de cada 10" con trucoChance, envidoChance; exportadas de normal.ts). Tarda 0–120 ms.
- Diseño fuera de la partida (dic 2026, el usuario dijo que la configuración era "horrible"): Home y Lobby van
  sobre paños verdes (.setup-felt) como la mesa; etiquetas doradas en mayúsculas (.field-label), opciones con
  fichas (componente Chips → .picks/.pick, la elegida crema con borde dorado; ojo que .chip ya era del tanteador),
  interruptores (Switch, role=switch), la explicación solo de la opción elegida debajo (.field-hint), botón dorado
  (.gold-btn; en Home además .start-btn, sticky arriba de la barra). Sala: código en recuadro oscuro (.room-code-box), equipos
  con los colores de la mesa. Título "Trucardo" dorado en itálica.
- Diseño PC del truco normal (dic 2026, el usuario: "los botones podrían estar debajo de las 3 cartas" y el hueco de
  abajo a la izquierda para el anotador o la mesa): @media (min-width: 900px) and (min-height: 600px), 1v1 y
  equipos. Izquierda: la mesa a todo el alto; derecha: tus cartas (abajo de todo), el pie, los botones y el mazo
  (clase .deck-on en .game cuando deckView = 'visible' agrega una fila). 1v1 (.game.mode-normal:not(.mode-team)):
  anotador ABAJO de la mesa, a lo ancho (vos | cantos | rival; ≤1199px los cantos en otro renglón), cartas de la
  mesa hasta 190px. Equipos: tanteador abajo (order: 1) y más grande, asientos más grandes (--t por dvh), 3v3 en
  hexágono alargado de 4 filas de a 2. Elección libre (mode-libre) no cambia.
- IA: ai/team.ts (500 mundos con las cartas que no ve, pesados por cantos/declaraciones; en cada mundo juega el resto
  de la mano con una política simple —la más baja si gana mi equipo, la más baja que gane, jugarse si es crítica—).
  Carta: la de mayor probabilidad de ganar la mano (entre casi iguales, la más baja). Truco: modelo de aceptación del
  rival (ACCEPT_LOSING por nivel / ACCEPT_WINNING). Envido: el rival quiere si sus tantos pasan un umbral según lo que
  está en juego (envidoThreshold; ante una subida, 3 menos: ya había cantado. Antes subía siempre con 2 tantos). Declara siempre la verdad. Pica-pica: usa la IA 1v1 (decide) sobre el duelo.
  worker.ts deriva por isTeamState. Gana 20/20 a jugadas al azar (~6 ms por decisión con 240 mundos; ahora 500).
- UI: ui/TeamView.tsx (tanteador arriba "Nosotros/Ellos" con fósforos y fichas de cantos; mesa con asientos
  alrededor (vos abajo; se juega hacia la derecha), "pensando…", dorsos, "dijo N"; globos por asiento; en pica-pica
  los que no juegan se ven apagados). Las 3 cartas de cada asiento van una al lado de la otra, SIN superponerse
  (pedido dic 2026: el usuario se quejó de las zonas superpuestas): 3v3 en grilla de 3 columnas (~32px en celular);
  2v2 en rombo de 2 columnas (Tito arriba, rivales al medio, vos abajo; ~45px), salvo celular acostado (3 columnas).
  Reusa de GameView: ActionButtons, CardsPanel, chipsOf, bubbleOf. Sonido: teamEventsBetween (audio/events.ts).
  App.tsx: estado `team` aparte ('truco-libre/v1/team', opciones en 'truco-libre/v1/teamconfig'), vos = asiento 0,
  deshacer, IA con ids negativos en el worker. Setup: "Jugadores" 1/2/3 contra (solo truco normal), toggle pica-pica.

## Deuda técnica (revisión dic 2026, el usuario preguntó si el código escala)
- **Escala del multijugador (17/12)**: evaluación y plan en ESCALA.md (solo plan, Adriano decide). Hoy Amigos pregunta cada 3–15 s: el plan gratis se acaba con ~100 horas-jugador/día y se cae todo el servidor (también cuentas de la 50); con 10.000 a la vez ~$350–550/mes y D1 saturada. Propuesta: fase 0 (abaratar polling), A (buzón Durable Object por usuario + WebSocket con hibernación, ~$20–25/mes con 10.000), B (encuentro propio + TURN de Cloudflare, rompe salas con la 50), C (partida en el servidor, para ranking). PeerJS usa por defecto STUN de Google y TURN público de PeerJS (eu-0/us-0.turn.peerjs.com).
Sólido: engine/ y ai/ puros (sin DOM ni UI; corren igual en un servidor), con azar por semilla y ~120 tests;
pocas dependencias; protocolo de red versionado y validado. HECHO (dic 2026): capa de guardado (storage.ts) y App.tsx
partido en src/app/. HECHO (dic 2026): styles.css partido en src/styles/ (16 archivos por pantalla: base, topbar,
controls, home, anotador, learn, game, turn, sheets, net, cards, modals, layout, settings, team, shop), importados EN
ORDEN desde styles/index.css (siguen siendo globales: a igual especificidad gana el que viene después; layout.css pisa
a game.css en pantallas anchas). Se verificó que el CSS compilado salió idéntico. Para mover reglas entre archivos:
comparar el conjunto de reglas del CSS compilado antes y después. Falta: dos motores (game.ts 1v1 y team.ts) con
reglas repetidas. (e2e en CI: HECHO dic 2026.) La red P2P
con anfitrión que ve todo no sirve para ranked: hace falta servidor (el motor puro ya se puede correr ahí).

## Pendientes antes de lanzar la app
- Ver PUBLICACION.md (etapa 0): servidor de conexión propio + TURN (0.peerjs.com no garantiza nada y en datos
  móviles hace falta TURN), política de privacidad, nombre definitivo, dominio propio (recomendado).
- "Aprendé a jugar al truco": HECHO (dic 2026, ver "Aprender a jugar" abajo). Falta que lo prueben personas que no
  saben jugar.

## Ideas de monetización (brainstorm, nada decidido)
- Usuario NO quiere: vidas (pagar por jugar) ni publicidad forzada.
- Usuario (dic 2026): cree que llegar a 10 000 jugadores activos es muy viable si el juego es bueno; su duda es la
  conversión. Prioridad suya: que sea bueno, divertido, cómodo, sencillo y liviano. Estimación con datos de Truco
  Blyts en PUBLICACION.md (~USD 15–250 por mes con 10 000 activos). Propuso un anotador de truco (hecho, ver Inicio).
- Candidatas: cosméticos (mazos, mesas, avatares, voces para cantar), modo historia de pago (gaucho que arranca en el
  colegio y llega a torneos; 1er capítulo gratis; rivales = IA con personalidades), premium/suscripción (análisis de
  partidas con la IA, ligas privadas entre amigos, estadísticas), pase de temporada en ranked (solo cosméticos),
  mazos patrocinados por marcas. Regla: nada que dé ventaja en ranked (no pay-to-win).
- Ojo: torneos con inscripción y premio en plata pueden caer en regulación de juegos de azar (consultar antes).
  El usuario (dic 2026) quiere torneos por dinero real con comisión: le expliqué que en Argentina el juego de azar
  online lo licencia cada provincia (sin ley nacional), que el truco tiene reparto al azar (probablemente cuente como
  azar, como el póker; no confirmado) y que Google Play solo admite apuestas reales con licencia en una lista de
  países donde Argentina no figuraba (verificar). Más KYC, +18, lavado, impuestos y trampas con asistentes de IA.
  Alternativa liviana: torneos gratis con premio de un patrocinador. Queda para cuando haya escala y abogado.
- Monetización más allá de lo estético (dic 2026, el usuario la ve "poco llamativa" al lado de Clash Royale):
  en el truco clásico no se puede mejorar/desbloquear cartas (la jerarquía ES el reglamento; sería pay-to-win).
  Solo cabría en un modo aparte "con poderes" (comodines que suben de nivel, ranked propio): parqueado, es otro
  juego. Ideas del usuario para ese MODO EXTRA, "para mucho más adelante" (dic 2026): 2 comodines por partida
  (sacar/cambiar cartas, bajarle un nivel a la carta del rival) y personajes con habilidades (más chances de
  tener tantos, o de recibir cartas altas para el truco). Nunca en el truco clásico ni en su ranked. Recomendado y aceptado como lo más simple para él (una persona, poca experiencia): PASE DE TEMPORADA
  (niveles con XP por jugar, camino gratis + premium, comprar niveles). Otras ideas: personajes con voz y versos,
  "Truco Pro" (análisis de partidas con la IA de consejos, estadísticas), peñas y torneos privados.
  Pase decidido por el usuario: temporadas de ~2 meses (6 por año; uno por mes es mucho para una persona).
  Diseño acordado en la charla: la config del pase (temporada activa, fechas, niveles, XP, premios) vive en el
  servidor (Worker) para cambiarla al instante sin revisión de las tiendas (Play: horas a 7 días; Apple: 90% en 48 h;
  y la gente tarda en actualizar). Los premios nuevos van en la app con 2–3 semanas de anticipación, dormidos hasta
  la fecha; si los cosméticos se definen como datos (colores/dibujo), pueden llegar sin actualizar. Actualizar el JS
  por aire (Capacitor live updates) lo permite Play para JS en WebView: opción para más adelante.
- REGLA (13/12/2026, pedido del usuario): nada pago en la versión de Play (publicidad, compra de monedas, premium
  del pase) hasta que el usuario cambie el domicilio de su cuenta de desarrollador (Google lo muestra en público al
  cobrar). Hasta que diga que lo cambió, no agregar anuncios ni compras con dinero real a Play sin avisarle antes.
  Anotado en PUBLICACION.md, Etapa 7. No escribir en el repo de quién es el domicilio ni la dirección.
- Requisito previo: cuentas/perfiles (fase 4) para guardar compras. Monetizar recién cuando haya jugadores que vuelvan.
- Modo competitivo con arenas por copas, cosméticos por arena y medallas al top (pedido dic 2026): ver
  PUBLICACION.md. Necesita servidor que mande (hoy el anfitrión P2P ve todo), cuentas con borrado y gente suficiente
  conectada a la vez. Servidor estimado USD 0–5/mes al arrancar (Cloudflare Workers + Durable Objects + D1).
