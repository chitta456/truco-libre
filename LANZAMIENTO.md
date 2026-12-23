# Cómo se lanza una versión de Trucardo

## La regla (decidida por Adriano el 14/12/2026, permanente)

> "Hay que armar una regla de probar todo antes de cualquier lanzamiento. Tiene que ser compatible web y app, y ya
> tener la app aprobada en Play Store para lanzar todo el mismo día. Quiero que sean iguales, compatibles al 100% y
> que no den problemas."

1. **Se prueba todo antes de cada lanzamiento** (lista de abajo). Sin la lista completa, no se lanza.
2. **La web y la app salen del mismo código** (el mismo commit). Nunca una adelantada a la otra.
3. **Nada nuevo sale en trucardo.com.ar hasta que la versión de Android de ese mismo código esté aprobada en Play.**
   Ese día se lanzan las dos juntas.
4. **Compatibles**: una versión nueva tiene que poder jugar en red, entrar con la cuenta y guardar igual que la
   anterior. Ojo: Play actualiza los celulares de a poco (horas o días, y hay quien tiene las actualizaciones
   automáticas apagadas), así que durante un tiempo conviven la versión nueva y la anterior. Por eso la nueva tiene
   que aceptar a la anterior (o la app tiene que avisar "actualizá" antes de que algo falle).
