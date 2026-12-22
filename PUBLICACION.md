# Plan de publicación (dic 2026)

Objetivo: Trucardo como app en Android, iOS y PC. Orden: **Android primero** (USD 25 una sola vez), iOS cuando
haya jugadores (USD 99 por año), PC/Steam al final. Arranca **100% gratis, sin pagos ni publicidad**; la
monetización viene después y nunca toca la jugabilidad (ver "Ideas de monetización" en docs/HISTORIA.md; las reglas vigentes, en CLAUDE.md).

Requisitos verificados en dic 2026 (pueden cambiar: revisarlos de nuevo antes de cada paso).

## Etapa 0. Antes de las tiendas (el juego)

- [x] Tutorial "Aprendé a jugar al truco": 5 lecciones + Consejos (dic 2026). Falta probarlo con gente que no sabe jugar.
- [ ] Pruebas en celulares de verdad (Android gama baja y media, iPhone si hay a mano).
- [x] Nombre definitivo: **Trucardo** (11/12/2026; antes "Truco Libre"). No aparecieron apps con ese nombre.
      INPI 11/12/2026: sin registros con el nombre idéntico. Falta: búsqueda fonética (paga) y registrar la marca
      (clases 9 y 41) antes de lanzar o de invertir en publicidad.
- [ ] **Juego en red confiable.** Hoy usa el servidor gratis de PeerJS (0.peerjs.com): es comunitario y sin
      garantías, y solo sirve para conectar. Con datos móviles muchas conexiones directas fallan y hace falta un
      servidor TURN que pase los datos. Antes de lanzar:
  - [ ] Servidor de encuentro propio: hecho en la rama de la 0.3.0 (Durable Object del Worker), falta activarlo y probarlo.
  - [ ] TURN de Cloudflare (1.000 GB/mes gratis): ídem; falta crear la clave (server/README.md "Sala y TURN").
  - [x] Aviso claro si no conecta (dic 2026): sin servidor, "Fijate tu internet"; si la conexión directa no se abre
        en 12 s, "si alguno usa datos móviles, prueben los dos con wifi" (el TURN propio lo resolvería de verdad).
- [x] Política de privacidad (la piden las tiendas aunque no se junten datos). Casi todo queda en el celular; en
      red, el servidor de conexión ve las IP. Publicarla como página en el sitio. Ojo: los reportes de "¿Algo que
      debamos mejorar?" SÍ juntan datos (mensaje, contacto opcional, modelo/navegador, pantalla, idioma, últimas
      jugadas, país por IP) y pasan por Cloudflare y Resend: declararlo en la política y en "Seguridad de los datos"
      de Play (envío opcional, iniciado por el usuario, para soporte/diagnóstico).
- [x] Dominio propio: **trucardo.com.ar** (nic.ar, 11/12/2026, $8.500 por año), delegado a Cloudflare.
  - [x] Servidor (reportes y cuentas) en https://api.trucardo.com.ar (12/12/2026).
  - [ ] Web en trucardo.com.ar.
  - [ ] Correo contacto@trucardo.com.ar (Email Routing → trucardo.app@gmail.com).
      Sirve para la política de
      privacidad, para que los links de invitación abran la app (Android App Links necesita un archivo en
      la raíz del dominio, cosa que con chitta456.github.io/truco-libre no se puede) y para el TURN.

## Etapa 1. Empaquetar para Android (Capacitor)

Capacitor mete el build web (React + Vite) en una app nativa; sirve igual para iOS. El build ya usa rutas
relativas (`base: './'`), así que anda tal cual.

- [x] Agregar Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) y `npx cap add android` (Capacitor 9,
      dic 2026). **appId `com.trucardo.app` (11/12/2026; antes `com.trucolibre.app`): no se puede cambiar después de subirla a Play.**
