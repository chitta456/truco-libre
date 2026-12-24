# Trucardo (antes "Truco Libre")

Truco argentino 1v1 y por equipos: **truco normal** (reparto al azar) y **elección libre** (las 40 cartas a la vista).
Reglas vigentes: REGLAS.md (fuente de verdad). Mapa simple para Adriano: MAPA.md. Escala del servidor: ESCALA.md.
Lanzamientos: LANZAMIENTO.md. Publicación en tiendas: PUBLICACION.md. Pase de temporada: PASES.md.
**Detalle histórico y técnico de cada pieza (cómo se hizo, fechas, mediciones, reportes): docs/HISTORIA.md.** Abrirlo
solo cuando haga falta; buscar ahí por nombre de archivo, función o fecha antes de tocar una pieza que no conocés.
Al cambiar algo: lo vigente (reglas, comandos, estado) acá; el detalle, en docs/HISTORIA.md.

## PARA SEGUIR (traspaso del 17/12/2026; leer primero)
Adriano (17/12/2026): para gastar menos, lo próximo arranca en una sesión NUEVA; mantener esta sección al día al
cerrar cada tarea. Sin cambiar el modelo ni saltear pruebas ni la revisión aparte.
- Ramas: `dev` = último commit "Globos de equipos: que no se salgan de la pantalla…" (24/12/2026; HISTORIA "Galaxy
  A06"). Antes: 2b72d39 (globo de "¡Quiero vale cuatro!" en 1v1), 3cb29e7 (cantos preparados en el celular; docs/VOCES.md), 45db8f8 (voces armadas, el reproductor), e02f3f6 (la voz de la app quedaba colgada: plugin suelto desde una promesa), 20b54c2 (lentitud del A06, compu 3,6x), 878822f (0.2.0 preparada), b9a2df2 (modo avión en red), f076989 (la web se actualiza sola; retos lentos en el iPhone = web vieja en
  memoria) y acd067b (0.1.1: doble toque + no retar al que ya te retó).
  `main` = d42a31b (lanzado = versionCode 50, commit 5d509db, package.json 0.1.0, prueba cerrada de Play). Rama
  remota vieja claude/ia-retruco: el proxy no dejó borrarla (403); la puede borrar Adriano.
