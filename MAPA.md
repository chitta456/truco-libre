# Mapa de Trucardo (para entender el proyecto sin saber programar)

## La idea en una frase

Trucardo es **una sola app** escrita en código, que se arma en dos formatos (web y Android). Cuando hace falta guardar
algo en internet o mandar un mail, habla con **un servidor propio** en Cloudflare.

## Las piezas

```
                 ┌──────────────── TU CÓDIGO (GitHub) ────────────────┐
                 │  la app (src/)        el servidor (server/)        │
                 └──────┬──────────────────────┬─────────────────────┘
          robot de GitHub arma…                │ vos lo pegás en Cloudflare
           ┌────────────┴───────────┐          │
           ▼                        ▼          ▼
     WEB (GitHub Pages)       APK (Android)   WORKER en Cloudflare  ◄── api.trucardo.com.ar
           │                        │          │      │
           └──── jugadores ─────────┘          │      ├─► D1: base de datos (cuentas, monedas, compras, pase)
                     │                         │      └─► Resend: manda por mail los reportes
                     ├─ "Continuar con Google" ─► FIREBASE (Google confirma quién sos)
                     └─ "Con amigos" ──────────► PeerJS (solo presenta a los celulares; después juegan directo).
                                                Desde la 0.3.0: el WORKER, con PeerJS de respaldo
```

- **La app** es lo que ves: menús, mesa, cartas, la compu que juega (la IA corre adentro del celular, no en internet).
  Contra la compu anda **sin internet**.
- **El servidor (Worker)** es un programa chiquito que corre en Cloudflare. Hace tres cosas: recibe los reportes de
  "¿Algo que debamos mejorar?", guarda las cuentas (monedas, lo comprado, el pase) y ayuda al login desde el iPhone.
- **D1** es la base de datos del servidor: una planilla gigante donde queda guardado lo de cada cuenta.
- **Firebase** es de Google: solo se usa para el botón "Continuar con Google". No guarda partidas ni monedas.
- **Juego en red**: el celular que crea la sala hace de árbitro. PeerJS solo sirve para que los celulares se
  encuentren con el código de 5 letras. Desde la 0.3.0 eso lo hace nuestro servidor (PeerJS queda de respaldo), y si los
  celulares no se pueden hablar directo (pasa con datos móviles) los datos pasan por un **TURN** de Cloudflare.

## Dónde vive cada cosa (las cuentas que tenés)

| Servicio | Para qué | Quién lo maneja |
|---|---|---|
| **GitHub** | Guarda todo el código y su historial. Su robot (GitHub Actions) arma la web y el APK | Yo cambio el código; vos, los secrets |
| **GitHub Pages** | La web de prueba (chitta456.github.io/truco-libre): lo último de la rama `dev` | Automático |
| **Cloudflare Pages** | La web de verdad (trucardo.com.ar): lo lanzado, la rama `main` | Automático, solo el día del lanzamiento |
| **Cloudflare** | El Worker, la base D1 y la guía (DNS) de trucardo.com.ar | Vos, desde el panel (yo solo puedo mirar) |
| **nic.ar** | Registro del dominio trucardo.com.ar (se renueva cada año) | Vos |
| **Firebase** | Login con Google | Vos, desde el panel |
| **Resend** | Manda los mails de los reportes | Vos |
| **Google Play** | La tienda de Android (cuenta a pagar) | Vos |

Regla práctica: **el código lo toco yo; los paneles, pagos y claves los tocás vos**. Yo te guío paso a paso.

## Cómo llega un cambio a los jugadores

1. Yo cambio el código y corro las pruebas acá.
2. **Commit**: guardo una versión con una descripción ("Servidor en api.trucardo.com.ar").
3. **Push**: la subo a GitHub.
4. El robot de GitHub, solo, en unos minutos:
   - corre unas 180 pruebas automáticas (si alguna falla, **no publica**);
   - publica la web nueva;
   - arma el APK nuevo (link fijo de prueba).
5. **Excepción: el servidor.** Cuando cambia, genero `server/worker.js` y vos lo pegás en Cloudflare ("Edit code").

Los celulares con el APK viejo siguen con la versión vieja hasta que instalen el nuevo. Con Google Play eso pasará
solo.

## Las carpetas del proyecto