- [x] Botón "atrás" de Android: cerrar hojas/modales, salir de la partida con confirmación, no cerrar la app de golpe.
- [x] Ícono adaptativo, pantalla de carga (splash), barra de estado y bordes seguros (notch). Falta verlo en un celular.
- [x] Que funcione sin internet contra la compu (con Capacitor los archivos van adentro de la app; no carga nada de afuera).
- [x] Guardado en Preferences (el sistema puede borrar el localStorage de la WebView).
- [ ] Links de invitación que abran la app (App Links, necesita el dominio) o, mientras tanto, compartir el código.
- [ ] Compilar en GitHub Actions (.github/workflows/android.yml): el APK de prueba ya sale en cada push; el AAB firmado
      sale cuando estén los secrets ANDROID_KEYSTORE_BASE64 y ANDROID_KEYSTORE_PASSWORD (clave de subida creada el
      14/12/2026; la guarda el usuario, nunca en el repo). Se baja de Actions > "App de Android" > Artifacts >
      trucardo-aab-play.
  - [ ] El usuario: guardar la clave de subida en dos lugares y cargar los 2 secrets en GitHub.
  - [ ] Después de subir el primer AAB: copiar el SHA-1 de "Certificado de la clave de firma de apps" (Play Console >
        Integridad de la app) a Firebase (app Android com.trucardo.app), si no el login con Google falla en la app de Play. AAB firmado, apuntando a **Android 16 (API 36)**, que es lo que pide Google Play
      desde el 31/08/2026 para apps nuevas. La clave de firma (upload key) va en los secrets de GitHub y con una
      copia guardada aparte: si se pierde, hay que pedirle a Google que la cambie.

## Etapa 2. Cuenta de Google Play y prueba cerrada

- [ ] Crear la cuenta de desarrollador: **USD 25 una vez**, con DNI/pasaporte y tarjeta a tu nombre, y verificar
      un celular Android con la app Play Console.
      Decidido (11/12/2026): cuenta PERSONAL con trucardo.app@gmail.com, nombre de desarrollador "Trucardo". El
      usuario llegó hasta "Qué necesitas…" y paga al día siguiente (cierre de la tarjeta).
  - Cuenta **personal** (lo simple) o de **organización** (pide una empresa con número D-U-N-S). Ver "Decisiones".
- [ ] **Prueba cerrada obligatoria** (cuentas personales creadas después de nov 2023): **al menos 12 personas
      anotadas durante 14 días seguidos** antes de poder pedir producción. Conviene juntar 15–20 (si alguien se
      baja, según algunas guías se reinician los 14 días) y que la usen de verdad: hay reportes de rechazos por poco uso.
      Necesitan una cuenta de Google y un Android.
- [ ] Ficha de la tienda: nombre (30 caracteres), descripción corta (80) y larga (4000), ícono 512×512, gráfico
      destacado 1024×500, de 2 a 8 capturas de celular (y de tablet si se ofrece). Categoría: Juegos > Cartas.
      Textos: ver "Ficha de la tienda (borrador)" más abajo. Imágenes HECHAS (11/12/2026) en tienda/ (ícono, gráfico
      destacado y 7 capturas con título; cómo rehacerlas en tienda/README.md).
- [ ] Clasificación de contenido (cuestionario IARC): sin apuestas ni plata en juego, debería quedar apta para todo
      público. Público objetivo: 13+ (si incluye menores de 13 entran las reglas de Familias, más exigentes).
- [ ] Sección de seguridad de datos: ya NO es "no se recopilan datos" (están los reportes). Borrador de respuestas
      en "Seguridad de los datos (borrador)" más abajo. Política de privacidad: public/privacidad.html (se publica en
      <web>/privacidad.html y hay link en Personalizar); responsable y correo completos (11/12/2026).
- [ ] Declaración de "comerciante" (trader): según noticias de nov 2026 hay tiempo hasta el 01/02/2027 para
      responder. Sin cobrar nada, "no comerciante". Verificar en Play Console.

### Ficha de la tienda (borrador)

- Nombre (≤30): "Trucardo · Truco argentino" (25).
- Descripción corta (78/80): Truco argentino contra la compu, con amigos en red, en equipos y con anotador.
- Descripción larga (~1300/4000):