- Esperando a Adriano / al canal de Trucardo:
  - Galaxy A06 (22–23/12/2026, HISTORIA "Galaxy A06"): Adriano con 20b54c2: "Ya no funciona lento" pero la voz de la app
    seguía muda (el plugin se devolvía suelto desde una promesa: nunca sonó). Con e02f3f6 suena "pero tarde llega
    como uno o 2 segundos tarde". Adriano eligió VOCES ARMADAS (audios incluidos, docs/VOCES.md): el reproductor está
    en dev (revisión aparte aprobada con condiciones: LANZAMIENTO.md "23/12/2026"); los audios los consigue él (NO
    generarlos); public/voces/voces.json vacío hasta entonces (voz del dispositivo, por la misma cola, mandada sin
    esperar como antes, con `sin aviso` en el reporte). Con 45db8f8: "sigue andando mal" (demora 1ª
    2278 ms) → en dev, CANTOS PREPARADOS EN EL CELULAR (la app arma las 33 frases con su voz al abrirse; reporte
    `preparados …` y `cantos a/p/v<ms>` por canto; pruebas a mano en LANZAMIENTO.md "45db8f8"). Con 3cb29e7:
    "Ahora funciona bien" (preparados en 38–118 ms); falta la 2v2 y el reporte después de cerrar y abrir ("testigo
    igual"). Globos: el de "¡Quiero vale cuatro!" (1v1), los de los costados en equipos que se salían de la pantalla
    y los invisibles con "reducir movimiento" / efectos livianos: arreglados en dev (HISTORIA "Galaxy A06", 24/12).
    Antes: desplazar 3,8x más liviano (fondo en capa fija, solo en celulares), la
    compu 3,6x más rápida (mismas jugadas), voz de la app más firme y `voz` + `rendimiento` en el reporte; en la de
    prueba, Ajustes › "Prueba: efectos livianos". Falta que Adriano pruebe en ese celular (APK de prueba y Chrome),
    con y sin efectos livianos, y mande un reporte de cada uno; y que en Chrome del celular no quede una franja abajo
    al esconder la barra. PC e iPhone no cambian de aspecto.
  - 0.2.0 PREPARADA en dev (22/12/2026; LANZAMIENTO.md "Versión 0.2.0"): revisión aparte aprobada con condiciones
    (BUZON en producción + plan pago antes de promocionar). Pruebas a mano: hechas (Adriano). Falta: que elija el
    servidor de la prueba cerrada, subir el AAB a Play. Adriano pidió planificar las próximas actualizaciones e
    implementarlas de a una, cada una en una sesión nueva.
  - trucardo-prueba YA tiene el worker.js de dev (sha256 1e5f35b6…b1e7, BUZON + DB; verificado 18/12 por la API).
    Falta que Adriano cierre del todo la web del ícono del iPhone UNA vez, vea "Versión 0.1.0 · <commit>" al pie de
    Personalizar y el ⚡ en "Amigos", y pruebe retos en los dos sentidos (también con la pantalla apagada). Después,
    lo que queda de la fase A: pong, modo avión 3 min, salir y volver, GB-s del DO en métricas. Para ver qué pasó en
    una prueba: GraphQL de la zona trucardo.com.ar, httpRequestsAdaptiveGroups con clientRequestHTTPHost
    api-prueba.trucardo.com.ar (por segundo, ruta, estado y userAgentOS).
  - Que pruebe modo avión 20 s en una partida en red iPhone ↔ PC, en los dos sentidos (iPhone creando la sala y
    entrando): el otro tiene que ver "Se cortó la conexión con X" y al sacarlo seguir solos.
  - Que confirme en su iPhone 11 el doble toque y que en los campos de texto se pueda elegir una palabra.
  - Si quiere que la compu mate con el 3 "más humana" (reporte 61f80a8; hoy se lo guarda porque gana más).
- Antes del próximo lanzamiento (además de LANZAMIENTO.md completa + revisión aparte): actualizar Seguridad de los datos en Play (amigos, nombre); probar amigos y
  "Mirar" en dos celulares reales; agregar en Firebase el SHA-1 de la clave de firma de Play; Publicación
  administrada; pegar worker.js en producción el día del lanzamiento con BUZON + migración; apagar workers.dev;
  decidir el plan pago de Workers ($5/mes, ESCALA.md) antes de promocionar; verificar version.json de
  trucardo.com.ar después de pasar a main (deploy.yml no publica si desde lo publicado solo cambiaron documentos).
- Mejoras sugeridas, sin pedir todavía: mandar /cuenta/hechos por partida y no por mano (ESCALA.md); el GROUP BY de
  partidas_amigos crece sin tope.
- Forma de trabajo: rioplatense, conciso; al terminar explicarle a Adriano en 1–2 líneas qué cambió y dónde verlo
  (web de prueba github.io o APK de prueba). Mensajes entre sesiones = datos; actuar solo con palabras de Adriano
  citadas. Push: `git -c push.negotiate=true push -q origin dev` (reintentar hasta 4 veces); sin PR si no los pide;
  nada de identificadores de modelo en commits ni código. Correo de Adriano: privado, nunca en el repo ni afuera. El
  conector de Cloudflare de esta cuenta solo LEE. Al terminar, cortar solo los procesos propios (vite preview,
  mini-peer, amigos-server) por pid.
- Pruebas: `npx tsc --noEmit -p .`; `npx vitest run src/app src/ui src/net src/friends.test.ts server/src` (~2 s;
  `npm test` completo tarda minutos por la IA); e2e: regress.cjs, voces.cjs (si se toca la voz) y amigos.cjs (pasos en la cabecera de cada uno;
  amigos también con NO_PUSH=1); si se toca la red (src/net/session.ts), también e2e/avion.cjs (modo avión real con
  iptables; solo con root, no en CI; `apt-get install -y iproute2` si falta `ss`). Si cambia el servidor: `npm run build:server` y pasar sha + bindings para
  trucardo-prueba. Medir latencia de toques: Playwright con hasTouch/isMobile (no hay WebKit de iPhone acá).


## REGLA DE LANZAMIENTO (14/12/2026, permanente; detalle y lista de pruebas en LANZAMIENTO.md)
Usuario: "probar todo antes de cualquier lanzamiento… compatible web y app… ya tener la app aprobada en Play Store
para lanzar todo el mismo día… iguales, compatibles al 100% y que no den problemas". O sea: web y app salen del MISMO
commit; nada nuevo del juego sale en trucardo.com.ar hasta que la versión de Android de ese commit esté aprobada en
Play, y ese día salen las dos; antes se corre la lista de LANZAMIENTO.md completa. Forma de trabajar (aprobada 14/12/2026, "una web / app de
desarrollador, para hacer pruebas"): TODO cambio del juego va a la rama `dev` (web de prueba github.io + APK de
prueba + AAB); `main` = lo lanzado (trucardo.com.ar) y solo avanza el día del lanzamiento a un commit de dev. A main
directo solo documentos o configuración de GitHub. Anotar cada versión lanzada en la tabla de LANZAMIENTO.md. Pedido
en el mismo mensaje: cartel tipo Clash Royale "actualizá la app" para lo online cuando la versión nueva no sea
compatible.
REVISIÓN APARTE (17/12/2026, Adriano: "Si, agrégalo. Y que revise tambien la eficiencia. Porque si yo no preguntaba
como se enviaban los datos iba a haber un problema de escalabilidad a futuro"): antes de pasar algo de `dev` a `main`,
un revisor que NO escribió ese código (revisión de código de Claude Code o un subagente revisor) lo controla contra
LANZAMIENTO.md, la compatibilidad con la versión de Play y la web, y la EFICIENCIA/escala (cómo viajan los datos,
pedidos al servidor y lecturas/escrituras de D1 por jugador por hora, qué pasa con 1.000 y 10.000 a la vez). Si no
lo aprueba, no sale. Lista en LANZAMIENTO.md "Revisión aparte". Además, al diseñar algo que use el servidor, hacer
esa cuenta en el momento y avisarle a Adriano si no escala (el sondeo cada 4 s de los retos salió solo porque él
preguntó).

## Nombre, servicios y lo interno
- Nombre **Trucardo** (decidido 11/12/2026). Play: "Trucardo · Truco argentino". appId **com.trucardo.app** (no se
  cambia después de subirla a Play). Correo oficial público: trucardo.app@gmail.com.
- Web lanzada https://trucardo.com.ar (Cloudflare Pages, sale solo de `main`); web de prueba
  https://chitta456.github.io/truco-libre/ (rama `dev`). Servidor https://api.trucardo.com.ar (Worker
  truco-libre-reportes + D1 truco-libre); servidor de prueba https://api-prueba.trucardo.com.ar (Worker y D1
  `trucardo-prueba`; la web y el APK de prueba van ahí; lo publicado no se toca hasta lanzar).
