/**
 * Cantos con voz. Primero, las VOCES ARMADAS: audios incluidos en la web y en la app (public/voces, una carpeta por
 * voz; formato y lista en docs/VOCES.md), que suenan con Web Audio como los efectos, iguales en todos los
 * dispositivos y sin internet. Si no hay voces, o a una le falta esa frase, la voz del dispositivo: en el navegador,
 * Web Speech; en la app, el motor de texto a voz del sistema (la WebView de Android no trae speechSynthesis).
 * Todo pasa por una sola cola: uno por vez, en el orden en que se cantó.
 *
 * Por qué (23/12/2026, Galaxy A06 con e02f3f6: "Se escucha la voz en esta versión pero tarde llega como uno o 2
 * segundos tarde"; en Chrome del mismo celular también): la voz del sistema tarda lo que tarda su motor en armar cada
 * frase. Adriano: "Sería lo ideal ya dejar las voces armadas […] eso haría que todos los dispositivos las escuchen
 * igual, además de abrir la puerta para subir voces nuevas a la tienda".
 */
import { Capacitor } from '@capacitor/core';
import { cantoId, CANTOS } from './cantos';

const LANGS = ['es-AR', 'es-419', 'es-US', 'es-MX', 'es-ES', 'es'];

/** El primer español de la lista, en ese orden de preferencia. */
export function pickLang<T>(items: T[], lang: (x: T) => string): T | undefined {
  for (const p of LANGS) {
    const v = items.find((x) => lang(x).replace('_', '-').toLowerCase().startsWith(p.toLowerCase()));
    if (v) return v;
  }
  return undefined;
}

/** Tono de cada jugador con la voz del dispositivo. */
const PITCH = [1.1, 0.8, 1.25, 0.95, 1.0, 0.7];
/** Con voces armadas, cada jugador tiene la suya; si hay menos voces que jugadores, se repiten a otra velocidad. */
const REUSE_RATE = [1, 0.92, 1.08, 0.86, 1.14, 0.8];

/**
 * Cómo anda la voz, para el reporte de "¿Algo que debamos mejorar?" (22/12/2026: en un Galaxy A06 no sonaba y los
 * errores se tragaban sin dejar rastro). Nada personal: las voces armadas cargadas; si el motor del dispositivo
 * arrancó, qué español y qué voz eligió (y si es local o de red); cuántas veces se pidió hablar, cuántas empezó de
 * verdad (y cuántas con audio armado o preparado), cuánto tardó cada canto (heardCanto), cuántos no se dijeron por
 * llegar tarde o porque la voz no avisó nada, y el último error.
 */
const stat = {
  motor: 'sin usar',
  idioma: '-',
  espanol: '-',
  voz: '',
  pedidos: 0,
  hablo: 0,
  audio: 0,
  tarde: 0,
  /** Cantos de la voz del dispositivo que no avisaron que empezaron o terminaron (se siguió igual). */
  sinAviso: 0,
  /** Cantos que sonaron preparados en el celular (ver "Cantos preparados"). */
  preparados: 0,
  errores: 0,
  ultimo: '',
  /** Cada canto: de dónde salió y cuánto tardó (el primero y los últimos 11). */
  cantos: [] as string[],
};

function failed(e: unknown): void {
  stat.errores++;
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : String((e as { error?: unknown })?.error ?? e);
  stat.ultimo = msg.replace(/\s+/g, ' ').slice(0, 60);
}

/**
 * Anota un canto que empezó a sonar: a = voz armada, p = preparado en el celular, v = voz en vivo; el número son los
 * ms desde que le tocaba (lo pidieron y ya había terminado el anterior) hasta que sonó; "/N", los ms desde que se
 * pidió, si esperó a que terminara otro canto (23/12/2026: con dos cantos la mediana mostraba 0 ms y no se veía
 * cuánto había tardado el segundo).
 */
function heardCanto(kind: 'a' | 'p' | 'v', own: number, total: number): void {
  const o = Math.max(0, Math.round(own));
  const t = Math.max(0, Math.round(total));
  if (stat.cantos.length >= 12) stat.cantos.splice(1, 1);
  stat.cantos.push(`${kind}${o}${t - o > 300 ? `/${t}` : ''}`);
}

/** Una línea para el reporte. */
export function voiceReport(): string {
  const voz = stat.voz ? `; voz ${stat.voz}` : '';
  const kinds = [stat.audio ? `${stat.audio} con audio` : '', stat.preparados ? `${stat.preparados} preparados` : ''];
  const withAudio = kinds.some(Boolean) ? ` (${kinds.filter(Boolean).join(', ')})` : '';
  const prep = prepHere() ? `; preparados ${prepReport()}` : '';
  const cantos = stat.cantos.length ? `; cantos ${stat.cantos.join(' ')}` : '';
  const late = stat.tarde ? `, tarde ${stat.tarde}` : '';
  const quiet = stat.sinAviso ? `, sin aviso ${stat.sinAviso}` : '';
  const err = stat.errores ? `, errores ${stat.errores} (${stat.ultimo})` : '';
  return `${native ? 'app' : 'navegador'}; audios ${packsReport()}${prep}; motor ${stat.motor}; idioma ${stat.idioma} (español: ${stat.espanol})${voz}; pedidos ${stat.pedidos}, empezó ${stat.hablo}${withAudio}${late}${quiet}${err}${cantos}`;
}

// --- Voces armadas (public/voces) ---

let ctx: AudioContext | null = null;
/** El audio del juego (manager.ts, con el primer toque): las voces armadas suenan por ahí, como los efectos. */
export function setVoiceOutput(c: AudioContext): void {
  const first = !ctx;
  ctx = c;
  // Si las primeras voces bajaron antes del primer toque (la app las pide al abrirse), sus cantos se decodifican ahora.
  if (first) for (const pack of packs.slice(0, FIRST)) if (pack.done) void predecode(pack);
}