> Jugá al truco argentino como en la mesa de siempre: contra la computadora, con amigos o en equipos.
>
> • Contra la compu: una rival que piensa sus jugadas, canta y hasta miente. Dos estilos: Calculadora y Pícara.
> • Con amigos: creá una sala, pasá el código o el link y jueguen cada uno desde su celular, en la misma casa o a
> distancia.
> • En equipos: 2 contra 2 y 3 contra 3, con pica-pica, señas a tu compañero y la pregunta de "¿tenés tantos?". Si
> faltan jugadores, la compu completa la mesa.
> • Truco completo: envido, real envido, falta envido, truco, retruco, vale cuatro y flor (opcional). A 15 o a 30.
> • Mazo que se gasta: las cartas que salen no vuelven hasta rearmar el mazo. Una vuelta de tuerca para los que
> cuentan cartas.
> • Elección libre: un modo distinto, con las 40 cartas a la vista, para jugar de a dos en el mismo celular.
> • Anotador: si jugás con cartas de verdad, anotá los puntos con fósforos grandes y la pantalla siempre prendida.
> • Aprendé a jugar: lecciones cortas y consejos en tu turno que te explican qué conviene y por qué.
> • Desafíos diarios, logros y pase de temporada: ganá mazos, dorsos y manteles jugando.
> • Cartas españolas dibujadas, música de milonga y sonidos de la mesa.
>
> Sin publicidad. La cuenta de Google es opcional (para no perder tus monedas y compras al cambiar de celular).
> Funciona sin internet contra la compu.
>
> ¿Algo que debamos mejorar? Escribinos desde el menú de la partida: leemos todo.

- Categoría: Juegos > Cartas. Etiquetas: truco, cartas, naipes españoles.
- Imágenes: tienda/ (icono-512.png, grafico-destacado.jpg, captura-1…7.jpg en ese orden).

### Seguridad de los datos (borrador; confirmar en Play Console al llenarlo)

- ¿Recopila o comparte datos? Sí (los reportes que manda el usuario y, si entra con Google, su cuenta).
- Cuenta (opcional): Información personal > ID de usuario (el uid de Firebase; nombre y mail los ve la app pero
  no se guardan en el servidor) y Actividad en la app > Otras acciones (monedas, compras de la tienda, desafíos).
  Para "Funcionalidad de la app" y "Administración de la cuenta". Firebase (Google) y Cloudflare procesan en
  nombre del desarrollador. Se puede borrar desde la app (Personalizar → Borrar mi cuenta) o en la web:
  **URL para borrar la cuenta (la pide Play): https://trucardo.com.ar/borrar-cuenta** (y en
  https://trucardo.com.ar/privacidad.html#borrar-cuenta; si no puede entrar con Google, por mail, en 7 días).
- Tipos, todos "recopilados", opcionales, para "Asistencia de la app"/"Estadísticas y diagnóstico", no compartidos
  con terceros (Cloudflare y Resend son proveedores que procesan en nombre del desarrollador):
  - Mensajes en la app / otro contenido generado por el usuario: el texto del reporte.
  - Información personal > Nombre / Dirección de correo: el contacto, si lo deja.
  - Información y rendimiento de la app > Diagnóstico / Otros datos de rendimiento: versión, modelo, pantalla,
    últimas jugadas.
  - Ubicación aproximada: el país por IP que agrega el servidor. Para no declararlo, sacar el país de
    server/src/reportes.js (formatEmail), `npm run build:server` y volver a pegar server/worker.js en Cloudflare.
- ¿Cifrados en tránsito? Sí (HTTPS). ¿Se pueden borrar a pedido? Sí (por "¿Algo que debamos mejorar?" o el correo).
- Juego en red: la IP que ven el servidor de conexión y STUN/TURN es para conectar y no se guarda (procesamiento
  efímero); según la guía de Google eso no se declara, pero confirmarlo. Desde la 0.3.0 esos servidores son nuestros
  (Cloudflare, en nombre del desarrollador), con los públicos de respaldo; el reporte suma cómo conectó la última partida en
  red (servidor propio o de respaldo; directa o TURN), dentro de Diagnóstico, sin IP.