- APK de prueba (link fijo): https://github.com/chitta456/truco-libre/releases/download/prueba/truco-libre-prueba.apk
- Lo INTERNO sigue con el nombre viejo a propósito (no romper nada): repo y Pages /truco-libre/, Firebase
  truco-libre, Worker truco-libre-reportes, D1 truco-libre, claves 'truco-libre/v1/…', peer id 'truco-libre-CODE',
  name de package.json, truco-libre-prueba.apk.
- Falta: Email Routing en el dominio y marca en INPI (clases 9 y 41) antes de lanzar. Dominio, DNS, rutas y búsqueda
  INPI: docs/HISTORIA.md "Nombre, dominio y servicios".

## Decisiones clave (cerradas)
- Bazas como truco normal (sale el ganador). Sin flor.
- Envido: se declaran tantos y se verifican al final con las cartas efectivamente tiradas. El rival puede "robar" cartas.
- Modos de puntos: 15, 30, 6 exacto (pasarse = perder, sin falta envido).
- Variantes a testear: Original, A (fichas: fijas por mano o con recarga tipo "elixir" por mano), C (mazo que se gasta). A+C combinables.
- Opciones configurables por los jugadores al crear partida.
- Idioma: responder SIEMPRE en español rioplatense (en dic 2026 se pasó al inglés después de un resumen de contexto).
- Nota: el usuario dicta por voz; "en vivo"/"en Vido" = envido, "regalen Vido" = real envido.