/** Los cantos (no los tantos) de una de las primeras voces, decodificados de entrada (de a uno, en la misma fila). */
function predecode(pack: Pack): Promise<void> {
  return (packChain = packChain.then(async () => {
    for (const c of CANTOS.slice(0, 11)) await bufferFor(pack, c.id);
  }));
}

const VOCES = `${import.meta.env.BASE_URL}voces/`;
const DIR = /^[\w-]{1,40}$/;
const FILE = /^[\w-]{1,60}\.(mp3|m4a|aac|ogg|opus|wav)$/i;
/** Con el primer toque se bajan las dos primeras voces (1 contra 1); las demás, cuando juega alguien de ese lugar. */
const FIRST = 2;
/** Un archivo que tarda más que esto (mala señal) se deja: esa frase sale con la voz del dispositivo. */
const FETCH_MS = 12_000;
/** Cuánto espera un canto, una sola vez, a que baje la lista o su voz antes de salir con la voz del dispositivo. */
const PACKS_WAIT = 1200;

/** Una voz: los archivos ya bajados (chicos; se decodifican al usarlos, ver bufferFor). */
interface Pack {
  dir: string;
  files: Map<string, ArrayBuffer>;
  /** null = todavía no se pidió. */
  ready: Promise<void> | null;
  done: boolean;
  /** Si un canto ya la esperó mientras bajaba (se la espera una sola vez). */
  waited: boolean;
}
/** En el orden de voces.json: el jugador p usa la voz p % largo (así un jugador no cambia de voz). */
let packs: Pack[] = [];
let packsIndex: Promise<void> | null = null;
let packsState = 'sin cargar';
let indexWaited = false;
/** De a una voz por vez (en un celular lento, no todo junto). */
let packChain: Promise<void> = Promise.resolve();

/** Para Ajustes: 'todas' = las voces que se bajan primero tienen todas las frases; 'algunas' = les falta alguna. */
export function voicePacks(): 'no' | 'algunas' | 'todas' {
  const first = packs.slice(0, FIRST);
  if (packsState !== 'listas' || !first.some((p) => p.files.size)) return 'no';
  return first.every((p) => p.done && p.files.size === CANTOS.length) ? 'todas' : 'algunas';
}

/** Para Ajustes: cuando terminaron de bajar las primeras voces (o no hay). */
export async function voicePacksLoaded(): Promise<void> {
  // Si Ajustes llega antes que warmVoice (se prendió la voz con Ajustes abierto), las pide él: es una vez por sesión.
  await loadPacks();
  await Promise.all(packs.slice(0, FIRST).map((p) => p.ready));
}

function packsReport(): string {
  if (packsState !== 'listas') return packsState;
  const got = packs.filter((p) => p.done);
  const have = got.reduce((n, p) => n + p.files.size, 0);
  const some = got.length < packs.length ? `, ${got.length} bajadas` : '';
  return `${packs.length} voces${some} (${have}/${got.length * CANTOS.length} frases)`;
}

/**
 * Baja un archivo de las voces, con tope de tiempo (con mala señal, no queda colgado). Un archivo que no está puede
 * volver como la página del juego (HTML, con 200): es que no está.
 */
async function get<T>(url: string, read: (r: Response) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), FETCH_MS);
  try {
    const res = await fetch(url, { signal: ac.signal });
    const html = /text\/html/i.test(res.headers?.get('content-type') ?? '');
    if (!res.ok || html) throw new Error(`${url.slice(VOCES.length)}: ${res.ok ? 'no está' : res.status}`);
    return await read(res);
  } finally {
    clearTimeout(t);
  }
}

/** La lista de voces (voces.json), con el primer toque y una vez por sesión; enseguida, las dos primeras voces. */
function loadPacks(): Promise<void> {
  packsIndex ??= (async () => {
    packsState = 'cargando';
    const index = (await get(`${VOCES}voces.json`, (r) => r.json())) as { voces?: unknown };
    const dirs = (Array.isArray(index?.voces) ? index.voces : []).filter((d): d is string => typeof d === 'string' && DIR.test(d));
    if (!dirs.length) {
      packsState = 'no hay';
      return;
    }
    packs = dirs.map((dir) => ({ dir, files: new Map(), ready: null, done: false, waited: false }));
    packsState = 'listas';
    for (let i = 0; i < Math.min(FIRST, packs.length); i++) void loadPack(i);
  })().catch((e: unknown) => {
    packsState = 'no se pudieron cargar';
    failed(e);
  });
  return packsIndex;
}

