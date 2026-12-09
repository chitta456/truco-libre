# Plan de publicación (dic 2026)

Objetivo: Truco Libre como app en Android, iOS y PC. Orden: **Android primero** (USD 25 una sola vez), iOS cuando
haya jugadores (USD 99 por año), PC/Steam al final. Arranca **100% gratis, sin pagos ni publicidad**; la
monetización viene después y nunca toca la jugabilidad (ver "Ideas de monetización" en CLAUDE.md).

Requisitos verificados en dic 2026 (pueden cambiar: revisarlos de nuevo antes de cada paso).

## Etapa 0. Antes de las tiendas (el juego)

- [ ] Tutorial "Aprendé a jugar al truco" (ya estaba como pendiente antes de lanzar).
- [ ] Pruebas en celulares de verdad (Android gama baja y media, iPhone si hay a mano).
- [ ] Nombre definitivo ("Truco Libre" es provisorio). Buscar en Play Store que no choque con otra app.
- [ ] **Juego en red confiable.** Hoy usa el servidor gratis de PeerJS (0.peerjs.com): es comunitario y sin
      garantías, y solo sirve para conectar. Con datos móviles muchas conexiones directas fallan y hace falta un
      servidor TURN que pase los datos. Antes de lanzar:
  - [ ] PeerServer propio (el paquete `peer`; el código ya lee VITE_PEER_HOST/PORT/SECURE).
  - [ ] TURN: coturn en un VPS chico (~USD 5/mes) o un servicio con plan gratis.
  - [ ] Aviso claro si no conecta ("no se pudo conectar con X, probá con wifi").
- [ ] Política de privacidad (la piden las tiendas aunque no se junten datos). Hoy no se junta nada: todo queda en
      el celular (localStorage); en red, el servidor de conexión ve las IP. Publicarla como página en el sitio.
- [ ] (Recomendado) Dominio propio (.com.ar o .com, pocos dólares por año). Sirve para la política de
      privacidad, para que los links de invitación abran la app (Android App Links necesita un archivo en
      la raíz del dominio, cosa que con chitta456.github.io/truco-libre no se puede) y para el TURN.

## Etapa 1. Empaquetar para Android (Capacitor)

Capacitor mete el build web (React + Vite) en una app nativa; sirve igual para iOS. El build ya usa rutas
relativas (`base: './'`), así que anda tal cual.

- [ ] Agregar Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) y `npx cap add android`.
- [ ] Botón "atrás" de Android: cerrar hojas/modales, salir de la partida con confirmación, no cerrar la app de golpe.
- [ ] Ícono adaptativo, pantalla de carga (splash), barra de estado y bordes seguros (notch).
- [ ] Que funcione sin internet contra la compu (con Capacitor los archivos van adentro de la app).
- [ ] Links de invitación que abran la app (App Links, necesita el dominio) o, mientras tanto, compartir el código.
- [ ] Compilar en GitHub Actions: AAB firmado, apuntando a **Android 16 (API 36)**, que es lo que pide Google Play
      desde el 31/08/2026 para apps nuevas. La clave de firma (upload key) va en los secrets de GitHub y con una
      copia guardada aparte: si se pierde, hay que pedirle a Google que la cambie.

## Etapa 2. Cuenta de Google Play y prueba cerrada

- [ ] Crear la cuenta de desarrollador: **USD 25 una vez**, con DNI/pasaporte y tarjeta a tu nombre, y verificar
      un celular Android con la app Play Console.
  - Cuenta **personal** (lo simple) o de **organización** (pide una empresa con número D-U-N-S). Ver "Decisiones".
- [ ] **Prueba cerrada obligatoria** (cuentas personales creadas después de nov 2023): **al menos 12 personas
      anotadas durante 14 días seguidos** antes de poder pedir producción. Conviene juntar 15–20 (si alguien se
      baja, puede que se corte la cuenta) y que la usen de verdad: hay reportes de rechazos por poco uso.
      Necesitan una cuenta de Google y un Android.
