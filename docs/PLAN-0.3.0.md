# Plan 0.3.0: servidor de encuentro propio y TURN (fase B de ESCALA.md)

22/12/2026. Rama `claude/focused-mendel-bm8550`, salida de `dev` (20b54c2). **No se mezcla en `dev` ni se lanza hasta
que lo diga Adriano**: la 0.2.0 tiene que poder corregirse y salir sin esto.

## Qué se quiere arreglar

- Para encontrarse, las salas usan 0.peerjs.com: es ajeno, gratis y sin garantía. Si se cae, no hay juego en red.
- Con datos móviles muchas veces los celulares no se pueden conectar directo. Hace falta un TURN (un servidor que
  pasa los datos); hoy se usa el público de PeerJS, también sin garantía.

## Qué cambia

**Servidor** (mismo Worker, mismo `worker.js`):
- `GET /sala/<CÓDIGO>/peerjs` (WebSocket): un Durable Object por sala (clase `Sala`, binding `SALAS`). Habla el mismo
  idioma que el servidor de PeerJS, así la app sigue usando la librería `peerjs`. Solo pasa los mensajes para armar la
  conexión; las jugadas siguen yendo de un celular al otro. No guarda nada y no usa D1. Duerme entre mensajes.
- `GET /red/ice`: credenciales TURN de Cloudflare que vencen a las 2 h. La clave queda en el servidor
  (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`). Sin la clave contesta una lista vacía y la app usa lo de hoy.

**App** (`src/net/`):
- El que crea la sala se anota en nuestro servidor y, con el mismo código, también en el de PeerJS (**respaldo**).
- El que entra prueba primero en el nuestro; si no contesta o la sala no está ahí, prueba en el de respaldo.
- Usa el TURN propio cuando el servidor le da credenciales.
- El reporte ("¿Algo que debamos mejorar?") dice cómo conectó: servidor propio o respaldo, directa o por TURN.
- `NET_VERSION` sigue en 6: las versiones anteriores juegan en red con esta (Adriano, 22/12/2026: "Dejarlas jugar"; al
  principio se había subido a 7 para cortarlas). Lo que es sin conexión no se toca.

## Qué ve un jugador con una versión anterior

| Situación | Qué pasa |
|---|---|
| 0.1.0 (la 50 de Play) o 0.2.0 con la 0.3.0, cree la sala quien la cree | Juegan. Se encuentran por el respaldo, que es el único servidor que conocen las viejas. |
| Lo mismo, con datos móviles | Si no pueden ir directo, alcanza con que la 0.3.0 use nuestro TURN. |
| 0.2.0 con el worker.js nuevo ya publicado | Un cartelito que sugiere actualizar y se puede cerrar. No frena nada. |
| Dos con versiones viejas | Igual que hoy, sin las mejoras. |

Límites con una versión vieja: si se cae 0.peerjs.com no se encuentran (entre dos 0.3.0, sí), y la 0.3.0 tarda unos segundos
más en reconectarse a una sala vieja. Entre dos viejas con datos móviles puede no conectar, como hoy. Sin el respaldo no se
encontrarían nunca: por eso el que crea la sala se anota en los dos, y no hay que sacarlo mientras haya versiones viejas.

## Qué pasa si nuestro servidor se cae (o todavía no tiene lo nuevo)

- Partida en curso: sigue, porque va de un celular al otro. Por TURN también (es otro servicio de Cloudflare).
- Crear o entrar a una sala, o reconectarse: por el servidor de respaldo, solo, con unos segundos más de espera.
- Sin credenciales TURN: STUN de Google y TURN de PeerJS, igual que hoy.
- Si se caen los dos servidores: "No hay conexión con el servidor del juego…" y sigue intentando.

## Costo estimado

Precios de la documentación de Cloudflare (dic 2026). Medido: una partida 1 contra 1 a 30 manda ~0,7 MB del que crea la
sala al otro (169 jugadas de ~4 KB); a 15, ~0,1 MB. Lo demás son suposiciones: 2–3 salas por hora por jugador, 20 % de
las partidas por TURN, 6 h por día.

| | Por jugador y por hora | 1.000 a la vez | 10.000 a la vez |
|---|---|---|---|
| Pedidos al Worker | ~3–8 | ~0,5–1,5 M/mes | ~5–14 M/mes: **~USD 2–4** |
| Durable Object `Sala` | ~3–8 + mensajes (20 = 1) | incluido | ~USD 1–2 |
| D1 | 0 | 0 | 0 |
| TURN (1.000 GB/mes gratis, después USD 0,05/GB) | ~0,3 MB | ~50 GB: USD 0 | ~500 GB: USD 0; si TODAS pasaran por TURN, ~2.700 GB: ~USD 85 |

- El TURN también lleva los controles que WebRTC manda cada pocos segundos: puede ser hasta el doble de lo de la tabla
  (estimado en la revisión, sin medir; se mide con `egressBytes` en la prueba).
- Una pestaña olvidada buscando una sala que no existe más: ~50 conexiones por hora a nuestro servidor (y se va
  espaciando); con nuestro servidor caído, cada sala abierta prueba una vez por minuto.
- No agrega sondeo: el latido va cada 30 s y lo contesta Cloudflare sin despertar la sala.
- Plan gratis: 100.000 pedidos por día **entre todo** el Worker. Esto suma poco, pero sigue valiendo lo de ESCALA.md:
  plan pago (USD 5/mes) antes de promocionar.
- Ojo con el TURN: Cloudflare no corta solo al pasar los 1.000 GB, cobra. Las credenciales vencen y se piden solo desde
  la app, pero alguien decidido las puede sacar y usar como quiera: a 100 Mbps, los 1.000 GB se van en un día y después son
  ~USD 54 por día. Por eso, antes de cargar la clave: alerta de facturación, `ICE_LIMITER` y el OK de Adriano al riesgo.
  Si algo raro pasa, borrar la clave (el juego sigue con lo de respaldo).

## Lo que hay que activar a mano (no se activó nada)

Los pasos exactos están en server/README.md, "Sala y TURN": binding `SALAS` + migración `v2`, y la clave TURN.
Este `worker.js` anuncia `red: 6`: no le frena el juego en red a la 0.2.0, solo le sugiere actualizar. Igual conviene pegarlo en
`trucardo-prueba` recién al terminar la prueba de la 0.2.0, para no cambiar dos cosas a la vez.

## Pruebas

Unitarias (sala, credenciales, los dos servidores en la app); punta a punta con el servidor propio, con el propio caído,
con TURN de verdad (coturn local, sin conexión directa posible) y contra las versiones 0.1.0 y 0.2.0 compiladas; modo
avión; revisión aparte con compatibilidad y eficiencia.