| Carpeta / archivo | Qué hay |
|---|---|
| `src/engine/` | **Las reglas del truco** (el "motor"): qué se puede hacer, quién gana cada baza, cuántos puntos vale cada cosa |
| `src/ai/` | **La compu**: cómo decide qué carta tirar, cuándo cantar y cuándo mentir |
| `src/ui/` | **Las pantallas**: inicio, mesa, tienda, lecciones, anotador |
| `src/styles/` | **El aspecto**: colores, madera, paño, tamaños |
| `src/net/` | **Juego en red** con código de sala |
| `src/account/` | **Cuentas** con Google y la sincronización con el servidor |
| `src/audio/` | Música, sonidos y voz (todo generado, sin archivos de audio) |
| `src/seasons/` | Las **temporadas del pase** (una por archivo) |
| `src/shop.ts`, `src/rewards.ts` | Tienda, monedas, desafíos diarios y logros |
| `server/` | **El servidor** (Worker). `server/worker.js` es el archivo que se pega en Cloudflare |
| `android/` | Lo necesario para armar la app de Android |
| `public/` | Ícono, política de privacidad y archivos que se publican tal cual |
| `borrar-cuenta/` + `src/borrar/` | Página aparte para borrar la cuenta (trucardo.com.ar/borrar-cuenta; la pide Google Play) |
| `tienda/` | Imágenes para la ficha de Google Play |
| `e2e/` | Prueba que recorre toda la app como si fuera una persona |
| `.github/workflows/` | Las instrucciones del robot de GitHub |
| `REGLAS.md` | El reglamento completo, como lo entiende el juego |
| `PUBLICACION.md` | El plan para publicar, con casillas de lo hecho y lo que falta |
| `LANZAMIENTO.md` | La regla de lanzamiento (web y app el mismo día, del mismo código) y la lista de pruebas antes de cada versión |
| `PASES.md` | Cómo se arma una temporada del pase |
| `CLAUDE.md` | Mis notas del proyecto: lo vigente (qué sigue, reglas, decisiones) |
| `docs/HISTORIA.md` | El detalle de cómo se hizo cada parte (lo abro solo cuando hace falta) |

Los archivos que terminan en `.test.ts` son **pruebas**: juegan miles de situaciones para confirmar que nada se rompió.

## Glosario

- **Código**: el texto con instrucciones que forma la app. Está en TypeScript (un JavaScript más ordenado).
- **Compilar / armar (build)**: convertir el código en algo que el navegador o el celular puedan abrir.
- **Repo (repositorio)**: la carpeta del proyecto en GitHub, con todo su historial.
- **Commit**: una versión guardada de los cambios, con su descripción. Se puede volver a cualquiera.
- **Push**: subir los commits a GitHub.
- **Secret**: un valor escondido que usa el robot de GitHub al armar la app (por ejemplo, la dirección del servidor).
- **Servidor**: una computadora en internet que contesta pedidos. El nuestro es un **Worker** de Cloudflare: no
  hay que mantener ninguna máquina, solo el programa.
- **Base de datos**: donde el servidor guarda información de forma ordenada (la nuestra es **D1**).
- **Dominio**: un nombre en internet (trucardo.com.ar). **Subdominio**: un nombre adentro del tuyo
  (api.trucardo.com.ar).
- **DNS**: la "guía telefónica" de internet; traduce nombres a máquinas. La de trucardo.com.ar la maneja Cloudflare.
- **API**: la "ventanilla" del servidor donde la app hace pedidos (por eso se llama api.trucardo.com.ar).
- **TURN**: un servidor que pasa los datos entre dos celulares que no se pueden conectar directo.
- **APK / AAB**: el archivo instalable de Android. El APK se instala a mano (pruebas); el AAB es el que se sube a
  Google Play.
- **appId**: el nombre único de la app en Android (com.trucardo.app). Una vez en Play, no se cambia más.
- **Capacitor**: la herramienta que convierte la web en app de Android (y más adelante de iPhone).
- **P2P (red entre pares)**: los celulares se hablan directo, sin pasar por un servidor nuestro.
- **IA**: acá no es ChatGPT. Es un programa que calcula jugadas, y corre en el mismo celular.
- **Pruebas (tests)**: programas que revisan que el juego haga lo correcto. Corren solos en cada push.
- **Rama (`dev` / `main`)**: dos copias del código. En `dev` se trabaja todos los días (web y APK de prueba); `main`
  es lo lanzado y solo avanza el día del lanzamiento (ver LANZAMIENTO.md).