- AMIGOS (desde la versión que siga a la 50; actualizar el formulario el día que se mande esa versión a revisión):
  con cuenta, el servidor guarda el NOMBRE que el jugador elige en Personalizar (lo ven sus amigos y quien lo busque
  por nombre), su lista de amigos, pedidos, bloqueos, retos, quién ganó cada partida de un reto y la última vez que
  estuvo conectado. Agregar: Información personal > Nombre ("Funcionalidad de la app"; opcional; se puede borrar con
  la cuenta) y sumar a Actividad en la app > Otras acciones lo de amigos y retos. Que lo vean otros jugadores dentro
  del juego, según la guía de Google, no cuenta como "compartir con terceros", pero confirmarlo al llenarlo. Sin chat
  (si algún día hay chat: Mensajes en la app).

## Etapa 3. Lanzamiento en Android

REGLA (14/12/2026): web y app del mismo código, la app aprobada en Play antes, y las dos salen el mismo día, después
de la lista de pruebas de LANZAMIENTO.md. Vale para este lanzamiento y para cada versión siguiente.

- [ ] Prender "Publicación administrada" en Play Console (lo aprobado queda esperando hasta tocar Publicar).
- [ ] Pedir acceso a producción (después de los 14 días), revisión de Google (días).
- [ ] Países: Argentina, Uruguay y Paraguay seguro; el resto se puede abrir igual (está en español).
- [ ] Lanzamiento escalonado (porcentaje de usuarios) para cortar si aparece un error grave.
- [ ] Cortar el regalo de la beta: en el Worker, variable `REGALO_FUNDADOR` = `no` (server/README.md, paso 8).
- [ ] Tener varias temporadas del pase ya cargadas (PASES.md) y el `worker.js` publicado con todas.
- [ ] Medir con lo que trae Play Console (instalaciones, retención, cierres inesperados) sin agregar SDKs.

## Etapa 4. Juntar jugadores (gratis)

- [ ] Compartir partida/invitación por WhatsApp (el link de sala ya existe).
- [ ] Pedir reseña dentro de la app (API oficial de reseñas) después de unas partidas ganadas, nunca a la fuerza.
- [ ] Difusión: grupos y comunidades de truco, videos cortos de jugadas (TikTok/Reels/Shorts), boca a boca.
- [x] Anotador de truco dentro de la app (idea del usuario, hecho dic 2026): para cuando se juega con cartas de verdad.
  Suma búsquedas en la tienda ("anotador de truco" tiene varias apps chicas, de unas 3000 instalaciones) y es una
  razón para abrir la app en cada juntada. Barato de hacer.
- [ ] Escuchar las reseñas y sacar actualizaciones seguido.

## Etapa 5. iOS

Cuando Android muestre que hay gente que vuelve a jugar.

- [ ] Apple Developer Program: **USD 99 por año** (las exenciones no son para personas).
- [ ] Hace falta compilar en macOS: una Mac o GitHub Actions con macOS (con el repo público los minutos son gratis;
      privado, 2000 min/mes y los de macOS cuentan ×10: unos 10–20 builds por mes). Probar con TestFlight.
- [ ] Revisión de Apple: la regla 4.2 (funcionalidad mínima) rechaza apps que son "una página web metida en una
      app". Un juego completo, que anda sin internet y sin nada de navegador a la vista, no debería tener problema.

## Etapa 6. PC

- [ ] Ya existe: la versión web (se puede instalar como app desde el navegador).
- [ ] itch.io: gratis, sirve para probar el interés en PC.
- [ ] Steam: **USD 100 por juego** (Steam Direct). Según guías no oficiales, se devuelve recién al llegar a
      USD 1000 de ventas, así que con un juego gratis no se recupera. Conviene cuando haya partidas online con
      cuentas/emparejamiento y algo para vender. Empaquetar con Electron o Tauri.

## Etapa 7. Monetización (más adelante)

Regla: la jugabilidad queda gratis y limpia. Nada de vidas, nada de publicidad forzada, nada que dé ventaja.

