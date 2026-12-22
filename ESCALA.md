# Escala: pasar el multijugador a avisos del servidor (evaluación 17/12/2026)

Evaluación del 17/12/2026. Adriano aprobó la fase A ese mismo día ("Si"): **hecha en `dev`** (ver "Estado" al final),
sin lanzar.
Los números de costo son **estimaciones**: los precios salen de la documentación de Cloudflare (dic 2026),
el uso por jugador es una suposición explicada en cada caso.

## Cómo funciona hoy

| Parte | Cómo se entera | Servidor |
|---|---|---|
| Amigos y retos | La app le pregunta al servidor cada 15 s; cada 4 s si hay un amigo conectado y libre; cada 3 s mientras esperás que acepten tu reto; cada 60 s en partida; nada con la app en segundo plano. Corre en cualquier pantalla, con la sesión iniciada. | Nuestro Worker + D1 |
| Salas en red | Ya es "empujado": conexión directa entre celulares (WebRTC con PeerJS). Para encontrarse usan el servidor público y gratis de PeerJS (0.peerjs.com, por WebSocket); si no pueden conectarse directo, el TURN público de PeerJS (eu-0 / us-0). Ninguno es nuestro ni tiene garantía. El anfitrión arbitra y tiene todas las cartas en su celular. | Ninguno nuestro |
| Espectador | Se conecta directo al anfitrión, que le reenvía la partida. | Ninguno |

Cada pregunta de Amigos hace: verificar el token de Google, actualizar "visto" (como mucho cada 45 s)
y 5 consultas a D1 (amigos con perfiles, historial de partidas entre amigos, bloqueos, retos que te llegaron,
tu último reto). El historial crece con cada partida jugada.

Uso real hoy (toda la cuenta): ~380 pedidos por día al Worker, ~49.000 filas leídas de D1 por día. Hoy cuesta $0 de cualquier forma.

## El problema con miles de jugadores (si queda como está)

Suposición: ~400 preguntas por hora por jugador en promedio (900 si tiene un amigo libre), ~50 filas leídas por pregunta.

- **Plan gratis** (100.000 pedidos/día, 5 millones de filas leídas/día): se acaba con unas **100 horas-jugador por día**
  (por ejemplo 50 personas, 2 horas cada una). Al pasarse, el Worker y D1 devuelven error hasta el día siguiente,
  y como es el mismo servidor de las cuentas, **también se caen cuentas y monedas de la versión 50**.
- **Plan pago ($5/mes)**, 1.000 conectados a la vez durante 6 h por día: ~70–110 millones de pedidos por mes → **~$25–40/mes**.
- 10.000 a la vez: **~$350–550/mes**. Además D1 no da abasto: una base atiende las consultas de a una
  (con ~1 ms por consulta el techo es ~1.000 por segundo, según la documentación) y 10.000 jugadores generan ~5.500 por segundo.
  Con 1.000 ya serían ~550 por segundo, la mitad del techo.

## Plan: Durable Objects + WebSocket con hibernación

Cada jugador deja abierto un WebSocket con **su buzón** (un Durable Object por usuario). El buzón duerme mientras no pasa nada
(dormido no se cobra tiempo; los ping de mantenimiento se contestan solos y no lo despiertan).
Cuando alguien te reta, el Worker guarda el reto en D1 como hoy y avisa a tu buzón, que te manda "te retaron" al instante (menos de 1 s).
La app pide el estado completo solo al recibir un aviso, al abrir Amigos y cada 60 s mientras la pantalla de Amigos está abierta
(para "conectado / jugando"). El buzón sabe si estás conectado y actualiza "visto" al conectar y desconectar.

Por jugador y por hora: ~30 pedidos al Worker y ~150 consultas a D1 (hoy: ~400–900 pedidos y ~2.000–4.500 consultas).

| | Hoy (preguntar cada tanto) | Con avisos (WebSocket) |
|---|---|---|
| Tiempo que tarda en llegar un reto | 3–15 s | menos de 1 s (medido: 0,4 s) |
| 1.000 a la vez, plan gratis | se acaba en minutos | se acaba en ~2 h por día |
| 1.000 a la vez, plan pago | ~$25–40/mes | ~$5–6/mes |
| 10.000 a la vez, plan pago | ~$350–550/mes y D1 saturada | ~$20/mes solo amigos; **~$35–40/mes** con todo |

Corrección de la revisión aparte (17/12/2026): la primera cuenta (~$20–25 con 10.000) era **solo de amigos**. Jugando,
la app también manda lo ganado en cada mano (`/cuenta/hechos`, ~40–90 pedidos por hora; lo hace también la 50) y el
buzón se revisa cada 10 min. Con eso, ~50 pedidos al Worker por hora por jugador (mitad amigos, mitad hechos):
**~$35–40/mes con 10.000 a la vez 6 h por día** (~$150 si fuera 24 h). D1 queda en ~570 consultas por segundo con
10.000, la mitad de su techo. Mejora pendiente (versión futura, la 50 seguiría igual): mandar los hechos por partida o
cada 2–3 min en vez de por mano.

### Compatibilidad con la 50