- [ ] Ficha de la tienda: nombre (30 caracteres), descripción corta (80) y larga (4000), ícono 512×512, gráfico
      destacado 1024×500, de 2 a 8 capturas de celular (y de tablet si se ofrece). Categoría: Juegos > Cartas.
- [ ] Clasificación de contenido (cuestionario IARC): sin apuestas ni plata en juego, debería quedar apta para todo
      público. Público objetivo: 13+ (si incluye menores de 13 entran las reglas de Familias, más exigentes).
- [ ] Sección de seguridad de datos: "no se recopilan datos" (si no se agrega nada que los junte).
- [ ] Declaración de "comerciante" (trader): según noticias de nov 2026 hay tiempo hasta el 01/02/2027 para
      responder. Sin cobrar nada, "no comerciante". Verificar en Play Console.

## Etapa 3. Lanzamiento en Android

- [ ] Pedir acceso a producción (después de los 14 días), revisión de Google (días).
- [ ] Países: Argentina, Uruguay y Paraguay seguro; el resto se puede abrir igual (está en español).
- [ ] Lanzamiento escalonado (porcentaje de usuarios) para cortar si aparece un error grave.
- [ ] Medir con lo que trae Play Console (instalaciones, retención, cierres inesperados) sin agregar SDKs.

## Etapa 4. Juntar jugadores (gratis)

- [ ] Compartir partida/invitación por WhatsApp (el link de sala ya existe).
- [ ] Pedir reseña dentro de la app (API oficial de reseñas) después de unas partidas ganadas, nunca a la fuerza.
- [ ] Difusión: grupos y comunidades de truco, videos cortos de jugadas (TikTok/Reels/Shorts), boca a boca.
- [ ] Escuchar las reseñas y sacar actualizaciones seguido.

## Etapa 5. iOS

Cuando Android muestre que hay gente que vuelve a jugar.

- [ ] Apple Developer Program: **USD 99 por año** (las exenciones no son para personas).
- [ ] Hace falta compilar en macOS: una Mac o GitHub Actions con macOS (el repo es público, así que los minutos son
      gratis). Probar con TestFlight en iPhones de verdad.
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

- Candidatas (ya anotadas): cosméticos (mazos, mesas, voces), modo historia, premium con estadísticas/ligas,
  pase de temporada solo cosmético.
- Los cosméticos se pueden vender como compras únicas con Google Play Billing / compras de Apple, que se
  recuperan solas con la cuenta de la tienda: no hace falta tener cuentas propias para arrancar (sí para tenerlas
  en Android y iPhone a la vez).
- Comisiones: Google cobra 15% sobre el primer millón de dólares por año; Apple, 15% con su programa para
  pequeños desarrolladores (verificar al momento).
- Argentina figura como país donde se puede cobrar en Google Play (en USD, por transferencia al banco).
- Al cobrar con cuenta personal, **Google muestra tu dirección completa** en la ficha de la tienda (y, por la
  regla de "comerciante", también para quien venda en la UE/Reino Unido). Alternativa: cuenta de organización.
- Impuestos en Argentina (ARCA, ex AFIP): consultar con un contador antes de cobrar el primer dólar.
- Ojo: torneos con inscripción y premios en plata pueden entrar en la regulación de juegos de azar.

## Decisiones pendientes del usuario

1. Nombre definitivo.
2. Cuenta personal (más simple; exige la prueba de 12 personas y, al cobrar, la dirección queda pública) u
   organización (sin esa prueba; pide empresa con D-U-N-S).
3. ¿Hay 15–20 personas con Android dispuestas a probar 14 días?
4. ¿Dominio propio? (recomendado)
5. ¿Hay Mac? (solo para iOS; si no, se compila en GitHub Actions)

## Costos

| Qué | Cuánto | Cuándo |
|---|---|---|
| Google Play | USD 25, una vez | Etapa 2 |
| Dominio | pocos USD por año | Etapa 0 (opcional) |
| Servidor de conexión + TURN | USD 0–5 por mes | Etapa 0 |
| Apple | USD 99 por año | Etapa 5 |
| Steam | USD 100 por juego | Etapa 6 |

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