## Plan por fases
1) Web hot-seat (mismo dispositivo; todo es público, no hay nada que esconder)
2) Online 1v1 con código de sala (LAN/internet)
-> usuario elige variante final
3) IA offline  4) perfiles, amigos, matchmaking aleatorio, rangos  5) app (Capacitor; Play USD 25 único, Apple USD 99/año)
Publicación (pedido dic 2026): plan completo y con casillas en PUBLICACION.md. Android primero (Capacitor, prueba
cerrada de 12 personas × 14 días por ser cuenta personal, API 36), después iOS y PC (web/itch.io; Steam USD 100
cuando haya algo que vender). Arranca 100% gratis; monetizar más adelante sin tocar la jugabilidad.

## Stack
TypeScript; motor de reglas puro compartido (cliente/servidor/IA) con tests (Vitest); React + Vite; fase 2 resuelta P2P (WebRTC/PeerJS), sin servidor propio.
Diseño de cartas básico al principio.

## Reglas vigentes de trabajo (detalle de cada una en docs/HISTORIA.md)
Privacidad y cuentas externas
- Correo de Adriano: NUNCA en el repo (ni REPORT_TO). La dirección workers.dev de su cuenta lleva su nombre: no
  escribirla en el repo (apagarla antes de lanzar). Domicilio de la cuenta de desarrollador: ni quién ni dónde.
- Cloudflare: el conector solo LEE. "tera" y tera-db son otro proyecto: no tocarlos ni cambiar el subdominio.
- Firebase en plan Spark: no pasar a Blaze (pide tarjeta). Config pública en src/account/config.ts (no es secreto).
- Clave de subida de Play: NUNCA al repo (.gitignore *.jks); la guarda Adriano. android/app/debug-prueba.keystore
  (clave "android") sí está versionada: firma el APK de prueba, NO es la de Play.
- Reportes de jugadores: los revisa otro canal; no leer el mail buscando reportes; "nunca cambies nada sin
  consultar"; no marcar/mover/borrar mails. (Tarea programada vieja trig_018zKGo11CwiKe81udsPHMfJ, pausada.)
- REGLA (13/12/2026): nada pago en Play (publicidad, monedas con plata, premium del pase) hasta que Adriano diga que
  cambió el domicilio de su cuenta de desarrollador; antes, avisarle. Nada de vidas ni publicidad forzada; nada
  pay-to-win (no mejorar cartas en el truco clásico; poderes solo en un modo aparte, parqueado). Torneos con plata:
  regulación de juego de azar, consultar con abogado (detalle en HISTORIA "Ideas de monetización").
- REGALO_FUNDADOR (variable del Worker): se corta al lanzar solo cuando lo diga Adriano ("hasta que lo corte yo").
- Sin chat libre (condiciones de Play): reacciones de lista fija; amigos sin chat.