5. **Revisión aparte antes de pasar a producción** (Adriano, 17/12/2026: "Si, agrégalo. Y que revise tambien la
   eficiencia. Porque si yo no preguntaba como se enviaban los datos iba a haber un problema de escalabilidad a
   futuro"). Antes de que un cambio pase de `dev` a `main`, lo controla un revisor que **no escribió ese código**
   (la revisión de código de Claude Code o un subagente revisor), contra la lista de abajo "Revisión aparte".
   **Si no la aprueba, no sale.**

## Lista de pruebas antes de lanzar

Todo con el commit que se va a lanzar.

**Revisión aparte** (regla 5; la hace alguien que no escribió el código, sobre todo lo que cambió desde el último
lanzamiento; el resultado se anota en "Versiones lanzadas"):
- [ ] Las reglas de este archivo (mismo commit web y app, Play aprobado, lista completa).
- [ ] Compatibilidad con la versión que está en Play (hoy la 50) y con la web: red (`NET_VERSION`), servidor
      (`worker.js` acepta lo que mandan las dos), guardado.
- [ ] **Eficiencia y escala**: cómo viajan los datos (¿la app pregunta cada tanto o le avisan?), cuántos pedidos al
      servidor y cuántas lecturas y escrituras de D1 genera cada jugador por hora, y qué pasa con 1.000 y 10.000
      jugadores a la vez (plan gratis: 100.000 pedidos y 5 millones de filas leídas por día; ver ESCALA.md). Si algo
      no escala, se avisa a Adriano antes de lanzar.

**Automáticas** (las corre GitHub en cada cambio; tienen que estar en verde):
- [ ] `npm test` (reglas, IA, monedas, pase, servidor) y `npx tsc --noEmit -p .`.
- [ ] e2e `regress.cjs` (recorre toda la app en un navegador).
- [ ] La app de Android compila (APK de prueba y AAB firmado).

**Compatibilidad** (la versión nueva contra la que está en la calle):
- [ ] Juego en red: ¿cambió `NET_VERSION`? Si cambió, las dos versiones no juegan juntas: tiene que estar el aviso
      "actualizá la app" y hay que decirlo en el anuncio.
- [ ] Partida en red web (PC) contra el APK de ese commit, de ida y de vuelta (cada uno crea la sala), 1 contra 1 y
      en equipos.
- [ ] Servidor: si cambió `server/worker.js`, tiene que aceptar lo que mandan la app anterior y la nueva (pruebas
      automáticas del servidor con lo que manda cada una). Se pega el día del lanzamiento, después de publicar en
      Play, y enseguida se prueba con las dos: entrar con Google, sumar monedas, comprar en la tienda, pase.
      Antes se prueba en el servidor de prueba (api-prueba.trucardo.com.ar, desde el 15/12/2026; ver
      server/README.md): la web y el APK de prueba lo usan para cuentas y amigos, con el worker.js de dev pegado.
- [ ] Guardado: abrir la versión nueva con lo guardado por la anterior (web y app): no se pierde nada.
- [ ] Novedades: la entrada de `src/novedades.ts` tiene la versión de `package.json` y los textos aprobados por
      Adriano (sacar el comentario BORRADOR). Abriendo la versión nueva encima de la anterior (web y APK) sale
      "¿Qué hay de nuevo?" UNA vez; al volver a abrir, no; en una instalación nueva, no.

**A mano, en celulares de verdad**:
- [ ] Android (APK de prueba de ese commit): entrar con Google, partida contra la compu, en red, lecciones, anotador,
      tienda, botón "atrás", sonido y voz.
- [ ] iPhone (web y desde el ícono): lo mismo, y entrar con Google desde el ícono.
- [ ] PC (web).
- [ ] Reportes de los últimos días revisados: ningún error abierto.

## El día del lanzamiento (orden)

1. Play: publicar la versión aprobada (con "Publicación administrada" prendida, Play la deja aprobada y esperando
   hasta que tocás Publicar).
2. Web: pasar ese mismo commit a `main` (se publica sola en trucardo.com.ar en ~2 minutos).
3. Pegar el worker.js de esa versión (SIEMPRE: lleva el número de la versión lanzada). Tiene que aceptar las dos
   versiones. Desde ahí las apps viejas ven el cartelito "Hay una versión nueva" y, solo si la nueva no es
   compatible, el cartel que bloquea lo online.
4. Revisar que trucardo.com.ar muestre el commit nuevo (sale en los reportes) y que la app de Play se actualice.
5. Mirar los reportes las 48 h siguientes.

Si algo sale mal: la web se puede volver atrás en minutos (volver `main` al lanzamiento anterior). Play NO se puede
volver atrás: solo subiendo otra versión con número más alto (y otra revisión). Por eso se prueba antes.

## Cómo se trabaja entre lanzamientos (aprobado por Adriano el 14/12/2026)

Adriano: "me parece bien, sería como una web / app de desarrollador, para hacer pruebas".

- **`dev`** = rama de trabajo de todos los días. Cada cambio sale solo en la **versión de desarrollador**:
  - web de prueba: https://chitta456.github.io/truco-libre/ (`pages-prueba.yml`, después de que pasan las pruebas);
  - app de prueba: el APK del link fijo de siempre
    (https://github.com/chitta456/truco-libre/releases/download/prueba/truco-libre-prueba.apk) y, en la misma
    corrida de "App de Android", el AAB firmado para Play (artifact `trucardo-aab-play`).
- **`main`** = lo lanzado. trucardo.com.ar se publica solo desde `main` ("Web y pruebas"). A `main` solo se pasa el
  día del lanzamiento, y siempre un commit que ya está en `dev` (avance directo, sin cambios propios).
- Lanzar una versión:
  1. En `dev`, subir la versión de `package.json` (por ejemplo 0.1.0 → 0.2.0), poner esa MISMA versión en la entrada
     de `src/novedades.ts` (con los textos aprobados por Adriano) y armar `server/worker.js`
     (`npm run build:server`). Elegir ese commit y correr la lista de pruebas con la web de prueba y su APK.
  2. Bajar el AAB de la corrida de "App de Android" de ese commit y subirlo a Play. Esperar la aprobación.
  3. El día del lanzamiento (orden de arriba): `git push origin <commit>:main` publica la web; en Play, Publicar.
  4. Anotar la versión en la tabla de abajo.
- Lo que solo cambia documentos, pruebas o la configuración de GitHub puede ir directo a `main` (no cambia el juego);
  después se trae a `dev` con `git merge main`, así `dev` siempre tiene todo lo de `main` y el día del lanzamiento
  `main` avanza sin conflictos.

## Aviso de versión nueva (dos niveles)

1. **Cartelito que sugiere** (no bloquea nada): sale arriba del inicio cuando hay una versión lanzada más nueva que
   la del jugador ("Hay una versión nueva de Trucardo" · Actualizar · ✕). Con ✕ no vuelve por esa versión. Sale de
   comparar la versión de la app con `ultima` de GET /version (la de package.json con la que se armó el worker.js).
2. **Cartel que bloquea lo online** (como el de Clash Royale): solo cuando la versión nueva no es compatible.
   Lo decide el servidor y frena solo lo online (crear sala, unirse, cuenta, compras). Lo sin conexión (contra la
   compu, anotador, Aprender) siempre se abre (Adriano, 14/12/2026: "las funciones offline, como el anotador, siempre
   te deje abrirlas, y las competitivas deban estar actualizadas"). Al cerrar el cartel grande queda arriba del inicio
   un cartelito "Actualizá Trucardo para jugar en red…" con Actualizar (vuelve cada vez que se abre la app). No se usa
   la actualización forzada de Play (bloquea la app entera); el botón Actualizar abre la ficha de Play.

Cuando una versión nueva no es compatible con la anterior (cambió `NET_VERSION`, el juego en red, o `API_VERSION`,
lo que la app habla con el servidor), la app vieja muestra un cartel pidiendo actualizar para jugar en red y usar la
cuenta; lo que es sin conexión sigue andando. La app pregunta las versiones vigentes al servidor (GET /version de
api.trucardo.com.ar, sale del worker.js), así que el cartel aparece en las apps viejas cuando se pega el worker.js de
la versión nueva: el día del lanzamiento, DESPUÉS de publicar en Play (si no, el botón Actualizar no encuentra nada).

## Ventana "¿Qué hay de nuevo?" (pedido de Adriano, 18/12/2026; aprobada "Sí, así")

> "Cuando se actualiza, quiero que salte una ventana emergente con los cambios nuevos, para que sepan qué se añadió."

- Los textos van en `src/novedades.ts` (una entrada por versión, la más nueva primero, misma versión que
  `package.json`). Viajan dentro del código: la web y la app del mismo commit muestran lo mismo. Sin servidor: cero
  pedidos, nada en D1 ni en el worker.js.
- Sale sola en el inicio (nunca en una partida, lección o sala; después del cartel de actualizar y de un reto) una vez
  por versión: se guarda la última vista en `novedades`. Si se saltó versiones, junta hasta 3. Instalación nueva: no
  sale. El que viene de la 50 (que no la tiene) la ve al pasar a la primera versión que la trae.
- Se vuelve a ver desde Personalizar ("¿Qué hay de nuevo?", al pie). En la web y el APK de prueba ese link también
  muestra el borrador de la próxima versión (para que Adriano revise los textos); la ventana sola sale recién cuando
  sube `package.json`.
- La v50 no la tiene ni se le puede agregar (el juego va adentro de la app). Para los de la 50: el texto de
  "Novedades" de la ficha de Play.

## Próxima versión (en `dev`)

Adriano (14/12/2026): "Que prueben la 50, y vamos corrigiendo todo en una actualización posterior, agreguemos también
lo de los amigos, que puedan añadirse y retarse a partidas (sin chat de momento porque modifica las condiciones de
Play)". La 50 queda para la prueba cerrada; en la próxima van:
- [x] Links de sala desde la app de Android: salían con https://localhost (no le servían a nadie); ahora apuntan a
      trucardo.com.ar. La 50 tiene ese problema: en la prueba cerrada, pasar el CÓDIGO de la sala, no el link.
- [x] Aviso de versión nueva en dos niveles: cartelito que sugiere y cartel que bloquea lo online solo si la versión
      ya no es compatible (hecho en dev). La 50 no lo tiene: la primera que lo trae es la próxima.
- [x] Flecha de deshacer: sacarla; queda solo en el tutorial (Aprender), y ahí no da monedas (Adriano, 14/12/2026;
      hecho en dev: solo la partida guiada la tiene y no paga nada).
- [x] Arreglos de los reportes del 14/12 (hecho en dev el 15/12/2026): "Al mazo" abajo a la izquierda, lejos de los
      demás botones, y pregunta "¿Te vas al mazo?" Sí / No (Adriano: "Sí, así"); envido en orden de lectura,
      Envido · Real · Falta · Truco, con Quiero / No quiero a la izquierda (Adriano: "La 2", opción 2 de
      propuestas/envido-orden.png).
- [x] Amigos: agregarse y retarse a partidas, SIN chat (hecho en dev el 15/12/2026, con prueba de punta a punta
      e2e/amigos.cjs). Antes de lanzarla: pegar el worker.js nuevo (crea las tablas solo), actualizar Seguridad de los
      datos en Play (ver PUBLICACION.md) y probar en dos celulares reales. Respuestas de Adriano (14/12/2026):
      solo con cuenta de Google; se agregan con código de amigo + link para WhatsApp y TAMBIÉN buscando por nombre;
      el servidor guarda el nombre de Personalizar (actualizar privacidad.html; la Seguridad de los datos de Play la
      carga Adriano); retos solo con la app abierta (sin notificaciones por ahora); equipos con amigos después;
      extras: ver si está conectado, ganadas/perdidas contra cada amigo, borrar y bloquear.
- [x] Pedido de Adriano del 15/12/2026 (hecho en dev el 15/12/2026, con sus respuestas):
      - Compu (reporte del commit 61f80a8): arreglado que, después de querer un truco, no tenía en cuenta la fuerza
        del que lo cantó. La jugada del reporte (guardarse el 3 contra un 2 teniendo un 4 o 5) es la que más gana
        (45% contra 29%); falta que Adriano diga si la quiere igual "más humana" (matar con el 3).
        16/12/2026, lo que Adriano marcó del mismo reporte: con el 3 en la tercera no subió a retruco (suponía que
        el rival sabía cuándo no querer). Arreglado: ahora canta; igual o mejor que antes (100/200 a 15, 59/100 a 30).
      - Web en PC: al volver a abrir el navegador o la app, una partida contra la compu sin terminar no se retoma
        sola: el inicio ofrece "Seguir la partida". Al recargar la página se sigue adentro, como siempre.
      - Reacciones fijas en la partida (8 emojis, 8 frases con "¡Tomá!", 6 stickers dibujados), en red y contra la
        compu (que reacciona a veces); una cada 3 s; "Silenciar al rival". Nada de chat libre.
      - Modo espectador: mirar partidas en red con el código ("👀 Mirar") o desde la lista de amigos; hasta 4; el
        que crea la sala decide; no se ven las manos de nadie; los que miran mandan solo emojis; todos ven "👀 N".
        Las salas de la 50 no se pueden mirar (el que mira ve un aviso).
      Antes de lanzarla: subir el worker.js nuevo (perfiles.sala) también a trucardo-prueba para probar "Mirar"
      desde amigos; privacidad.html de dev ya lo explica.
      NO hacer: chat de voz ni sección de curiosidades/historia del truco.
- [x] Ventana "¿Qué hay de nuevo?" (hecho en dev el 18/12/2026; ver arriba; revisión aparte con eficiencia: APROBADA, cero pedidos al servidor). Textos y
      número 0.2.0 aprobados por Adriano el 18/12/2026 ("confirmo ambas").
- [x] Lo que Adriano vio probando la de prueba en su iPhone 11 (17/12/2026; hecho en dev):
      - "al tocar 2 veces en la carta para tirarla, lo sentía lento": sin el "doble toque = zoom" de iOS
        (touch-action en toda la app) y la carta elegida crece sin correrse, así el segundo toque cae adentro.
        En Chromium la app tarda ~35 ms del 2º toque a la mesa: era el gesto del iPhone. Falta que lo confirme él.
      - Retos que se pisaban: si un amigo ya te retó, no se lo puede retar (en la lista "te reta" + "Aceptar"; en su
        hoja, su reto). El servidor también lo frena (409) por si los dos retan a la vez.
      Probar en el iPhone: tirar cartas con dos toques rápidos, y que en los campos de texto (nombre, búsqueda)
      se pueda seguir eligiendo una palabra con doble toque.
- [x] "El reto vuelve a tardar 10–20 s" (Adriano, 18/12/2026, iPhone 11 web del ícono ↔ PC; hecho en dev): el
      iPhone corría la web de un día antes (iOS no recarga la web del ícono) y nunca abrió el WebSocket. Ahora la web
      se actualiza sola en el inicio cuando se publica otra versión, y al volver con la pantalla apagada más de 30 s
      abre otra conexión. Al pie de Personalizar dice "Versión X · commit"; ⚡ al lado de "Amigos" = avisos al
      instante. Sin cambios de servidor. Probar en el iPhone: cerrar la web del ícono del todo UNA vez (deslizarla
      en el selector de apps), abrirla, ver el commit y el ⚡, y retar en los dos sentidos (también con la pantalla
      apagada un rato).
      Hecho (22/12/2026): deploy.yml ya no publica trucardo.com.ar si, desde lo PUBLICADO (version.json de
      trucardo.com.ar), solo cambiaron documentos (.md, docs/, propuestas/, tienda/); REGLAS.md sí cuenta (va en el
      juego). Si no puede leer lo publicado o no conoce ese commit, publica.
- [x] Modo avión en una partida en red (Adriano, 18/12/2026, iPhone que creó la sala contra la PC; hecho en dev):
      al sacarlo, la partida no volvía nunca (la sala se mudaba a otro código) y la PC no se enteraba del corte.
      Ahora el que se queda esperando ve "Se cortó la conexión con X" a los ~9 s y, al volver internet, siguen solos
      en segundos con el mismo código. Sin mensajes nuevos: con la 50 del otro lado también se ve el corte.
      Probar en el iPhone: partida contra la PC, modo avión 20 s y sacarlo, en los dos sentidos (el iPhone creando
      la sala y entrando a la de la PC).

## Versión 0.2.0 (preparada en dev el 22/12/2026, sin lanzar)

Adriano (22/12/2026): "Quiero que planifiques las futuras actualizaciones y empieces a implementarlas 1 a 1". Esta es
la primera. Límites suyos: nada sale hasta estar probado al 100 %, compatible web y app y aprobado en Play.
- package.json 0.2.0 (también versionName del AAB: android.yml lo toma de package.json; antes quedaba "0.1.0").
- Novedades 0.2.0 aprobadas. server/worker.js regenerado (lleva `ultima` 0.2.0).
- AAB (artifact `trucardo-aab-play` de "App de Android" del commit de dev): habla con el servidor de SIEMPRE
  (api.trucardo.com.ar, paso "Web para Play"); el APK de prueba, con api-prueba. Servidor de la prueba cerrada: lo
  decide Adriano (si es el de siempre, ahí todavía no hay amigos hasta pegar el worker.js nuevo, que es tocar
  producción).
- Reporte del 16/12 (web, commit 6e20cf1: "Podía matar mi ancho de basto con el ancho de espada y no lo mató"):
  NO es un error. La compu tenía ancho de espada, 12 de espada y 6 de copa contra el ancho de basto. Matarlo en la
  primera gana 22 de 34 manos (pierde si la otra carta del jugador le gana al 12: 7 de espada u oro, un 3, un 2 o
  un ancho falso); dejarlo pasar con el 6 y ganar la segunda y la tercera con el 12 y el ancho de espada gana las
  34 (100 %). La IA elige el 6 de copa siempre (20 de 20, con distintas cartas del jugador), y así ganó esa mano.
- Revisión aparte (22/12/2026, subagente, de TODO lo cambiado desde 5d509db, con compatibilidad y eficiencia):
  APRUEBA CON CONDICIONES (y aprobó los arreglos posteriores). Compatible con la 50 (NET_VERSION 6 igual; mensajes nuevos que la 50 ignora; servidor
  solo agrega; guardado sin migraciones). Arreglado tras la revisión: deploy.yml compara con lo publicado (antes un
  push de documentos después de uno cancelado del juego dejaba la web vieja); al reiniciarse los buzones la app no
  vuelve en el mismo segundo (primer reintento 1–15 s, pedido de estado 0–10 s al azar); ensureSchema reintenta si
  D1 falla; versionName. Condiciones para el día del lanzamiento:
  1. worker.js de producción CON el binding BUZON + migración, y verificar `push: true` en POST /cuenta/amigos (sin
     eso, el respaldo pregunta cada 3–15 s: 400–900 pedidos por hora por jugador).
  2. Plan pago de Workers antes de promocionar (con 1.000 a la vez el gratis no alcanza y se cae también la 50).
  3. El día del lanzamiento, mirar que https://trucardo.com.ar/version.json tenga el commit lanzado.
  Pendiente sin urgencia (no frena): ganadas/perdidas entre amigos falsificables; sin tope por minuto en pedir/
  borrar amigo; `buscar` con LIKE recorre todos los perfiles; tabla `retos` y GROUP BY de partidas_amigos sin
  limpieza; /version sin caché; bajar el respaldo HTTP a 30–60 s tras varios reintentos; hechos por partida.
- Pruebas a mano en celulares (novedades, amigos en dos celulares, red web ↔ APK y 50 ↔ 0.2.0, iPhone): Adriano
  dijo "ya está probado" (22/12/2026).
- Después de esas pruebas (22/12/2026, Adriano con el APK de prueba de 878822f en un Galaxy A06 de gama baja): "todo
  va lento" (también la web en su Chrome) y la voz de los cantos no suena en la app (en Chrome sí, con demora).
  Arreglado en dev, sigue siendo la 0.2.0 (detalle y números en docs/HISTORIA.md "Galaxy A06"): el fondo de madera
  repintaba toda la pantalla en cada cuadro al desplazar (ahora, en celulares, capa fija: 3,8x menos trabajo, se ve
  igual; PC e iPhone como estaban); la compu piensa
  3,6x menos con las MISMAS jugadas; la voz de la app espera/reintenta el motor y elige un español instalado; el
  reporte suma `voz` y `rendimiento` medidos en el dispositivo; en la de prueba, Ajustes › "Prueba: efectos
  livianos". Sin cambios en el servidor ni en la red (compatible con la 50). FALTA: que Adriano lo pruebe en ese
  celular (APK de prueba y su Chrome) y mande un reporte desde cada uno, con y sin efectos livianos; con esos números
  se decide si el dibujo necesita un modo liviano automático en celulares lentos.
  Revisión aparte (22/12/2026, subagente): APRUEBA CON CONDICIONES → arreglado → APRUEBA. Arreglos: la voz se
  preparaba varias veces a la vez (cada initialize() crea otro motor en el plugin y el canto se perdía), ahora una
  sola vez, initialize() como mucho cada 30 s y 2 por sesión; el español sale de la lista del motor (isLanguageAvailable
  solo mira el idioma); privacidad.html nombra los datos nuevos; la capa fija del fondo solo en celulares táctiles
  que no son iPhone (en la PC una capa fija puede cambiar el suavizado del texto en Windows); trabones al desplazar
  contados aparte. Compatible con la 50 (sin cambios en compat.ts, storage, red, motor ni servidor; meta de 12 claves
  de 20). Eficiencia: 0 pedidos nuevos al servidor y 0 D1; el reporte opcional crece ~0,5 KB; la compu gasta ~3,4x
  menos CPU. Pruebas con este código: tsc; `npm test` (33 archivos, 285 + 2 de voz agregadas después); regress.cjs
  y amigos.cjs con y sin avisos (TODO OK); capturas antes/después (PC dif. 0, celular 0 píxeles distintos).
  OJO: las pruebas a mano de arriba fueron con 878822f: repetirlas con este commit antes de subir el AAB.
- 23/12/2026, Adriano con el APK de 20b54c2 en el A06: "Ya no funciona lento pero no se escuchan los cantos desde la
  apk actualizada". Causa: el plugin de voz se devolvía suelto desde una promesa (Proxy de Capacitor con `then`): la
  voz de la app no sonó nunca, tampoco en la 50. Arreglado en dev (HISTORIA "Galaxy A06"). Agregar a la lista de
  pruebas en celular: que los cantos SUENEN en el APK (no solo en Chrome), en partidas completas (la voz viene
  prendida para todos: en la app va a sonar por primera vez).
  Revisión aparte (23/12/2026, otro subagente): APRUEBA CON CONDICIONES; la condición es que los cantos suenen en el
  A06 con el APK nuevo antes de subir el AAB. Confirmó que ningún camino devuelve el plugin suelto (ni Preferences,
  App ni SocialLogin), que en nativo `then` se cuelga igual que en la prueba, sin cambios de red, guardado, compat ni
  servidor, y 0 pedidos nuevos. Pruebas: tsc; `npm test` (33 archivos, 288); regress.cjs TODO OK; native.test.ts
  también con el Proxy de verdad. Si el reporte nuevo dice "empezó" < "pedidos" sin errores: el plugin ignora el
  ERROR de tts.speak o una carrera de initialize() (solo se ve en el teléfono).
- 23/12/2026, con el APK de e02f3f6 la voz suena "pero tarde llega como uno o 2 segundos tarde". Adriano eligió
  voces armadas (audios incluidos, docs/VOCES.md); en dev está el reproductor, con voces.json vacío hasta que lleguen
  los audios (mientras, la voz del dispositivo por la misma cola). Revisión aparte: aprobada con condiciones (los
  arreglos que pidió ya están en dev; HISTORIA "Galaxy A06"). Antes de subir a Play:
  - Sin los audios no se sube, salvo que en el A06 (APK y Chrome) una partida 2v2 o 3v3 contra la compu con envido
    y tantos suene entera (todos los cantos, sin `tarde` ni `sin aviso` en el reporte) y no peor que con e02f3f6.
  - iPhone (Safari y desde el ícono), sin audios: que el primer canto sea de la compu, antes de tocar "Probar", y que
    se oiga; con el interruptor de silencio puesto, las voces armadas se callan como los efectos.
  - Con los audios, en el A06, otro Android, iPhone y PC: cada jugador con su voz y al instante (demora mediana de
    ~100 ms o menos en el reporte); en la app, en modo avión; 1v1, 2v2 y 3v3 (las repetidas, a otra velocidad).
  - Silenciar a mitad de un canto; apagar y prender la voz; "Probar". Ir a segundo plano a mitad de un canto y
    volver (Android e iPhone): que no se pise nada. Canto y efecto a la vez: que no distorsione.
  - Peso del AAB antes y después. En trucardo.com.ar: primera visita y segunda (los mp3 desde la caché, sin pedirlos
    de nuevo; public/_headers).
  - Un reporte desde cada dispositivo: "audios N voces (…)", "con audio", la demora y "local/red".
  - Que los audios tengan licencia para la app, la web y la tienda (docs/VOCES.md "Derechos").
  - El día del lanzamiento: `curl -I https://trucardo.com.ar/voces/<voz>/<frase>.mp3` tiene que decir
    `max-age=604800` (public/_headers). Si no, anda igual, pero revalida en cada sesión.
- 23/12/2026 ("45db8f8"), con el APK de 45db8f8 el A06 "sigue llegando super tarde" (demora 1ª 2278 ms). En dev: CANTOS
  PREPARADOS EN EL CELULAR (docs/VOCES.md): sin audios completos, la app arma las 33 frases con la voz del celular
  al abrirse y las hace sonar al instante. Pruebas a mano en el A06 (APK de prueba), antes de subir a Play:
  - Abrir la app la primera vez con la voz prendida y esperar unos minutos en el inicio; mandar un reporte: tiene que decir
    `preparados listos 66/66`. Si dice "falló (…)" o se queda en "armando", mandarlo igual (dice por qué).
  - Revisión aparte: la primera partida justo después de instalar (mientras arma): comparar `cantos v…` y
    `rendimiento` del reporte con el de 45db8f8 (no peor: soltar la frase que se arma no tiene que demorar el canto,
    ni la compu ponerse lenta).
  - Una partida 1v1 y una 2v2 con envido y tantos: los cantos al instante (`cantos p…` con números chicos, sin
    `tarde` ni `sin aviso`); cada equipo con su tono.
  - Cerrar del todo y volver a abrir: `listos 66/66` enseguida y, a los segundos, `testigo igual` (no arma de nuevo; si
    dice "voz nueva" o "distinta una vez" en cada arranque sin cambiar la voz, avisar: la testigo no sirve en ese
    celular).
  - Cantar justo al abrir la app (mientras arma): el canto sale en vivo y después termina de armar.
  - Silenciar a mitad de la preparación y volver a prender: sigue donde quedó.
  - Cambiar la voz del sistema (Ajustes de Android › texto a voz › Google › español › otra voz) y abrir: el reporte
    pasa por "armando (voz nueva)" y los cantos salen con la voz nueva (la testigo compara el largo de una frase: si
    con la voz nueva saliera igual, no se nota; anotarlo).
  - Que el juego no se ponga lento mientras arma (primeros minutos).
  - Ocupa ~3,5 MB más en el celular (más los WAV del plugin en la carpeta de la app).
  - El reporte en la web también cambia de forma ("cantos v…" en lugar de "demora 1ª/mediana"); lo que hace la voz
    en la web, no.
- Pruebas corridas (22/12/2026): tsc; `npm test` completo (30 archivos, 272 tests); e2e regress.cjs (TODO OK, con
  "novedades" nuevo) y amigos.cjs con y sin avisos (TODO OK). No corridas acá: avion.cjs (no cambió la red),
  celulares de verdad, iPhone, AAB/APK (se arman en Actions).

## Versiones lanzadas

| Versión | Play (versionCode) | Commit | Fecha | Notas |
|---|---|---|---|---|
| 0.1.0 | 50 | 5d509db | 14/12/2026 (en revisión, prueba cerrada) | Primera subida. La web de ese día es el mismo juego (después solo cambiaron documentos y el ícono de la ficha). |
