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

## Lista de pruebas antes de lanzar

Todo con el commit que se va a lanzar.

**Automáticas** (las corre GitHub en cada cambio; tienen que estar en verde):
- [ ] `npm test` (reglas, IA, monedas, pase, servidor) y `npx tsc --noEmit -p .`.
- [ ] e2e `regress.cjs` (recorre toda la app en un navegador).
- [ ] La app de Android compila (APK de prueba y AAB firmado).

**Compatibilidad** (la versión nueva contra la que está en la calle):
- [ ] Juego en red: ¿cambió `NET_VERSION`? Si cambió, las dos versiones no juegan juntas: tiene que estar el aviso
      "actualizá la app" y hay que decirlo en el anuncio.
- [ ] Partida en red web (PC) contra el APK de ese commit, de ida y de vuelta (cada uno crea la sala), 1 contra 1 y
      en equipos.
- [ ] Servidor: si cambió `server/worker.js`, se pega ANTES de lanzar y se prueba con la app anterior (la de Play) y
      con la nueva: entrar con Google, sumar monedas, comprar en la tienda, pase.
- [ ] Guardado: abrir la versión nueva con lo guardado por la anterior (web y app): no se pierde nada.

**A mano, en celulares de verdad**:
- [ ] Android (APK de prueba de ese commit): entrar con Google, partida contra la compu, en red, lecciones, anotador,
      tienda, botón "atrás", sonido y voz.
- [ ] iPhone (web y desde el ícono): lo mismo, y entrar con Google desde el ícono.
- [ ] PC (web).
- [ ] Reportes de los últimos días revisados: ningún error abierto.

## El día del lanzamiento (orden)

1. Si cambió el servidor: pegar el worker.js nuevo (acepta las dos versiones).
2. Play: publicar la versión aprobada (con "Publicación administrada" prendida, Play la deja aprobada y esperando
   hasta que tocás Publicar).
3. Web: pasar ese mismo commit a `main` (se publica sola en trucardo.com.ar en ~2 minutos).
4. Revisar que trucardo.com.ar muestre el commit nuevo (sale en los reportes) y que la app de Play se actualice.
5. Mirar los reportes las 48 h siguientes.

Si algo sale mal: la web se puede volver atrás en minutos (volver `main` al lanzamiento anterior). Play NO se puede
volver atrás: solo subiendo otra versión con número más alto (y otra revisión). Por eso se prueba antes.

## Cómo se trabaja entre lanzamientos (PROPUESTO, falta el OK de Adriano)

- `dev`: rama de trabajo de todos los días. Cada cambio va ahí y sale solo en la **versión de prueba**: el APK de
  prueba (link fijo de siempre) y una web de prueba (propuesta: https://chitta456.github.io/truco-libre/, que ya
  tiene el login y el servidor configurados).
- `main`: lo lanzado. trucardo.com.ar se publica solo desde `main`, y a `main` solo se pasa el día del lanzamiento.
- Lanzamiento: se marca el commit de `dev` con una etiqueta (`v0.2.0`), GitHub arma el AAB de ese commit, se sube a
  Play, se espera la aprobación y ese día `main` pasa a ese mismo commit.

## Versiones lanzadas

| Versión | Play (versionCode) | Commit | Fecha | Notas |
|---|---|---|---|---|
| 0.1.0 | 50 | 5d509db | 14/12/2026 (en revisión, prueba cerrada) | Primera subida. La web de ese día es el mismo juego (después solo cambiaron documentos y el ícono de la ficha). |