/** Una voz: su voz.json (frase → archivo) y sus archivos. Lo que falta o no anda, con la voz del dispositivo. */
function loadPack(i: number): Promise<void> {
  const pack = packs[i];
  pack.ready ??= packChain = packChain.then(async () => {
    try {
      const conf = (await get(`${VOCES}${pack.dir}/voz.json`, (r) => r.json())) as { frases?: Record<string, unknown> };
      const frases = conf?.frases ?? {};
      await Promise.all(
        CANTOS.map(async ({ id }) => {
          const file = frases[id];
          if (typeof file !== 'string' || !FILE.test(file)) return;
          const bytes = await get(`${VOCES}${pack.dir}/${file}`, (r) => r.arrayBuffer()).catch(() => null);
          if (bytes) pack.files.set(id, bytes);
        }),
      );
      // Las primeras (1 contra 1) quedan listas para sonar: los cantos, no los tantos (sin audio todavía, al recibirlo).
      if (i < FIRST && ctx) for (const c of CANTOS.slice(0, 11)) await bufferFor(pack, c.id);
    } catch (e) {
      failed(`voz ${pack.dir}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      pack.done = true;
    }
  });
  return pack.ready;
}

/** Que cada jugador tenga su voz cuando cante: se baja la suya si todavía no (manager.ts, con cada jugada). */
export function needVoice(player: number): void {
  if (packsState === 'listas') void loadPack(player % packs.length);
}

/** Decodificados, los últimos usados (cada segundo de audio ocupa ~190 KB: no se decodifica todo junto). */
const decoded = new Map<string, AudioBuffer>();
const MAX_DECODED = 30;

/** Decodifica (o da el ya decodificado). Si no se puede, `bad` lo saca para no volver a intentar. */
async function decodeCached(
  key: string,
  read: () => ArrayBuffer | undefined | Promise<ArrayBuffer | undefined>,
  bad: () => void,
): Promise<AudioBuffer | null> {
  const hit = decoded.get(key);
  if (hit) {
    decoded.delete(key);
    decoded.set(key, hit);
    return hit;
  }
  const bytes = await read();
  if (!bytes || !ctx) return null;
  try {
    const buf = await ctx.decodeAudioData(bytes.slice(0));
    decoded.set(key, buf);
    if (decoded.size > MAX_DECODED) decoded.delete(decoded.keys().next().value as string);
    return buf;
  } catch {
    // Un archivo que no se puede decodificar: no se vuelve a intentar (esa frase, con la voz del dispositivo).
    bad();
    failed(`audio ${key} no se puede decodificar`);
    return null;
  }
}

function bufferFor(pack: Pack, id: string): Promise<AudioBuffer | null> {
  return decodeCached(`${pack.dir}/${id}`, () => pack.files.get(id), () => pack.files.delete(id));
}

/** El audio armado de un canto para ese jugador, si hay. Si la lista o su voz están bajando, se espera un poco. */
async function clipFor(c: Pedido): Promise<{ buf: AudioBuffer; rate: number } | null> {
  const id = cantoId(c.text);
  if (!id || !ctx || ctx.state !== 'running') return null;
  // La lista todavía bajando (recién fue el primer toque): se la espera un poco, una sola vez.
  if (packsState === 'cargando' && packsIndex && !indexWaited) {
    indexWaited = true;
    await Promise.race([packsIndex, wait(PACKS_WAIT)]);
  }
  if (packsState !== 'listas') return null;
  const i = c.player % packs.length;
  const pack = packs[i];
  const ready = loadPack(i);
  // Su voz bajando y sin esa frase todavía: se la espera un poco, una sola vez por voz.
  if (!pack.done && !pack.files.has(id) && !pack.waited) {
    pack.waited = true;
    await Promise.race([ready, wait(PACKS_WAIT)]);
  }
  const buf = await bufferFor(pack, id);
  return buf && { buf, rate: REUSE_RATE[Math.floor(c.player / packs.length) % REUSE_RATE.length] };
}

/** Un audio armado por el audio del juego. Termina cuando termina de sonar (o lo cortan). */
function playClip(buf: AudioBuffer, rate: number, c: Pedido, turn: number, kind: 'a' | 'p'): Promise<void> {
  const a = ctx!;
  const src = a.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const gain = a.createGain();
  gain.gain.value = c.volume;
  src.connect(gain);
  gain.connect(a.destination);
  const began = Date.now();
  src.start();
  stat.hablo++;
  if (kind === 'a') stat.audio++;
  else stat.preparados++;
  // Lo que tarda el audio del sistema en sacarlo por el parlante también es demora.
  const out = ((a.baseLatency || 0) + (a.outputLatency || 0)) * 1000;
  heardCanto(kind, began - turn + out, began - c.asked + out);
  return new Promise((resolve) => {
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      clearTimeout(t);
      sounding.delete(stop);
      gain.disconnect();
      talked += Date.now() - began;
      resolve();
    };
    const stop = () => {
      try {
        src.stop();
      } catch {
        // ya había terminado
      }
      done();
    };
    // Por si onended no llega (el audio se suspende al ir a segundo plano): se corta (así no suena encima del que
    // sigue) y la cola sigue.
    const t = setTimeout(stop, (buf.duration / rate) * 1000 + 300);
    src.onended = done;
    sounding.add(stop);
  });
}

// --- Voz del dispositivo: lo que se le mandó y todavía no terminó ---

type Said = 'end' | 'error' | 'cut' | 'timeout';
/**
 * La voz del dispositivo encola sola: dice de a uno, en orden, y prepara el que sigue mientras suena el anterior (en
 * el A06 tarda 1–2 s en arrancar cada frase: esperar a que termine una para mandar la otra sumaba esa demora a cada
 * canto). Por eso se le manda sin esperar, como antes de las voces armadas; `device` termina cuando terminó todo lo
 * mandado. Un audio armado espera a `device` (así no se pisan).
 */
let device: Promise<void> = Promise.resolve();
/** Algo de la voz del dispositivo no avisó que terminó: antes de un audio armado, se la corta. */
let deviceStuck = false;
/** Lo que se le mandó a la voz del dispositivo y todavía no terminó, en orden. */
const opened: Tracked[] = [];
/** Cuándo terminó lo último de la voz del dispositivo (la demora del que sigue se cuenta desde ahí). */
let deviceFree = 0;
/** Si en 8 s desde que le toca no terminó (no llegó el aviso), se da por terminado; si ya empezó, a los 4 s. */
const SAY_MS = 8000;
const SPOKEN_MS = 4000;
/** Navegador: si a 1,5 s de que le toca no empezó y no tiene nada para decir, no lo va a decir. */
const QUIET_MS = 1500;

interface Tracked {
  start: () => void;
  end: (r: Said) => void;
  result: Promise<Said>;
  /** Se cumple cuando empieza a sonar (o termina sin haber empezado). */
  started: Promise<void>;
  began: () => number;
}

/** Anota un canto mandado a la voz del dispositivo. `quiet`: si ya se sabe que no lo va a decir. */
function track(c: Pedido, turn: number, quiet?: () => boolean): Tracked {
  const before = device;
  let began = 0;
  let over = false;
  let resolve: (r: Said) => void = () => {};
  const result = new Promise<Said>((r) => (resolve = r));
  let onStart: () => void = () => {};
  const started = new Promise<void>((r) => (onStart = r));
  const timers: ReturnType<typeof setTimeout>[] = [];
  const end = (r: Said) => {
    if (over) return;
    over = true;
    timers.forEach(clearTimeout);
    sounding.delete(cut);
    opened.splice(opened.indexOf(me), 1);
    deviceFree = Date.now();
    lastCanto = deviceFree;
    if (r === 'timeout') {
      stat.sinAviso++;
      // Empezó y no avisó el final: antes de un audio armado, se la corta. No empezó nunca: el motor quedó trabado;
      // se lo vacía y lo que le quedaba se da por cortado (si no, cada uno esperaría sus 8 s).
      if (began) deviceStuck = true;
      else {
        cancelDevice();
        for (const o of [...opened]) o.end('cut');
      }
    }
    resolve(r);
    onStart();
  };
  const cut = () => end('cut');
  // Los tiempos corren desde que le toca (cuando terminó lo anterior), no desde que se mandó.
  void before.then(() => {
    if (over || began) return;
    timers.push(setTimeout(() => end('timeout'), SAY_MS));
    if (quiet) timers.push(setTimeout(() => !began && quiet() && end('timeout'), QUIET_MS));
  });
  const me: Tracked = {
    start: () => {
      if (began || over) return;
      began = Date.now();
      stat.hablo++;
      // Desde que le tocaba: lo pidieron (o salió de la cola) y ya había terminado lo anterior.
      heardCanto('v', began - Math.max(turn, deviceFree), began - c.asked);
      // Dice de a uno: si este empezó, los de antes terminaron (aunque no lo hayan avisado).
      for (const o of opened.slice(0, opened.indexOf(me))) o.end('end');
      timers.forEach(clearTimeout);
      timers.push(setTimeout(() => end('timeout'), SPOKEN_MS));
      onStart();
    },
    end,
    result,
    started,
    began: () => began,
  };
  sounding.add(cut);
  opened.push(me);
  device = Promise.all([before, result]).then(() => undefined);
  return me;
}

function cancelDevice(): void {
  // Si el motor estaba armando una frase, se la vuelve a armar después.
  synthCut?.();
  if (native) nativeTts?.then(({ tts }) => tts.cancel()).catch(() => {});
  else window.speechSynthesis?.cancel();
}

// --- Voz del navegador (Web Speech) ---

let chosen: SpeechSynthesisVoice | null = null;

/** Dice un canto con la voz del navegador (sin esperar a que termine: ver `device`). */
function webSay(c: Pedido, turn: number): void {
  const synth = window.speechSynthesis;
  if (!synth) {
    stat.motor = 'no hay';
    return;
  }
  stat.motor = 'listo';
  const voices = synth.getVoices();
  chosen ??= pickLang(voices, (v) => v.lang) ?? null;
  stat.espanol = String(voices.filter((v) => v.lang.toLowerCase().startsWith('es')).length);
  const u = new SpeechSynthesisUtterance(c.text);
  if (chosen) u.voice = chosen;
  u.lang = chosen?.lang ?? 'es-AR';
  stat.idioma = u.lang;
  if (chosen) stat.voz = `${chosen.name.slice(0, 32)} (${chosen.localService ? 'local' : 'red'})`;
  u.rate = 1.05;
  u.pitch = PITCH[c.player % PITCH.length];
  u.volume = c.volume;
  // Safari no dice (ni avisa nada) un canto que no sale de un toque: si no empezó y no le queda nada, no lo va a decir.
  const h = track(c, turn, () => !synth.speaking && !synth.pending);
  u.onstart = h.start;
  u.onend = () => h.end('end');
  u.onerror = (e) => {
    // Cortarla a propósito (silenciar, salir) no es una falla.
    if (e.error !== 'interrupted' && e.error !== 'canceled') failed(e.error);
    h.end('error');
  };
  synth.speak(u);
}

/**
 * iPhone: Safari deja hablar a la voz del navegador sin un toque solo si ya habló una vez desde un toque. Con los
 * toques (manager.ts, en el mismo pointerdown/pointerup) se le hace decir algo mudo, hasta que de verdad lo dice
 * (si Safari no tomó ese toque, no avisa nada: se prueba con otro, como mucho uno cada 2 s).
 */
let touched = false;
let touchedAt = -Infinity;
export function touchVoice(): void {
  if (native || touched || typeof window === 'undefined' || !window.speechSynthesis) return;
  if (Date.now() - touchedAt < 2000) return;
  touchedAt = Date.now();
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  u.onstart = u.onend = () => void (touched = true);
  window.speechSynthesis.speak(u);
}

// --- Voz del sistema en la app (Android/iOS) ---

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

/** La voz elegida por id: una local si hay (las de red tardan y sin internet no andan). null = la del idioma. */
let nativeVoice: string | null = null;

type Heard = 'start' | 'end' | 'error' | 'cut';
/**
 * Quién espera noticias de cada pedido al motor (por id: speak se cumple al encolar; el comienzo,
 * el final y los errores llegan por evento). Lo que llega antes de saber el id queda guardado un rato.
 */
const waiting = new Map<string, (h: Heard) => void>();
const early = new Map<string, Heard[]>();

function heard(h: Heard, id: string | undefined): void {
  if (!id) return;
  const f = waiting.get(id);
  if (f) return f(h);
  early.set(id, [...(early.get(id) ?? []), h]);
  if (early.size > 20) early.delete(early.keys().next().value as string);
}

/** Los avisos del motor para ese pedido (también los que llegaron antes de saber el id). */
function listen(id: string, h: Tracked): void {
  const f = (x: Heard) => (x === 'start' ? h.start() : h.end(x));
  waiting.set(id, f);
  void h.result.then(() => waiting.delete(id));
  for (const x of early.get(id) ?? []) f(x);
  early.delete(id);
}

function loadNative(): Promise<{ tts: NativeTts }> {
  nativeTts ??= import('@capgo/capacitor-speech-synthesis').then((m) => {
    const tts = m.SpeechSynthesis;
    tts.addListener('start', (e) => heard('start', e.utteranceId)).catch(failed);
    tts.addListener('end', (e) => heard('end', e.utteranceId)).catch(failed);
    // Los errores del motor llegan por evento, no por la promesa de speak (que se cumple al encolar).
    tts.addListener('error', (e) => {
      // Cortarla a propósito no es una falla (el plugin de iOS lo avisa como error: "Speech was cancelled").
      const msg = String(e.error ?? '');
      if (!/cancel|interrupt/i.test(msg)) failed(msg);
      heard('error', e.utteranceId);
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
 * La voz, por id: entre las del idioma elegido, una local (la de red necesita internet y tarda más); de esas, la que
 * Google llama "<idioma>-language" (es la de siempre de ese idioma), si no la primera. Sin lista: la del idioma.
 */
async function chooseVoice(tts: NativeTts, lang: string): Promise<void> {
  const none = { voices: [] as Awaited<ReturnType<NativeTts['getVoices']>>['voices'] };
  const { voices } = await tts.getVoices().catch(() => none);
  const same = voices.filter((v) => v.language.replace('_', '-').toLowerCase() === lang.toLowerCase());
  const local = same.filter((v) => !v.isNetworkConnectionRequired).sort((a, b) => a.id.localeCompare(b.id));
  const pick = local.find((v) => /-language$/i.test(v.id)) ?? local[0] ?? same[0];
  nativeVoice = pick?.id ?? null;
  stat.voz = pick ? `${pick.id.slice(0, 32)} (${pick.isNetworkConnectionRequired ? 'red' : 'local'})` : 'la del idioma';
}

/** Si el motor no acepta la voz elegida, se vuelve a la del idioma (como antes). */
function voiceFailed(): void {
  if (!nativeVoice) return;
  nativeVoice = null;
  stat.voz += ' falló; la del idioma';
}

const voiceOpts = () => (nativeVoice ? { voiceId: nativeVoice } : { language: nativeLang ?? 'es' });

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
    // Sin español instalado se intenta igual con "es": el sistema habla con la voz que tenga (mejor que nada).
    stat.idioma = nativeLang ?? 'es (no instalado)';
    if (nativeLang) await chooseVoice(tts, nativeLang);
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


// --- Cantos preparados en el celular (app, mientras falten voces armadas) ---

/**
 * La voz del sistema tarda en arrancar cada frase (Galaxy A06 con 45db8f8: "Sigue llegando super tarde"; reporte:
 * demora 1ª 2278 ms). Mientras no haya voces armadas completas, la app arma de antemano las 33 frases con esa misma
 * voz (synthesizeToFile, en dos tonos: uno por equipo, y los compañeros a otra velocidad, como las armadas) y las hace
 * sonar por el audio del juego, al instante. Se guardan en Cache Storage: la próxima vez que se abre la app ya están.
 * Si cambia la voz del sistema, se arman de nuevo (y lo de la voz vieja se borra). Arranca al abrir la app con la voz
 * prendida (no hace falta tocar), de a una frase, con la cola libre: un canto en vivo pasa adelante.
 *
 * Del plugin (Android, SpeechSynthesisPlugin.java): synthesizeToFile se cumple al encolar (el archivo está cuando
 * llega su 'end'); el archivo es files/android-file-N.wav con N desde 0 en cada arranque (se lee enseguida y se guarda
 * aparte); voz y tono se fijan en cada pedido, como en speak.
 */
const PREP_PITCH = [PITCH[0], PITCH[1]];
const PREP_CACHE = 'trucardo-voz';
/** Cuánto puede tardar en armarse una frase antes de dejarla. */
const SYNTH_MS = 15_000;
/** Se empieza un rato después de abrir (que arranque la app primero) y se retoma un rato después del último canto. */
const PREP_START = 5000;
const PREP_GAP = 3000;
/** Cuánto puede tardar en leerse del guardado una frase preparada. */
const READ_MS = 500;
/** Solo Android: en iOS el plugin arma .caf y no avisa el final de cada archivo. */
const prepHere = () => native && Capacitor.getPlatform() === 'android';
/**
 * `${tono}/${id}` → dónde quedó guardado el WAV que armó el motor (se lee al usarlo: 66 frases son ~3,5 MB, que no
 * quedan en memoria); el WAV mismo si no se pudo guardar.
 */
const prepared = new Map<string, string | ArrayBuffer>();
let prepTotal = PREP_PITCH.length * CANTOS.length;
let prepStore: Cache | null = null;
let prepState = 'sin empezar';
/** Lo que dio la frase testigo en este arranque (igual, distinta una vez, voz nueva, no se pudo). */
let testigo = '';
let prepOn = false;
let prepRunning = false;
let prepWake: (() => void) | null = null;
/** Cuándo se pidió o terminó el último canto (la preparación espera PREP_GAP). */
let lastCanto = -Infinity;
/** La frase que el motor está armando: cómo soltarla (un canto en vivo pasa adelante, o se silenció). */
let synthCut: (() => void) | null = null;

function prepReport(): string {
  if (prepState === 'no hace falta') return prepState;
  const mem = [...prepared.values()].some((x) => typeof x !== 'string') ? ' (en memoria)' : '';
  return `${prepState} ${prepared.size}/${prepTotal}${mem}${testigo ? `, testigo ${testigo}` : ''}`;
}

/** En la app: preparar los cantos (con la voz prendida, desde que se abre; manager.ts) o pausar. */
export function preparePhrases(on: boolean): void {
  if (!prepHere()) return;
  prepOn = on;
  if (!on) return;
  prepWake?.();
  // Una vez por sesión (apply llega con cada cambio de Ajustes); si el motor no arrancaba, se reintenta.
  if (!prepRunning && (prepState === 'sin empezar' || prepState === 'sin motor')) void runPrep().catch((e: unknown) => {
    prepState = 'falló';
    failed(e);
  });
}

async function openStore(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  return caches.open(PREP_CACHE).catch(() => null);
}

/** Espera a que no haya cantos en camino ni recientes: la preparación no se mete delante de un canto. */
async function idle(): Promise<void> {
  while (busy || queue.length || opened.length || Date.now() - lastCanto < PREP_GAP) await wait(250);
}

/** Las frases que les faltan a las voces armadas que se usan primero (sin voces, todas). */
function missingCantos(): typeof CANTOS {
  if (voicePacks() === 'no') return CANTOS;
  const first = packs.slice(0, FIRST);
  return CANTOS.filter((c) => first.some((p) => !p.files.has(c.id)));
}

/** Dónde se guarda una frase: con la voz con que se arma (otra voz u otro texto = otra clave). */
const prepKey = (pitch: number, c: (typeof CANTOS)[number]) =>
  `/__voz/1/${encodeURIComponent(nativeVoice ?? nativeLang ?? 'es')}/${pitch}/${c.id}-${encodeURIComponent(c.text)}.wav`;

async function runPrep(): Promise<void> {
  prepRunning = true;
  try {
    await voicePacksLoaded();
    const need = missingCantos();
    if (!need.length) {
      prepState = 'no hace falta';
      // Lo armado antes de que llegaran las voces ya no sirve.
      if (typeof caches !== 'undefined') await caches.delete(PREP_CACHE).catch(() => false);
      return;
    }
    prepTotal = need.length * PREP_PITCH.length;
    const store = await openStore();
    prepStore = store;
    const have = new Set(store ? (await store.keys()).map((r) => new URL(r.url, 'https://localhost').pathname) : []);
    // Lo guardado la última vez suena desde ya, sin esperar al motor (es la voz con que se armó; abajo se revisa).
    for (const c of need) {
      for (const [v, pitch] of PREP_PITCH.entries()) {
        const tail = `/${pitch}/${c.id}-${encodeURIComponent(c.text)}.wav`;
        const saved = [...have].find((k) => k.startsWith('/__voz/1/') && k.endsWith(tail));
        if (saved) prepared.set(`${v}/${c.id}`, saved);
      }
    }
    if (prepared.size) prepState = prepared.size === prepTotal ? 'listos' : 'armando';
    // El motor, un rato después de abrir: que arranque la app primero.
    await wait(PREP_START);
    const { tts, ready } = await prepareNative();
    if (!ready) {
      // Se vuelve a intentar con el próximo preparePhrases (lo guardado sigue sonando).
      prepState = 'sin motor';
      return;
    }
    // Lo guardado con otra voz (otro id) no sirve: esas se arman de nuevo.
    for (const c of need) {
      for (const [v, pitch] of PREP_PITCH.entries()) {
        const name = `${v}/${c.id}`;
        const at = prepared.get(name);
        if (typeof at === 'string' && at !== prepKey(pitch, c)) prepared.delete(name);
      }
    }
    const w = store ? await witness(tts, store, have, need[0]) : null;
    testigo = w?.result ?? '';
    const fresh = w?.result === 'voz nueva';
    if (fresh && store) {
      // Misma voz por id y otra voz de verdad: lo guardado no sirve (la testigo nueva, sí).
      prepared.clear();
      for (const k of have) await store.delete(k).catch(() => false);
      have.clear();
      if (w.bytes && (await store.put(w.bytes.key, wav(w.bytes.bytes)).then(() => true, () => false))) have.add(w.bytes.key);
    }
    const keep = new Set<string>();
    let fails = 0;
    for (const c of need) {
      for (const [v, pitch] of PREP_PITCH.entries()) {
        const name = `${v}/${c.id}`;
        const key = prepKey(pitch, c);
        keep.add(key);
        if (prepared.get(name) === key) continue;
        if (have.has(key)) {
          prepared.set(name, key);
          continue;
        }
        if (!prepState.startsWith('falló')) prepState = fresh ? 'armando (voz nueva)' : 'armando';
        const r = await synthWhenFree(tts, c, pitch);
        if (!r) {
          // 3 seguidas: el motor no arma archivos; queda la voz en vivo.
          if (++fails < 3) continue;
          if (!prepState.startsWith('falló')) prepState = 'falló';
          return;
        }
        fails = 0;
        if (prepState.startsWith('falló')) prepState = fresh ? 'armando (voz nueva)' : 'armando';
        keep.add(r.key);
        const saved = await store?.put(r.key, wav(r.bytes)).then(
          () => true,
          () => false,
        );
        prepared.set(name, saved ? r.key : r.bytes);
      }
    }
    prepState = fresh ? 'listos (voz nueva)' : 'listos';
    // Lo guardado con otra voz (o de otra versión) no sirve más.
    for (const k of have) if (!keep.has(k)) await store?.delete(k).catch(() => false);
  } finally {
    prepRunning = false;
  }
}

const wav = (b: ArrayBuffer) => new Response(b, { headers: { 'content-type': 'audio/wav' } });

/**
 * Si la voz del sistema cambió sin cambiar de id (en Google, "es-US-language" es la voz que se eligió en los ajustes
 * de Android): se vuelve a armar la primera frase y se la compara con la guardada. Distinto largo dos veces seguidas
 * = otra voz (una sola vez distinto puede ser el motor, que no arma siempre igual). Queda en el reporte.
 */
async function witness(
  tts: NativeTts,
  store: Cache,
  have: Set<string>,
  c: (typeof CANTOS)[number],
): Promise<{ result: string; bytes?: { bytes: ArrayBuffer; key: string } } | null> {
  const key = prepKey(PREP_PITCH[0], c);
  if (!have.has(key)) return null;
  const old = await store.match(key).then((r) => r?.arrayBuffer()).catch(() => undefined);
  if (!old) return null;
  const a = await synthWhenFree(tts, c, PREP_PITCH[0]);
  if (!a) return { result: 'no se pudo' };
  if (a.bytes.byteLength === old.byteLength) return { result: 'igual' };
  const b = await synthWhenFree(tts, c, PREP_PITCH[0]);
  if (!b) return { result: 'no se pudo' };
  return b.bytes.byteLength === a.bytes.byteLength ? { result: 'voz nueva', bytes: b } : { result: 'distinta una vez' };
}

/** Arma una frase cuando no hay cantos (si un canto la suelta, de nuevo). null = no se pudo. */
async function synthWhenFree(tts: NativeTts, c: (typeof CANTOS)[number], pitch: number): Promise<{ bytes: ArrayBuffer; key: string } | null> {
  for (;;) {
    while (!prepOn) await new Promise<void>((r) => (prepWake = r));
    await idle();
    if (!prepOn) continue;
    // La clave con la voz de ahora (un canto en vivo pudo cambiarla mientras se esperaba).
    const key = prepKey(pitch, c);
    const r = await synthOne(tts, c.text, pitch).catch((e: unknown) => {
      prepState = `falló (${(e instanceof Error ? e.message : String(e)).slice(0, 40)})`;
      return null;
    });
    if (r !== 'cut') return r && { bytes: r, key };
  }
}

/** Arma una frase en un archivo y la lee. 'cut' = la soltamos; null = no se pudo. */
async function synthOne(tts: NativeTts, text: string, pitch: number): Promise<ArrayBuffer | 'cut' | null> {
  // Se puede soltar ya mientras se encola (el canto cancela el motor después, y el pedido llega antes: va en orden).
  let finish: ((x: Said) => void) | null = null;
  let cutEarly = false;
  const cut = () => (finish ? finish('cut') : (cutEarly = true));
  synthCut = cut;
  const asked = tts.synthesizeToFile({ text, ...voiceOpts(), pitch, rate: 1.0 });
  const { utteranceId, filePath } = await asked
    .catch((e: unknown) => {
      cutEarly = true;
      throw e;
    })
    .finally(() => {
      if (cutEarly && synthCut === cut) synthCut = null;
    });
  if (cutEarly) return 'cut';
  const r = await new Promise<Said>((resolve) => {
    const t = setTimeout(() => done('timeout'), SYNTH_MS);
    const done = (x: Said) => {
      clearTimeout(t);
      waiting.delete(utteranceId);
      if (synthCut === cut) synthCut = null;
      resolve(x);
    };
    finish = done;
    const f = (h: Heard) => {
      // Si arrancó, la voz elegida anda (igual que con un canto): los cantos en vivo ya no la esperan.
      if (h === 'start') voiceOk ||= !!nativeVoice;
      else done(h);
    };
    waiting.set(utteranceId, f);
    for (const x of early.get(utteranceId) ?? []) f(x);
    early.delete(utteranceId);
  });
  if (r === 'cut') return 'cut';
  if (r !== 'end') {
    // Un error al armar no cambia la voz en vivo (puede ser del archivo): si la voz no anda, lo ve el primer canto.
    // Trabado: se vacía el motor (si no tiene cantos).
    if (r === 'timeout' && !opened.length) void tts.cancel().catch(() => {});
    return null;
  }
  // El nombre del archivo se repite entre arranques: sin caché.
  const res = await fetch(Capacitor.convertFileSrc(filePath), { cache: 'no-store' }).catch(() => null);
  const bytes = res?.ok ? await res.arrayBuffer() : null;
  return bytes && bytes.byteLength > 44 ? bytes : null;
}

/** El canto preparado para ese jugador, si está: tono por equipo, y los compañeros a otra velocidad. */
async function preparedFor(c: Pedido): Promise<{ buf: AudioBuffer; rate: number } | null> {
  const id = cantoId(c.text);
  if (!prepHere() || !id || !ctx || ctx.state !== 'running') return null;
  const n = PREP_PITCH.length;
  const name = `${c.player % n}/${id}`;
  const at = prepared.get(name);
  if (!at) return null;
  const read = async () => {
    if (typeof at !== 'string') return at;
    // Con tope: si el guardado no contesta, el canto sale en vivo (la cola no queda esperando).
    const bytes = await Promise.race([
      prepStore?.match(at).then((r) => r?.arrayBuffer()).catch(() => undefined),
      wait(READ_MS).then(() => 'tarde' as const),
    ]);
    if (bytes === 'tarde') return undefined;
    // Lo borró el sistema (poco espacio): la próxima vez que se abra la app se arma de nuevo.
    if (!bytes) prepared.delete(name);
    return bytes;
  };
  const buf = await decodeCached(`preparado-${typeof at === 'string' ? at : name}`, read, () => {
    prepared.delete(name);
    if (typeof at === 'string') void prepStore?.delete(at).catch(() => false);
  });
  return buf && { buf, rate: REUSE_RATE[Math.floor(c.player / n) % REUSE_RATE.length] };
}


// --- La cola: un canto por vez, en orden ---

interface Pedido {
  text: string;
  player: number;
  volume: number;
  asked: number;
  /** talked cuando se pidió: lo que sonaron los de antes no cuenta como espera. */
  talked: number;
}
const queue: Pedido[] = [];
let busy = false;
/** ms que la cola estuvo parada por cantos sonando (audios armados, o esperando a que termine la voz del dispositivo). */
let talked = 0;
/** stopSpeaking lo sube: lo que estaba en camino se descarta. */
let stops = 0;
/** Cómo cortar lo que está sonando. */
const sounding = new Set<() => void>();

/**
 * Un canto que esperó su propia preparación más que esto (arrancar el motor, bajar las voces; no cuenta lo que sonaron
 * los de antes) ya no viene al caso: no se dice.
 */
const LATE_MS = 2500;
const late = (c: Pedido) => Date.now() - c.asked - (talked - c.talked) > LATE_MS;

async function pump(): Promise<void> {
  busy = true;
  try {
    for (let c = queue.shift(); c; c = queue.shift()) await sayOne(c).catch(failed);
  } finally {
    busy = false;
    lastCanto = Date.now();
  }
}

async function sayOne(c: Pedido): Promise<void> {
  const mine = stops;
  if (late(c)) {
    stat.tarde++;
    return;
  }
  const turn = Date.now();
  // Voz armada; si no, preparada en el celular; si no, la voz en vivo.
  const pack = await clipFor(c);
  const clip = pack ?? (await preparedFor(c));
  if (stops !== mine) return;
  if (clip) {
    // Lo que todavía dice la voz del dispositivo, primero (así no se pisan).
    const t0 = Date.now();
    await device;
    talked += Date.now() - t0;
    if (stops !== mine) return;
    if (deviceStuck) {
      deviceStuck = false;
      cancelDevice();
    }
    if (late(c)) {
      stat.tarde++;
      return;
    }
    return playClip(clip.buf, clip.rate, c, Math.max(turn, deviceFree), pack ? 'a' : 'p');
  }
  if (late(c)) {
    stat.tarde++;
    return;
  }
  if (native) return nativeSay(c, turn, mine);
  webSay(c, turn);
}

/** La voz elegida ya habló: desde ahí, los cantos se le mandan sin esperar (los encola el motor). */
let voiceOk = false;

/** Dice un canto con el motor del sistema (app). No espera a que termine (ver `device`), salvo para probar la voz. */
async function nativeSay(c: Pedido, turn: number, mine: number): Promise<void> {
  const { tts, ready } = await prepareNative();
  if (stops !== mine) return;
  if (!ready) throw new Error('el motor de voz no arranca');
  if (late(c)) {
    stat.tarde++;
    return;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    // Si el motor está armando una frase, se la suelta: el canto va primero. (Con cantos en el motor no arma nada:
    // idle; lo de `opened` es por las dudas, para no cortar un canto.)
    if (synthCut && !opened.length) {
      synthCut();
      await tts.cancel().catch(() => {});
      if (stops !== mine) return;
    }
    // Una voz elegida que todavía no habló: se espera a ver si anda (si no, la del idioma, como antes).
    const trying = !!nativeVoice && !voiceOk;
    const sent = Date.now();
    const h = track(c, turn);
    let utteranceId: string;
    try {
      ({ utteranceId } = await tts.speak({
        text: c.text,
        ...voiceOpts(),
        rate: 1.0,
        pitch: PITCH[c.player % PITCH.length],
        volume: c.volume,
        queueStrategy: 'Add',
      }));
    } catch (e) {
      h.end('error');
      throw e;
    }
    listen(utteranceId, h);
    if (!trying) return;
    // Hasta que empiece (si anda, el resto ya se le manda sin esperar) o termine sin haber empezado.
    await h.started;
    talked += Date.now() - sent;
    if (h.began()) {
      voiceOk = true;
      return;
    }
    const r = await h.result;
    if (r === 'end') voiceOk = true;
    if (stops !== mine || r === 'cut' || r === 'end') return;
    // La voz elegida no anda: la del idioma. Si dio error, se repite el canto; si no avisó nada en 8 s, ya pasó.
    voiceFailed();
    if (r === 'timeout') return;
  }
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
 * Deja la voz lista antes del primer canto (se llama con el primer toque y la voz prendida): baja las voces armadas
 * y, por si falta alguna frase, en la app arranca el motor y elige el idioma; en el navegador pide la lista de voces,
 * que llega tarde la primera vez.
 */
export function warmVoice(): void {
  void loadPacks();
  if (native) {
    prepareNative().catch(failed);
    preparePhrases(true);
  }
  else window.speechSynthesis?.getVoices();
}

export function speak(text: string, player: number, volume: number): void {
  stat.pedidos++;
  queue.push({ text, player, volume, asked: Date.now(), talked });
  if (!busy) void pump();
}

/** Silenciar o apagar la voz: corta lo que suena, lo que se le mandó a la voz del dispositivo y lo que esperaba turno. */
export function stopSpeaking(): void {
  stops++;
  queue.length = 0;
  for (const stop of [...sounding]) stop();
  deviceStuck = false;
  cancelDevice();
}