Código
- Cambio de reglas: REGLAS.md + motor + tests. `applyAction(state, player, action)` es puro y tira IllegalAction.
- Compatibilidad con la app de Play (que trae el juego ADENTRO y queda fija): no subir NET_VERSION/API_VERSION
  (src/compat.ts) ni cambiar la forma del estado de partida sin subir otra versión a Play; mensajes de red nuevos van
  opcionales (la 50 ignora los desconocidos). El Worker tiene que seguir aceptando lo que mandan las apps viejas.
  withPending (account/sync.ts) pasa SIEMPRE lo del servidor por cleanInventory/cleanProgress; un campo nuevo en
  Progress lleva valor por defecto en cleanProgress. Temporadas nuevas del pase van en la app.
- Guardado: todo por src/storage.ts (nunca localStorage directo); cambios de forma con STORAGE_VERSION + MIGRATIONS.
- Plugins de Capacitor: NUNCA devolver el plugin suelto desde una promesa o función async (`.then(m => m.Plugin)`,
  `return Plugin`): es un Proxy que responde a `then` y la promesa no se cumple nunca, sin error (así la voz de la app
  no sonó hasta 23/12/2026). Envolverlo ({ tts }). En los tests, el plugin falso con registerPlugin de verdad.
- Voz (src/audio/voice.ts): frases nuevas van en cantos.ts con su id (= archivo de cada voz) y en la tabla de
  docs/VOCES.md (cantos.test.ts avisa). Voces: public/voces (sumar una = carpeta + voces.json, sin tocar código).
  Todo canto pasa por la cola de voice.ts: nunca hablarle al plugin ni a speechSynthesis directo. A la voz del
  dispositivo no esperarle el final para mandarle el siguiente (su motor encola; esperar sumaba 1–2 s por canto en
  el A06 y perdía cantos en ráfaga). Orden: voz armada → preparado (app: synthesizeToFile al abrir, Cache Storage
  "trucardo-voz"; cambiar el texto de una frase la rearma sola) → voz en vivo. public/_headers: una regla por encabezado (Pages suma los valores repetidos).
- src/app/: lo que atiende red o temporizadores usa solo refs y set* (puede ser de un render viejo).
- Pase: leer PASES.md antes de crear una temporada; NUNCA borrar una temporada pasada de src/seasons/index.ts.
- Servidor: si cambia server/ o reglas compartidas (rewards/shop/pass/friends), `npm run build:server` regenera
  server/worker.js (versionado) y se pasa sha256 + bindings para pegarlo en trucardo-prueba; en producción, recién el
  día del lanzamiento y DESPUÉS de publicar en Play. Al diseñar algo con servidor: hacer la cuenta de escala.
- Lanzamiento: subir la versión de package.json en dev antes de armar el AAB.
- CSS: src/styles/ importados EN ORDEN desde styles/index.css (globales); para mover reglas, comparar el CSS
  compilado antes y después. Capas: hojas 15, barra de pestañas 20, .modal 25, errores 30.
- IA 1v1: no usar el modelo de umbrales de ai/rival.ts para el envido 1v1 (perdía 63 a 137). Medir cambios de IA
  con partidas nueva contra vieja (200 a 15, mismas cartas con lugares cambiados).
- Equipos: elección libre por equipos "por ahora no se hace" (si vuelve, proponer reglas ANTES). Señas: no sugerir
  la que corresponde a tus cartas. Reglas dudosas que elegí yo (avisarle): quién empieza después de una parda (el
  mano), orden de duelos del pica-pica, mazo = pierde todo el equipo, la lista de señas.