**Regla (13/12/2026): nada pago en Play hasta cambiar el domicilio.** Antes de poner cualquier cosa paga en la
versión de Google Play (publicidad, compra de monedas, camino premium del pase), el usuario tiene que cambiar el
domicilio de su cuenta de desarrollador: al cobrar, Google lo muestra en público y el que está cargado hoy no tiene
que quedar a la vista. Hasta que el usuario diga que lo cambió, no se agregan anuncios ni compras con dinero real a
la versión de Play sin avisarle primero.
- [ ] El usuario: cambiar el domicilio de la cuenta de desarrollador de Play (avisar cuando esté).

- Candidatas (ya anotadas): cosméticos (mazos, mesas, voces), modo historia, premium con estadísticas/ligas,
  pase de temporada solo cosmético.
- [x] Tienda e inventario dentro de Personalizar (dic 2026): 6 mazos, 6 dorsos, 6 manteles.
- [x] Cómo se ganan monedas (decidido dic 2026): ganando partidas, desafíos (3 del día: fácil, medio y difícil; y
      logros de una sola vez), mirando un video de publicidad **solo si el jugador quiere**, o comprándolas con
      plata. Idea del usuario: que jugar siempre alcance para ir comprando, pero que no sea muy fácil tenerlo todo
      (si no, nadie pagaría). Hecho lo de jugar (src/rewards.ts, todo local): se arranca con 🪙 300 (lo más barato);
      ganar a 15 = 20, a 30 = 35, a 6 = 10, terminar una perdida = 5; desafíos 40/70/100; logros 50–1000 (~3100 en
      total). Catálogo: ~13 400 en total. Jugando ~30 min por día se junta todo en unos 2 meses. Números para ajustar.
- [x] **Cuentas con Google** (pedido: "sería lo más cómodo"). Hecho (dic 2026): Firebase Authentication (Google)
      + el Worker de Cloudflare con D1 guardando monedas, inventario y progreso (el servidor valida). En la app, plugin
      nativo @capgo/capacitor-social-login (Google no deja iniciar sesión dentro de una WebView). Borrar la cuenta:
      Personalizar → Borrar mi cuenta. Ver server/README.md.
  - [x] El usuario: crear la base D1, conectarla al Worker como `DB` y pegar server/worker.js (hecho 11/12/2026).
        Login probado en la web, en el APK (Samsung) y desde el ícono del iPhone.
- [x] **Pase de temporada, camino gratis** (dic 2026): temporadas de 2 meses, 30 niveles, XP por jugar y por los
      desafíos, premios que llegan solos (monedas, un dorso en el 15 y un mantel en el 30). Temporada 0 "la beta"
      (dic 2026–ene 2027) con el mazo **Fundador** de regalo para los que entran con Google. Cómo se arma una
      temporada: PASES.md.
  - [ ] Camino premium (mazo estrella de la temporada + más premios + comprar niveles): necesita Google Play
        Billing y validar la compra en el servidor.
  - [ ] Antes de Play: agregar en Firebase la huella SHA-1 de la firma de Play (Play Console → Integridad de la
        app).
  - [x] Link web para borrar la cuenta (13/12/2026): https://trucardo.com.ar/borrar-cuenta (entrar con Google +
        "Borrar mi cuenta"; si no puede entrar, mail a trucardo.app@gmail.com con el asunto "Borrar mi cuenta de
        Trucardo", se borra en 7 días) + sección #borrar-cuenta en privacidad.html. Cargar esa URL en Play Console
        (Seguridad de los datos → Borrado de cuentas).
- [ ] Video con premio (AdMob, solo en la app, nunca obligatorio). Después de las cuentas.
- [ ] Comprar monedas (Google Play Billing, validando la compra en el servidor). Después de las cuentas.
- [x] Cuentas: ficha, política de privacidad y Seguridad de los datos actualizadas (dic 2026).
- [ ] Al agregar publicidad: cambiar la ficha ("sin publicidad"), la política de privacidad y Seguridad de los
      datos.
- [ ] Antes de cobrar: que lo comprado no se pierda al cambiar de celular (con las cuentas).
- Los cosméticos se pueden vender como compras únicas con Google Play Billing / compras de Apple, que se
  recuperan solas con la cuenta de la tienda: no hace falta tener cuentas propias para arrancar (sí para tenerlas
  en Android y iPhone a la vez).
