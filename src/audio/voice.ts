/**
 * Cantos con voz. En el navegador, la del dispositivo (Web Speech); en la app, el motor de texto a voz del sistema
 * (la WebView de Android no trae speechSynthesis). La calidad depende del dispositivo.
 */
import { Capacitor } from '@capacitor/core';

const LANGS = ['es-AR', 'es-419', 'es-US', 'es-MX', 'es-ES', 'es'];

/** El primer español de la lista, en ese orden de preferencia. */
export function pickLang<T>(items: T[], lang: (x: T) => string): T | undefined {
  for (const p of LANGS) {
    const v = items.find((x) => lang(x).replace('_', '-').toLowerCase().startsWith(p.toLowerCase()));
    if (v) return v;
  }
  return undefined;
}

const PITCH = [1.1, 0.8, 1.25, 0.95, 1.0, 0.7];

/**
 * Cómo anda la voz, para el reporte de "¿Algo que debamos mejorar?" (22/12/2026: en un Galaxy A06 no sonaba y los
 * errores se tragaban sin dejar rastro). Nada personal: si el motor arrancó, qué español eligió y cuáles tiene, cuántas
 * veces se le pidió hablar, cuántas empezó de verdad y el último error.
 */
const stat = { motor: 'sin usar', idioma: '-', espanol: '-', pedidos: 0, hablo: 0, tarde: 0, errores: 0, ultimo: '' };

function failed(e: unknown): void {
  stat.errores++;
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : String((e as { error?: unknown })?.error ?? e);
  stat.ultimo = msg.replace(/\s+/g, ' ').slice(0, 60);
}

/** Una línea para el reporte. */
export function voiceReport(): string {
  const late = stat.tarde ? `, tarde ${stat.tarde}` : '';
  const err = stat.errores ? `, errores ${stat.errores} (${stat.ultimo})` : '';
  return `${native ? 'app' : 'navegador'}; motor ${stat.motor}; idioma ${stat.idioma} (español: ${stat.espanol}); pedidos ${stat.pedidos}, empezó ${stat.hablo}${late}${err}`;
}

// --- Navegador ---

let chosen: SpeechSynthesisVoice | null = null;

function webSpeak(text: string, player: number, volume: number): void {
  const synth = window.speechSynthesis;
  if (!synth) {
    stat.motor = 'no hay';
    return;
  }
  stat.motor = 'listo';
  const voices = synth.getVoices();
  chosen ??= pickLang(voices, (v) => v.lang) ?? null;
  stat.espanol = String(voices.filter((v) => v.lang.toLowerCase().startsWith('es')).length);
  const u = new SpeechSynthesisUtterance(text);
  if (chosen) u.voice = chosen;
  u.lang = chosen?.lang ?? 'es-AR';
  stat.idioma = u.lang;
  u.rate = 1.05;
  u.pitch = PITCH[player % PITCH.length];
  u.volume = volume;
  u.onstart = () => void stat.hablo++;
  u.onerror = (e) => {
    // Cortarla a propósito (silenciar, salir) no es una falla.
    if (e.error !== 'interrupted' && e.error !== 'canceled') failed(e.error);
  };
  synth.speak(u);
}

// --- App (Android/iOS) ---

type NativeTts = typeof import('@capgo/capacitor-speech-synthesis').SpeechSynthesis;
/**
 * OJO: el plugin va SIEMPRE envuelto ({ tts }), nunca suelto como resultado de una promesa o de una función async.
 * Capacitor lo arma como un Proxy que responde a cualquier propiedad, también a `then`: la promesa lo toma por
 * "thenable", llama a un `then` que no existe en el lado nativo y no se cumple nunca. Así la voz de la app quedaba
 * muda, sin ningún error (22/12/2026, Galaxy A06: "motor sin usar"; ya pasaba en la 878822f). voice.test.ts lo prueba
 * con el Proxy de verdad (registerPlugin).
 */
let nativeTts: Promise<{ tts: NativeTts }> | null = null;
/** El idioma elegido (null = el motor no tiene español). Se elige una vez que el motor anda. */
let nativeLang: string | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadNative(): Promise<{ tts: NativeTts }> {
  nativeTts ??= import('@capgo/capacitor-speech-synthesis').then((m) => {
    const tts = m.SpeechSynthesis;
    // Los errores del motor llegan por evento, no por la promesa de speak (que se cumple al encolar).
    tts.addListener('start', () => void stat.hablo++).catch(failed);
    tts.addListener('error', (e) => {
      // Cortarla a propósito no es una falla (el plugin de iOS lo avisa como error: "Speech was cancelled").
      if (!/cancel|interrupt/i.test(String(e.error ?? ''))) failed(e.error);
    }).catch(failed);
    return { tts };
  });
  return nativeTts;
}

/**
 * Cada initialize() le hace crear otro motor al plugin (sin cerrar el anterior): como mucho uno cada 30 s y dos por
 * sesión. Después, "no arranca" queda así hasta volver a abrir la app (y cada canto solo pregunta una vez).
 */
const INIT_GAP = 30_000;
const MAX_INITS = 2;
let lastInit = -Infinity;
let inits = 0;

/**
 * Espera a que el motor del sistema esté listo. Arranca solo al abrir la app (en un celular lento tarda): se le dan
 * ~4 s y, si sigue sin estar, se le pide que arranque otra vez (si había fallado, el plugin no reintenta solo y toda la
 * voz quedaba muda) y se esperan ~6 s más.
 */