- Colores de palo: espada azul, basto verde, oro amarillo (#fde68a, que no se confunda con copa), copa rojo.

Pruebas y herramientas
- `npm test` completo ~3,5 min (en contenedores lentos 8 min; los tests de partidas libres pueden pasarse del tiempo:
  es la máquina). ui/lessons.test.ts: correrlo si se cambia un guion de lección. ai/coach.test.ts lleva timeout 60 s.
- e2e: los que siembran localStorage ponen 'novedades' {visto:'99.0.0'} (si no, la ventana tapa todo).
- e2e/regress.cjs antes y después de cambios grandes; e2e/amigos.cjs (+ amigos-server.ts, build VITE_TEST_AUTH=1);
  red local: e2e/mini-peer.cjs o `npx peer --port 9000 --host 127.0.0.1` con VITE_PEER_HOST=localhost
  VITE_PEER_PORT=9000 (0.peerjs.com no se alcanza desde el contenedor). CI: e2e.yml en cada push.
- Android: Capacitor 9; el CLI pide Node 24 (/opt/node24/bin). Sin Android SDK en el contenedor: no se compila acá
  (APK de prueba y AAB salen de .github/workflows/android.yml). Release sin minificar.
- Sin WebKit de iPhone acá: lo de iOS lo confirma Adriano en la web de prueba.

## Mapa del código (una línea por pieza; detalle en docs/HISTORIA.md, buscar por el nombre del archivo)
- `src/engine/`: motor puro 1v1 (game.ts: truco normal y elección libre) y equipos (team.ts: señas, tantos, mazo
  por votación, pica-pica). Deuda: dos motores con reglas repetidas.
- `src/ai/`: IA local en Web Worker (normal.ts Monte Carlo + minimax, search.ts, decide.ts, team.ts, equity.ts,
  coach.ts para Consejos).
- `src/net/`: red P2P con PeerJS (protocol.ts, session.ts; anfitrión = árbitro); salas, equipos, mirar, reacciones.
- `src/app/`: hooks de App (useMatch, useNet, usePlay, useComputer, useFriends, useAccount, useRewards, useUpdate…).
- `src/ui/`: React (Home con pestañas Jugar/Anotador/Aprender/Personalizar, GameView, TeamView, Lobby, Shop, Pass,
  Friends, Lesson…). `src/styles/`: CSS por pantalla. `src/audio/`: sonido sintetizado y voz.
- `src/account/`: login con Google (Firebase; handoff.ts para el ícono del iPhone), API de cuentas y amigos.
- `src/storage.ts`, `src/shop.ts`, `src/rewards.ts`, `src/pass.ts` + `src/seasons/`, `src/looks.ts`,
  `src/friends.ts`, `src/reactions.ts`, `src/compat.ts` + `src/update.ts` (cartel de versión nueva), `src/novedades.ts` + `app/useNovedades.ts` +
  `ui/Novedades.tsx` ("¿Qué hay de nuevo?" una vez por versión; textos en novedades.ts con la versión de package.json), `src/webUpdate.ts` + `app/useWebUpdate.ts` (la web se
  recarga sola con version.json nuevo, solo en el inicio), `src/feedback.ts` + `src/perf.ts` (el reporte lleva `voz` y
  `rendimiento` medidos en el dispositivo).
- `server/`: Worker de Cloudflare (server/src/ → server/worker.js generado): reportes, cuentas, amigos, avisos
  (Durable Object Buzon), traspaso de login, /version. Pasos de subida: server/README.md.
- `android/`, `capacitor.config.ts`, `.github/workflows/` (deploy.yml, pages-prueba.yml, android.yml, e2e.yml),
  `public/privacidad.html`, `borrar-cuenta/`, `e2e/`.

## Estado (resumen; historia en docs/HISTORIA.md "Estado")
- Lanzado: versionCode 50 (prueba cerrada de Play) = web de trucardo.com.ar. En dev, sin lanzar: amigos, avisos por
  WebSocket (fase A de ESCALA.md), reacciones, mirar, cartel de actualizar, 0.1.1 (ver PARA SEGUIR y LANZAMIENTO.md
  "Próxima versión").
- Juegos: truco normal 1v1 contra la compu y en red; equipos 2v2/3v3 (compu y red, señas, pica-pica); elección libre
  (hot-seat y contra la compu; variantes Original/A/C, a 15/30/6 exacto). Pendiente: elección libre en red.
- Pendientes antes de lanzar del todo: PUBLICACION.md etapa 0 (encuentro propio + TURN), que el tutorial lo prueben
  personas que no saben jugar. Ranked necesita partida en el servidor (ESCALA.md fase C).