- Comisiones: Google cobra 15% sobre el primer millón de dólares por año; Apple, 15% con su programa para
  pequeños desarrolladores (verificar al momento).
- Argentina figura como país donde se puede cobrar en Google Play (en USD, por transferencia al banco).
- Al cobrar con cuenta personal, **Google muestra tu dirección completa** en la ficha de la tienda.
  Alternativa: cuenta de organización.
- Impuestos en Argentina (ARCA, ex AFIP): consultar con un contador antes de cobrar el primer dólar.
- Ojo: torneos con inscripción y premios en plata pueden entrar en la regulación de juegos de azar.

## Modo competitivo (idea dic 2026, sin decidir)

Pedido: ranked con arenas por copas (estilo Clash Royale), cosméticos que se desbloquean al subir, medallas para el
top. Encaja con la regla de monetización: lo que se gana o se compra es cosmético, nunca ventaja.

**Qué hace falta** (es la pieza más grande del proyecto, más que todo lo de tiendas):
- **Servidor que mande en la partida.** Hoy, en red, el anfitrión tiene todas las cartas en su celular: en ranked
  hacer trampa sería trivial. El servidor reparte, guarda las cartas ocultas, valida cada jugada y le manda a cada
  uno solo lo que puede ver. El motor ya es TypeScript puro y existe redactTeam, así que corre casi tal cual.
- Cuentas: con Google/Apple, o anónima por dispositivo con opción de vincular. Play exige poder **borrar la cuenta
  desde la app y desde una página web**, y cambia la sección de seguridad de datos y la política de privacidad.
- Emparejamiento por copas, reloj por turno, reconexión, abandonar = perder.
- Copas, arenas, temporadas, ranking (global y por país), medallas al cierre de temporada, cosméticos guardados en
  la cuenta, nombres moderados.

**El problema principal no es la plata, son los jugadores.** El ranked necesita gente conectada a la misma hora; con
pocos jugadores las colas quedan vacías y la gente se va. Lanzarlo cuando haya del orden de 50–100 personas
conectadas en el horario pico; mientras, rangos de copas amplios y mostrar cuántos están jugando.

**Atajo:** el mismo servidor (Cloudflare Workers + Durable Objects, una sala por partida, D1 para cuentas y
copas) puede reemplazar a PeerJS + TURN para el juego en red común. Conviene evaluarlo en la etapa 0 en lugar de
montar PeerServer + TURN, y queda como base del ranked.

**Costo del servidor** (estimación gruesa; verificar con una prueba de carga). El truco manda pocos mensajes:
una partida son unos cientos de mensajes chicos.

| Escala | Costo por mes |
|---|---|
| Arranque (hasta ~5000 jugadores por día) | USD 0–5 (plan gratis o plan pago de Workers de USD 5) |
| Mediana (~5000–50 000 por día) | USD 5–30 |
| Grande (50 000+ por día) | USD 30–150 (a esa escala ya debería entrar plata) |

Alternativa: un VPS propio (Hetzner CX23, ~EUR 5,49 por mes desde jun 2026) con Node + base de datos; más barato a
gran escala, pero hay que mantenerlo (actualizaciones, copias de seguridad, que no se caiga). Google Play Games
y Game Center dan rankings y logros gratis, pero cada uno en su plataforma.

Orden propuesto: 1) lanzar gratis como está; 2) servidor propio para el juego en red (reemplaza PeerJS) + cuentas;
3) ranked con arenas cuando haya gente suficiente; 4) pase de temporada cosmético para monetizar.

## Decisiones pendientes del usuario

1. Nombre definitivo.
2. Cuenta personal (más simple; exige la prueba de 12 personas y, al cobrar, la dirección queda pública) u
   organización (sin esa prueba; pide empresa con D-U-N-S).
3. ¿Hay 15–20 personas con Android dispuestas a probar 14 días?
4. Dominio propio: trucardo.com.ar (registrado 11/12/2026).
5. ¿Hay Mac? (solo para iOS; si no, se compila en GitHub Actions)
6. Clave de firma de Android (upload key), para después: la crea Claude y se la pasa al usuario para guardarla, o la
   crea el usuario con instrucciones. Recién hace falta para subir a Play (con la cuenta creada); el APK de prueba sale igual.