async function engineReady(tts: NativeTts): Promise<boolean> {
  if (inits >= MAX_INITS) return (await tts.isAvailable()).isAvailable;
  for (let i = 0; i < 14; i++) {
    if ((await tts.isAvailable()).isAvailable) return true;
    await wait(300);
  }
  if (Date.now() - lastInit < INIT_GAP) return false;
  lastInit = Date.now();
  inits++;
  await tts.initialize().catch(failed);
  for (let i = 0; i < 20; i++) {
    await wait(300);
    if ((await tts.isAvailable()).isAvailable) return true;
  }
  return false;
}

/**
 * El español: de las voces que lista el motor, primero la del idioma del celular (en un Samsung en español de EE. UU.
 * es-US es la que está bajada) y después la lista de siempre, como antes. Android dice "disponible" para cualquier
 * es-XX apenas hay un español bajado (isLanguageAvailable mira el idioma, no el país): sirve para saber si hay
 * español, no para elegir cuál.
 */
async function chooseLang(tts: NativeTts): Promise<string | null> {
  const { languages } = await tts.getLanguages().catch(() => ({ languages: [] as string[] }));
  const es = [...new Set(languages.map((l) => l.replace('_', '-')).filter((l) => /^es\b/i.test(l)))].sort();
  stat.espanol = !languages.length ? 'sin lista' : es.length ? es.slice(0, 8).join(',') : 'ninguno';
  const device = typeof navigator === 'undefined' ? '' : navigator.language || '';
  // El del celular solo si dice el país ("es" a secas no ayuda a elegir).
  const order = [...(/^es-/i.test(device) ? [device] : []), ...LANGS];
  let lang: string | undefined;
  for (const p of order) {
    lang = es.find((l) => l.toLowerCase().startsWith(p.toLowerCase()));
    if (lang) break;
  }
  // Sin lista (hay motores que no la dan): el del celular o es-AR, como antes.
  if (!languages.length) lang = order[0];
  if (!lang) return null;
  const { isAvailable } = await tts.isLanguageAvailable({ language: lang }).catch(() => ({ isAvailable: false }));
  return isAvailable ? lang : null;
}

/**
 * Motor listo y español elegido. Una sola preparación a la vez para todos (el primer toque, el primer canto y Ajustes
 * llegan juntos); si el motor no arrancó, la próxima vez se vuelve a mirar.
 */
let preparing: Promise<{ tts: NativeTts; ready: boolean }> | null = null;

function prepareNative(): Promise<{ tts: NativeTts; ready: boolean }> {
  preparing ??= (async () => {
    // Las etapas quedan en el reporte: si algo se cuelga, se ve dónde.
    stat.motor = 'cargando';
    const { tts } = await loadNative();
    stat.motor = 'esperando el motor';
    if (!(await engineReady(tts))) {
      stat.motor = 'no arranca';
      return { tts, ready: false };
    }
    stat.motor = 'eligiendo idioma';
    nativeLang = await chooseLang(tts);
    stat.motor = 'listo';
    return { tts, ready: true };
  })().then(
    (r) => {
      if (!r.ready) preparing = null;
      return r;
    },
    (e: unknown) => {
      preparing = null;
      throw e;
    },
  );
  return preparing;
}

/** Un canto que esperó más que esto a que arranque el motor ya no viene al caso: no se dice. */
const LATE_MS = 2500;

async function nativeSpeak(text: string, player: number, volume: number): Promise<void> {
  const asked = Date.now();
  const { tts, ready } = await prepareNative();
  if (!ready) throw new Error('el motor de voz no arranca');
  if (Date.now() - asked > LATE_MS) {
    stat.tarde++;
    return;
  }
  // Sin español instalado se intenta igual con "es": el sistema habla con la voz que tenga (mejor que nada).
  stat.idioma = nativeLang ?? 'es (no instalado)';
  await tts.speak({
    text,
    language: nativeLang ?? 'es',
    rate: 1.0,
    pitch: PITCH[player % PITCH.length],
    volume,
    queueStrategy: 'Add',
  });
}

/** Para Ajustes: si en este dispositivo la voz puede hablar en español (null = todavía no se sabe / navegador). */
export async function voiceCheck(): Promise<'ok' | 'sin-espanol' | 'sin-motor' | null> {
  if (!native) return null;
  try {
    const { ready } = await prepareNative();
    if (!ready) return 'sin-motor';
    return nativeLang ? 'ok' : 'sin-espanol';
  } catch (e) {
    failed(e);
    return 'sin-motor';
  }
}

const native = Capacitor.isNativePlatform();

/**
 * Deja la voz lista antes del primer canto (se llama con el primer toque): en la app arranca el motor y elige el
 * idioma; en el navegador pide la lista de voces, que llega tarde la primera vez. Así el primer "¡Truco!" no se demora.
 */
export function warmVoice(): void {
  if (native) prepareNative().catch(failed);
  else window.speechSynthesis?.getVoices();
}

export function speak(text: string, player: number, volume: number): void {
  stat.pedidos++;
  if (native) nativeSpeak(text, player, volume).catch(failed);
  else webSpeak(text, player, volume);
}

export function stopSpeaking(): void {
  if (native) nativeTts?.then(({ tts }) => tts.cancel()).catch(() => {});
  else window.speechSynthesis?.cancel();
}