Amigos no existe en la 50: no hay nada que mantener. Las cuentas de la 50 (`/cuenta`, hechos, compras, `/version`) siguen por HTTP igual.
El HTTP de Amigos queda como respaldo por si el WebSocket no conecta (redes que lo bloquean). OJO (revisión aparte de
la 0.2.0, 22/12/2026): ese respaldo NO es lento: pregunta como antes (cada 15 s, 4 s con un amigo libre, 3 s esperando
un reto; 400–900 pedidos por hora por jugador). Por eso el worker.js de producción tiene que ir con el binding BUZON y
su migración (server/README.md) y después verificar que POST /cuenta/amigos devuelva `push: true`; si no, el plan
gratis se termina enseguida. Pendiente: bajar a 30–60 s después de varios reintentos fallidos.
Revisión aparte 0.2.0: con todo (hechos por mano, verificar el token) da ~USD 45–55/mes con 10.000 a la vez 6 h por
día y D1 cerca de su techo (~1.000 consultas/s) en el pico; antes de llegar ahí, mandar los hechos por partida. Al
reiniciarse los buzones (Worker nuevo) ya no vuelven todos juntos: el primer reintento va entre 1 y 15 s y el pedido
de estado se demora 0–10 s al azar.

### Fases

| Fase | Qué | Esfuerzo | Compatibilidad |
|---|---|---|---|
| 0 | Abaratar lo de hoy sin cambiar cómo se sube el servidor: cada 3–4 s solo "¿hay novedades?" (1 fila por índice) y el estado completo cuando hay novedades o cada 60 s; las consultas en un solo lote. Baja ~5 veces las consultas a D1, **no** los pedidos al Worker. | unas horas | sin problema |
| A | Buzón por usuario + WebSocket. Retos y solicitudes al instante. Incluye adaptar la prueba automática de Amigos. | 2–3 días | sin problema (Amigos es nuevo) |
| B | Servidor de encuentro propio (en un Durable Object) en vez de 0.peerjs.com, y TURN de Cloudflare (1.000 GB/mes gratis, después $0.05/GB; una partida de truco son unos KB). Arregla "no se puede conectar con datos móviles" y deja de depender de un servidor ajeno. | 2–3 días | juega con la 50 y la 0.2.0 por 0.peerjs.com, que queda de respaldo |
| C | La partida corre en el servidor (un Durable Object por sala; el motor ya es TypeScript puro). Nadie puede ver las cartas del rival, se puede reconectar, anda en cualquier red. Necesario para ranking. Extra estimado: del orden de $10/mes con 10.000 jugando. | 1–2 semanas | rompe salas con las anteriores: subir NET_VERSION |

## Estado (17/12/2026)

- **Fase A hecha en `dev`** (commit 501168b): `server/src/buzon.ts` (clase `Buzon`), `GET /cuenta/amigos/avisos`,
  `src/app/useFriends.ts`. Medido en la prueba de punta a punta: el reto llega en 0,4 s (antes 2,7 s) y 3 personas con
  la lista de amigos abierta hacen 0 pedidos en 12 s (antes ~9); si se corta la conexión, se reconecta sola.
- Revisión aparte: primera pasada NO APRUEBO (arreglado), segunda APRUEBO.
- Al subir un Worker nuevo se reinician todos los buzones y los celulares se reconectan: por eso los reintentos llevan
  un tanto al azar (no vuelven todos en el mismo segundo).
- Falta probar en el servidor de prueba (solo con Cloudflare de verdad): que conecte, los "pong", modo avión 3 min,
  salir y volver a la app, y que el buzón dormido no cobre tiempo (métricas del Durable Object).

## Fase B (22/12/2026)

**Hecha en la rama `claude/focused-mendel-bm8550`, sin mezclar en `dev`, sin activar y sin lanzar** (versión 0.3.0).
Plan, costos y qué ve cada versión: docs/PLAN-0.3.0.md. Activación: server/README.md "Sala y TURN".
- `server/src/sala.ts` (un Durable Object por sala, duerme entre mensajes, 0 D1) y `server/src/ice.ts` (credenciales TURN).
- 0.peerjs.com queda de respaldo: el que crea la sala se anota en los dos. Así una caída nuestra no corta el juego en red, y
  las versiones viejas siguen jugando en red con la nueva (`NET_VERSION` no cambia).
- Lo que sale del cálculo de siempre: el TURN se cobra por GB pasados los 1.000 y no tiene tope automático.

## Decisiones para Adriano

1. **Plan pago de Workers ($5/mes)**: con lo de hoy, el gratis aguanta ~100 horas-jugador por día y al pasarse se cae todo el servidor.
   Con avisos aguanta más, pero igual conviene pasarse al pago antes de promocionar.
2. **Cómo se sube el servidor**: los Durable Objects se despliegan con `wrangler` (no encontré en la documentación que el editor del panel
   pueda crear clases nuevas; no lo confirmo). Opciones:
   - GitHub Actions con un token de Cloudflare: el permiso "Workers Scripts: editar" vale para toda la cuenta, así que en teoría podría tocar "tera" (solo se tocarían los trucardo).
   - Correr `wrangler deploy` desde su PC (un comando).
   - Seguir pegando el worker.js a mano y quedarse en la fase 0.
3. **Cuándo**: fase A antes de lanzar Amigos (recomendado), o lanzar con la fase 0 y hacer la A después.