7. appId: `com.trucardo.app` (decidido 11/12/2026). Correo de contacto: trucardo.app@gmail.com.
8. Servidor de reportes y cuentas: desde el 12/12/2026 en https://api.trucardo.com.ar (mismo Worker). El workers.dev
   de la cuenta personal (lleva el nombre del usuario) sigue prendido para los APK viejos; apagarlo antes de lanzar.

## Repo público o privado (decidido dic 2026)

Sigue público por ahora. Antes de la prueba cerrada: pasar la web a Cloudflare Pages (gratis con repo privado;
GitHub Pages gratis solo anda con repos públicos), idealmente junto con el dominio propio para cambiar el link una
sola vez, y después hacer el repo privado. Riesgos de dejarlo público: clones en Play Store (sin licencia = todos
los derechos reservados, pero las denuncias las hace uno), trampas más fáciles en red, plan a la vista. Los commits
no muestran datos personales y no hay claves subidas.

## Costos y rentabilidad (estimación dic 2026)

**Lanzamiento en Android (una vez): ~USD 35–40.** Google Play USD 25 + dominio ~USD 10–15 (opcional).

**Mantenimiento por año, gratis y solo Android: ~USD 10–85.**

| Qué | Por año |
|---|---|
| Dominio (renovación) | ~USD 10–15 |
| Web en Cloudflare Pages | USD 0 |
| TURN de Cloudflare (1000 GB/mes gratis, después USD 0,05/GB) | USD 0 a nuestra escala |
| Servidor de conexión (PeerServer) | USD 0 (plan gratis) a ~USD 70 (VPS chico) |

El truco manda muy pocos datos (estimado: menos de 1 MB por partida, y solo una parte pasa por TURN): aun con
decenas de miles de partidas por mes no se sale del plan gratis.

**Más adelante:**

| Qué | Cuánto |
|---|---|
| Apple | USD 99 por año |
| Steam | USD 100 por juego, una vez |
| Monotributo, recién al cobrar (cat. A desde ago 2026: ARS 49.527/mes) | ~USD 400 por año si no estás inscripto; ~0 extra si ya lo estás |
| Contador, comisiones del banco por transferencias del exterior | a consultar |

Mientras sea gratis no hay ingresos, así que no hace falta inscribirse en nada.

**Para recuperar** (modelo: entre el 1% y el 3% de los jugadores activos compra un cosmético de ~USD 2–3 por año;
Google se queda con el 15%; cada 1000 jugadores activos dejan ~USD 20–60 por año). Son números muy gruesos:
no encontré datos de juegos de cartas en Latinoamérica, y hay referencias generales que dicen que en LATAM se
compra bastante menos que en EE. UU.

| Escenario | Costo por año | Ventas de USD 2 | Jugadores activos |
|---|---|---|---|
| Solo Android, ya monotributista | ~USD 100 | ~60 | ~2000–5000 |
| Android + iOS + monotributo nuevo | ~USD 600 | ~350 | ~10 000–30 000 |
| Que deje USD 500 por mes | USD 6000 + costos | ~3600 | ~100 000+ |

Referencias de mercado: Truco Blyts tiene ~25 millones de descargas en Play (según un rastreador externo), así que
hay demanda, pero también un competidor enorme. De 190 000 juegos móviles lanzados en 2025, solo 2500 pasaron el
medio millón de descargas.

Conclusión: arriesgar es barato (lo peor, ~USD 100 el primer año en Android) y cubrir los costos es alcanzable con
unos miles de jugadores. Vivir de esto necesita un éxito grande. El costo real es el tiempo.

### Con 10 000 jugadores activos por mes (meta del usuario, dic 2026)

Referencia real más cercana: Truco Blyts en Android, ~202 000 activos por mes y "más de USD 10 000 por mes"
(estimación de AppGoblin, mitad compras y mitad publicidad; su compra es "Truco Full" a USD 6,99). Eso da unos
USD 0,30 por jugador activo por año solo en compras.

