# Servidor (Cloudflare Worker `truco-libre-reportes`)

Un solo Worker atiende dos cosas:

- **Reportes** ("¿Algo que debamos mejorar?"): la app manda el mensaje y el Worker lo reenvía por mail con
  [Resend](https://resend.com). El mail de destino y la clave de Resend son secretos del Worker: no están en el repo
  ni en la app.
- **Cuentas** (`/cuenta`): el jugador entra con Google (Firebase Authentication) y el Worker guarda sus monedas, lo
  comprado y el progreso en una base D1. Verifica el token de Firebase en cada pedido, recalcula las monedas con las
  mismas reglas que la app (`src/rewards.ts`), topea lo ganado en partidas a 500 por día y valida cada compra.
  No guarda nombre ni mail: solo el id de usuario de Firebase.
- **Avisos** (`/cuenta/amigos/avisos`, desde el 17/12/2026, fase A de ESCALA.md): cada jugador con la app abierta
  tiene un WebSocket con su **buzón**, un Durable Object (clase `Buzon`, `src/buzon.ts`). Cuando alguien lo reta o le
  pide amistad, el Worker le avisa al buzón y el buzón a la app, al instante. Sin el buzón todo anda igual: la app
  pregunta cada pocos segundos.

## Archivos

- `src/`: el código (TypeScript; usa `src/rewards.ts` y `src/shop.ts` de la app). `index.ts` reparte los pedidos,
  `reportes.js` los reportes, `cuentas.ts` las cuentas y `token.ts` verifica los tokens de Google.
- `worker.js`: **generado** con `npm run build:server` (un archivo sin dependencias). Es lo que se pega en el panel.
  Después de tocar `src/` o las reglas de monedas, volver a generarlo y subirlo junto con el cambio.
- Pruebas: `src/*.test.*` (corren con `npm test`; la base D1 se imita con SQLite de Node).
- `deploy.sh`: publica con la API de Cloudflare (`CLOUDFLARE_API_TOKEN=... ./deploy.sh`).

## Puesta en marcha

1. Cuenta gratis en Cloudflare y en Resend (en Resend, con el mail que tiene que recibir los reportes).
2. En Resend: API Keys → Create API Key (permiso "Sending access").
3. Publicar el Worker y anotar la dirección `https://truco-libre-reportes.<subdominio>.workers.dev/`.
4. En Cloudflare: Workers & Pages → truco-libre-reportes → Settings → Variables and Secrets → agregar como
   **Secret**: `RESEND_API_KEY` (la clave de Resend) y `REPORT_TO` (el mail que recibe).
5. Base de las cuentas: Storage & Databases → D1 → Create database → nombre `truco-libre`. Después, en el Worker:
   Settings → Bindings → Add → D1 database → nombre de variable `DB` y la base `truco-libre`. La tabla se crea sola
   con el primer pedido.
6. En GitHub: Settings → Secrets and variables → Actions → secret `FEEDBACK_URL` con la dirección del Worker. Los
   workflows la pasan al compilar (`VITE_FEEDBACK_URL`); recién ahí aparecen el botón de reportes y las cuentas.
7. Entrar desde el ícono del iPhone: en Google Cloud (proyecto truco-libre) → APIs y servicios → Credenciales →
   el cliente OAuth "Web client (auto created by Google Service)" → **URIs de redireccionamiento autorizados** →
   agregar `https://chitta456.github.io/truco-libre/` (con la barra final) → Guardar. Con dominio propio, agregar
   también la dirección nueva.
8. Regalo de la beta (mazo **Fundador**): el servidor se lo da a todo el que entra con Google. Para cortarlo (el día
   del lanzamiento): Settings → Variables and Secrets → agregar como **Text** `REGALO_FUNDADOR` = `no` → Deploy.
   Sin esa variable (o con cualquier otro valor) sigue regalándolo. Los que ya lo tienen no lo pierden.

## Servidor de prueba (desde el 15/12/2026)

Adriano eligió un servidor aparte para probar: el de siempre (`api.trucardo.com.ar`, el que usan la 50 y
trucardo.com.ar) no se toca hasta el día del lanzamiento. La web de prueba (github.io) y el APK de prueba usan
`https://api-prueba.trucardo.com.ar` para cuentas, amigos y el aviso de versión; los reportes siguen yendo al de
siempre. Tiene su propia base: las cuentas de prueba arrancan de cero y no se mezclan con las de verdad.

Armarlo (una sola vez, en el panel de Cloudflare; NO tocar `truco-libre`, `truco-libre-reportes` ni nada de tera):

1. Storage & Databases → D1 → Create database → nombre `trucardo-prueba`.
2. Workers & Pages → Create → Worker → nombre `trucardo-prueba` → Deploy (con el "Hello world" que trae).
3. En ese Worker: Edit code → borrar todo → pegar el `worker.js` de la rama dev
   (https://raw.githubusercontent.com/chitta456/truco-libre/dev/server/worker.js: Ctrl+A, Ctrl+C) → Deploy.
4. Settings → Bindings → Add → D1 database → nombre de variable `DB` → base `trucardo-prueba` → guardar.
5. Settings → Domains & Routes → Add → Route → `api-prueba.trucardo.com.ar/*`, zona `trucardo.com.ar` → guardar.
6. Dominio trucardo.com.ar → DNS → Records → Add record: tipo `AAAA`, nombre `api-prueba`, contenido `100::`,
   proxy prendido (nube naranja) → Save.
7. Probar: abrir https://api-prueba.trucardo.com.ar/version → tiene que mostrar algo como
   `{"ultima":"0.1.0","red":6,"api":1}`.

Mantenerlo: cada vez que cambia `server/worker.js` en dev, pegarlo en `trucardo-prueba` (paso 3). El de siempre
recibe el `worker.js` recién el día del lanzamiento (LANZAMIENTO.md).

Cada temporada nueva del pase (ver PASES.md) cambia `worker.js`: hay que volver a pegarlo **antes** de que empiece,
si no el servidor no paga sus niveles.

Sin token también se puede: en el panel, Create application → Start with Hello World! → nombre
`truco-libre-reportes` → Deploy → Edit code → pegar `worker.js` → Deploy (así se publicó la primera vez). Para
actualizarlo: Edit code → borrar todo → pegar el `worker.js` nuevo → Deploy.

## Avisos: el Durable Object `Buzon`

Se suma al Worker (el mismo `worker.js`, que exporta la clase `Buzon`). Configuración exacta:

- Binding: tipo **Durable Object namespace**, nombre de variable `BUZON`, clase `Buzon` (del mismo Worker).
- Migración (una sola vez, la primera subida con el buzón): `{"new_tag": "v1", "new_sqlite_classes": ["Buzon"]}`.
  Con SQLite, para que ande en el plan gratis. En `wrangler`:
  ```toml
  [[durable_objects.bindings]]
  name = "BUZON"
  class_name = "Buzon"

  [[migrations]]
  tag = "v1"
  new_sqlite_classes = ["Buzon"]
  ```
  Por la API (PUT `/accounts/{id}/workers/scripts/{nombre}`, multipart): en la metadata, `main_module: "worker.js"`,
  los bindings de siempre (`DB`…) más `{"type": "durable_object_namespace", "name": "BUZON", "class_name": "Buzon"}` y
  `"migrations": {"new_tag": "v1", "new_sqlite_classes": ["Buzon"]}`. Las subidas siguientes, sin migración.
- `compatibility_date`: el código no depende de ninguna fecha nueva; sirve la que ya tiene el Worker (si hay que
  poner una, `2026-12-01`).
- No guarda nada propio: lo que escribe es `perfiles.ws` (conectado) en la base D1 del Worker.
- Probar: con la web de prueba abierta y sesión iniciada, en las herramientas del navegador → Red → WS tiene que
  aparecer `avisos` conectado (101), y un reto de otro celular tiene que llegar al instante.

## Límites (plan gratis)

- Resend: 3000 mails por mes, 100 por día. Sin dominio propio manda desde `onboarding@resend.dev` y solo al mail de
  la cuenta (alcanza: los reportes son para nosotros).
- Workers: 100 000 pedidos por día.
- Durable Objects (solo con SQLite): 100 000 pedidos por día y 13 000 GB-s por día. Dormido (hibernación) no cuenta
  tiempo; los "ping" de la app los contesta Cloudflare solo.
- D1: 5 GB, 5 millones de filas leídas y 100 000 escritas por día.
- Con dominio propio: verificarlo en Resend y poner `REPORT_FROM` (`Trucardo <reportes@dominio>`).