| Supuesto | Por año, antes del 15% de Google | Por mes |
|---|---|---|
| Bajo: 1–3% compra un cosmético de USD 2–3 | ~USD 200–900 | ~USD 15–75 |
| Como Truco Blyts, sin publicidad (USD 0,30 por activo) | ~USD 3000 | ~USD 250 |

Cubre los costos con margen, pero no es un sueldo: para ~USD 1000 por mes harían falta entre 50 000 y 250 000
activos. Otros datos: el mercado de juegos móviles de Argentina factura unos USD 280–300 millones por año (unos
USD 13–23 por jugador, pero ese promedio lo inflan los juegos grandes y los que gastan mucho). En Argentina los
precios de Google Play ahora se muestran en pesos y se les suman IVA 21% e Ingresos Brutos (si además se cobra la
percepción del 30% de Ganancias, las fuentes no se ponen de acuerdo): conviene usar precios por país y bajos.
Un pase de temporada obliga a sacar contenido nuevo todos los meses, y eso es tiempo; arrancar con cosméticos
sueltos y un "apoyá el juego" de pago único.

## Fuentes (dic 2026)

- Prueba cerrada de 12 personas por 14 días: https://support.google.com/googleplay/android-developer/answer/14151465
- API 36 desde el 31/08/2026: https://support.google.com/googleplay/android-developer/answer/11926878
- Cuenta personal, USD 25 y verificación: https://support.google.com/googleplay/android-developer/answer/6112435
  y https://support.google.com/googleplay/android-developer/answer/13628312
- Dirección pública al monetizar / comerciante: https://androidauthority.com/google-forcing-developers-publish-addresses-online-3739622
- Países para vender (Argentina): https://support.google.com/googleplay/android-developer/answer/9306917
- Apple, cuota y exenciones: https://developer.apple.com/support/fee-waiver
- Steam Direct: https://partner.steamgames.com/doc/gettingstarted/appfee
- PeerJS y TURN: https://peerjs.com/peerserver.html y https://peerjs.com/client/faq
- TURN de Cloudflare: https://developers.cloudflare.com/realtime/turn/
- Monotributo desde ago 2026: https://www.cotizacion-dolar.com.ar/economia/categorias-monotributo-agosto-2026.html
- Compras en LATAM vs EE. UU.: https://gamedevreports.substack.com/p/appsflyer-app-monetization-in-2026
- Descargas, activos e ingresos estimados de Truco Blyts: https://appgoblin.info/apps/com.blyts.trucolite.activities
- Compra "Truco Full" de Truco Blyts: https://apps.apple.com/uy/app/truco-blyts/id732850167?l=es-MX
- Mercado de juegos móviles en Argentina: https://allcorrectgames.com/insights/mobile-game-market-index-2025-top-30-markets-growth-trends-opportunities/
  y https://gamegrowthadvisor.com/blog/2026-05-26-latam-mobile-game-market-entry-guide-2026/
- Google Play en pesos e impuestos: https://vidas-infinitas.com/2026/09/30/google-play-la-tienda-ahora-muestra-sus-precios-en-pesos-argentinos/
  y https://impuestito.org/blog/impuestos-2026-en-steam-playstation-xbox-y-nintendo-argentina
- Apps de anotador de truco: https://appgoblin.info/apps/sincovich.maximiliano.contadoramoled
  y https://appgoblin.info/apps/com.MgD3s.AnotadorDeTrucoArgentino
- Precios de Cloudflare Workers / Durable Objects / D1: https://developers.cloudflare.com/workers/platform/pricing/
  y https://developers.cloudflare.com/d1/platform/pricing/
- Aumento de Hetzner (jun 2026): https://northflank.com/blog/hetzner-cloud-server-price-increases
- Borrado de cuentas en Play: https://support.google.com/googleplay/android-developer/answer/13327111
- Juegos de 2025 con más de 500 000 descargas: https://www.pocketgamer.biz/report-only-2500-of-190000-mobile-games-released-in-2025-surpassed-500000-downloads/
