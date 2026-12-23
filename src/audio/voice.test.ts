import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Motor de voz del sistema falso (el plugin de la app), como el de Android: arranca solo al abrir (tarda `readyAt` ms),
 * cada initialize() crea otro motor, getLanguages lista los idiomas de las voces e isLanguageAvailable mira solo el
 * idioma (es-AR "está" si hay cualquier español bajado). Habla en una sola cola, como el de verdad: cada frase tarda
 * `latency` ms en empezar y `length` ms en decirse; cancel() la vacía (sin avisar 'end').
 */
const tts = vi.hoisted(() => {
  type Job = { id: string; text: string; language?: string; voiceId?: string; pitch?: number; file?: string; timers: ReturnType<typeof setTimeout>[] };
  const state = {
    native: true,
    readyAt: 0,
    /** ms que tarda en arrancar después de initialize() (Infinity = no arranca nunca). */
    initDelay: 500,
    listed: [] as string[],
    installed: [] as string[],
    voices: [] as { id: string; name: string; language: string; isNetworkConnectionRequired?: boolean }[],
    latency: 0,
    length: 0,
    spoken: [] as { text: string; language?: string; voiceId?: string; pitch?: number; at: number }[],
    /** Si el motor arma archivos (synthesizeToFile); los archivos armados, por ruta ("tono|texto"). */
    files: false,
    platform: 'android',
    bridge: 0,
    /** Archivos: `variant` va adelante del contenido (otra voz con el mismo id); `fileError`/`fileHang` = arma mal o nunca. */
    variant: '' as string | (() => string),
    fileError: false,
    fileHang: false,
    /** Contenido fijo para un texto (p. ej. 'ROTO'). */
    fileBody: {} as Record<string, string>,
    disk: {} as Record<string, string>,
    synth: [] as { text: string; pitch?: number; voiceId?: string; language?: string; at: number }[],
    listeners: {} as Record<string, (e: { utteranceId?: string; error?: string }) => void>,
    inits: 0,
    n: 0,
    jobs: [] as Job[],
    cancels: 0,
  };
  /** La cola del motor: una frase por vez. */
  const next = () => {
    const j = state.jobs[0];
    if (!j || j.timers.length) return;
    j.timers.push(
      setTimeout(() => {
        state.listeners.start?.({ utteranceId: j.id });
        if (!j.file) state.spoken.push({ text: j.text, language: j.language, voiceId: j.voiceId, pitch: j.pitch, at: Date.now() });
      }, state.latency),
      setTimeout(() => {
        if (j.file && state.fileHang) return;
        if (j.file && state.fileError) {
          state.jobs.shift();
          state.listeners.error?.({ utteranceId: j.id, error: 'Output error' });
          next();
          return;
        }
        state.jobs.shift();
        if (j.file) {
          const variant = typeof state.variant === 'function' ? state.variant() : state.variant;
          state.disk[j.file] = state.fileBody[j.text] ?? `${variant}${j.pitch}|${j.text}`;
          state.synth.push({ text: j.text, pitch: j.pitch, voiceId: j.voiceId, language: j.language, at: Date.now() });
        }
        state.listeners.end?.({ utteranceId: j.id });
        next();
      }, state.latency + state.length),
    );
  };
  const api = {
    isAvailable: async () => ({ isAvailable: Date.now() >= state.readyAt }),
    initialize: async () => {
      state.inits++;
      if (Date.now() < state.readyAt) state.readyAt = Date.now() + state.initDelay;
    },
    getLanguages: async () => ({ languages: Date.now() >= state.readyAt ? state.listed : [] }),
    isLanguageAvailable: async ({ language }: { language: string }) => ({
      isAvailable: state.installed.some((l) => l.split('-')[0] === language.split('-')[0]),
    }),
    getVoices: async () => ({ voices: Date.now() >= state.readyAt ? state.voices : [] }),
    synthesizeToFile: async (o: { text: string; language?: string; voiceId?: string; pitch?: number }) => {
      if (!state.files) throw new Error('"synthesizeToFile" is not implemented on web');
      if (Date.now() < state.readyAt) throw new Error('Text-to-Speech engine not initialized');
      const id = `android-file-${state.n++}`;
      // Como el plugin: el nombre sale de un contador que arranca de 0 en cada arranque.
      const file = `/data/files/${id}.wav`;
      state.jobs.push({ ...o, id, file, timers: [] });
      next();
      // Lo que tarda en volver la respuesta del puente (el pedido ya está en el motor).
      if (state.bridge) await new Promise((r) => setTimeout(r, state.bridge));
      return { utteranceId: id, filePath: file };
    },
    speak: async (o: { text: string; language?: string; voiceId?: string; pitch?: number }) => {
      if (Date.now() < state.readyAt) throw new Error('Text-to-Speech engine not initialized');
      const id = `android-utterance-${state.n++}`;
      state.jobs.push({ ...o, id, timers: [] });
      next();
      return { utteranceId: id };
    },
    cancel: async () => {
      state.cancels++;
      for (const j of state.jobs) j.timers.forEach(clearTimeout);
      state.jobs = [];
    },
    addListener: async (name: string, f: (e: { utteranceId?: string; error?: string }) => void) => {
      state.listeners[name] = f;
      return { remove: async () => {} };
    },
  };
  return { state, api };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => tts.state.native,
    getPlatform: () => tts.state.platform,
    convertFileSrc: (p: string) => `https://localhost/_capacitor_file_${p}`,
  },
}));
// El plugin como lo arma Capacitor de verdad: un Proxy que responde a CUALQUIER propiedad, también a `then`. Si una
// promesa se cumple con el plugin suelto, lo toma por "thenable" y no se cumple nunca (22/12/2026: así la voz no
// sonaba en la app, ni en la 0.2.0 ni antes). Con un objeto común como plugin falso, eso no se veía.
vi.mock('@capgo/capacitor-speech-synthesis', async () => {
  const { registerPlugin } = await vi.importActual<typeof import('@capacitor/core')>('@capacitor/core');
  return { SpeechSynthesis: registerPlugin('SpeechSynthesisFalso', { web: tts.api }) };
});

async function load() {
  vi.resetModules();
  // El plugin (y Capacitor de verdad) se cargan antes: su import tarda en tiempo real, no en el del reloj falso.
  await import('@capgo/capacitor-speech-synthesis');
  return import('./voice');
}
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/**
 * Las voces armadas falsas (public/voces): `dirs` en voces.json; cada voz con todas las frases salvo `missing`; el
 * "archivo" es el texto "voz:id" ("ROTO" no se puede decodificar). `slow` = ms que tarda cada pedido.
 */
async function fakeVoces(
  dirs: string[],
  opts: {
    missing?: Record<string, string[]>;
    broken?: string[];
    slow?: number;
    frases?: Record<string, unknown>;
    /** voces.json no responde. */
    down?: boolean;
    /** "voz/archivo" que vuelven como la página del juego (HTML con 200, como Pages con lo que no está). */
    html?: string[];
    /** "voz/archivo" que no terminan nunca de bajar (solo se cortan si se los aborta). */
    hang?: string[];
  } = {},
) {
  const { CANTOS } = await import('./cantos');
  const fetched: string[] = [];
  const webviewCache = new Map<string, string>();
  vi.stubGlobal('fetch', async (url: string, init?: { signal?: AbortSignal; cache?: string }) => {
    fetched.push(url);
    if (url.includes('/_capacitor_file_/')) {
      // Como la caché HTTP de la WebView: sin no-store, el mismo nombre devuelve lo viejo.
      const disk = tts.state.disk[url.slice(url.indexOf('/_capacitor_file_') + '/_capacitor_file_'.length)];
      const body = init?.cache === 'no-store' ? disk : (webviewCache.get(url) ?? disk);
      if (body !== undefined) webviewCache.set(url, body);
      // Como un WAV: más que la cabecera (44 bytes); el falso decodificador saca el relleno.
      if (body === undefined) return { ok: false, status: 404 };
      return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(body + '#'.repeat(60)).buffer };
    }
    if (opts.slow) await new Promise((r) => setTimeout(r, opts.slow));
    const path = url.slice(url.indexOf('voces/') + 'voces/'.length);
    if (opts.hang?.includes(path))
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abortado'))));
    if (opts.html?.includes(path))
      return { ok: true, status: 200, headers: new Map([['content-type', 'text/html']]), arrayBuffer: async () => new TextEncoder().encode('<!doctype html>').buffer };
    const json = (body: unknown) => ({ ok: true, status: 200, headers: new Map([['content-type', 'application/json']]), json: async () => body });
    if (path === 'voces.json') {
      if (opts.down) throw new TypeError('Failed to fetch');
      return json({ voces: dirs });
    }
    const [dir, file] = path.split('/');
    if (!dirs.includes(dir)) return { ok: false, status: 404 };
    const ids = CANTOS.map((c) => c.id).filter((id) => !opts.missing?.[dir]?.includes(id));
    if (file === 'voz.json') return json({ nombre: dir, frases: opts.frases ?? Object.fromEntries(ids.map((id) => [id, `${id}.mp3`])) });
    const id = file.replace(/\.mp3$/, '');
    if (!ids.includes(id)) return { ok: false, status: 404 };
    const body = opts.broken?.includes(`${dir}:${id}`) ? 'ROTO' : `${dir}:${id}`;
    return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
  });
  return fetched;
}

/**
 * El audio del juego falso (Web Audio): cada "archivo" dura 500 ms; anota qué suena, cuándo, a qué velocidad y si lo
 * cortaron. Termina solo a los 500 ms / velocidad.
 */
function fakeAudio(opts: { decodeMs?: number; noEnd?: boolean } = {}) {
  const played: { text: string; at: number; rate: number; volume: number; stopped: boolean }[] = [];
  const ctx = {
    state: 'running',
    baseLatency: 0.01,
    outputLatency: 0.02,
    destination: {},
    decodeAudioData: async (b: ArrayBuffer) => {
      if (opts.decodeMs) await new Promise((r) => setTimeout(r, opts.decodeMs));
      const text = new TextDecoder().decode(b).replace(/#+$/, '');
      if (text === 'ROTO') throw new Error('EncodingError');
      return { duration: 0.5, text };
    },
    createGain: () => ({ gain: { value: 1 }, connect: () => {}, disconnect: () => {} }),
    createBufferSource: () => {
      let gain: { gain: { value: number } } | null = null;
      const src = {
        buffer: null as null | { duration: number; text: string },
        playbackRate: { value: 1 },
        onended: null as null | (() => void),
        connect: (g: { gain: { value: number } }) => void (gain = g),
        start: () => {
          const p = { text: src.buffer!.text, at: Date.now(), rate: src.playbackRate.value, volume: gain!.gain.value, stopped: false };
          played.push(p);
          src.stop = () => void (p.stopped = true);
          if (!opts.noEnd) setTimeout(() => src.onended?.(), (src.buffer!.duration * 1000) / src.playbackRate.value);
        },
        stop: () => {},
      };
      return src;
    },
  };
  return { ctx: ctx as unknown as AudioContext, played };
}

/** Cache Storage falso (lo de la app que queda entre arranques). */
function fakeCaches(store = new Map<string, ArrayBuffer>(), opts: { putFails?: boolean; matchHang?: boolean } = {}) {
  const cache = {
    match: async (k: string) => {
      if (opts.matchHang) await new Promise(() => {});
      return store.has(k) ? { arrayBuffer: async () => store.get(k)!.slice(0) } : undefined;
    },
    put: async (k: string, r: Response) => {
      if (opts.putFails) throw new Error('QuotaExceededError');
      store.set(k, await r.arrayBuffer());
    },
    keys: async () => [...store.keys()].map((k) => ({ url: `https://localhost${k}` })),
    delete: async (req: string | { url: string }) =>
      store.delete(typeof req === 'string' ? req : new URL(req.url).pathname),
  };
  vi.stubGlobal('caches', { open: async () => cache, delete: async () => (store.clear(), true) });
  return store;
}

/** Carga voice.ts con voces armadas y audio, y hace el "primer toque". */
async function withVoces(dirs: string[], opts?: Parameters<typeof fakeVoces>[1], audio?: Parameters<typeof fakeAudio>[0]) {
  const fetched = await fakeVoces(dirs, opts);
  const v = await load();
  const a = fakeAudio(audio);
  v.setVoiceOutput(a.ctx);
  v.warmVoice();
  return { v, a, fetched };
}

describe('voz', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    Object.assign(tts.state, {
      native: true,
      readyAt: 0,
      initDelay: 500,
      spoken: [],
      listeners: {},
      inits: 0,
      latency: 0,
      length: 0,
      n: 0,
      jobs: [],
      cancels: 0,
      voices: [],
      files: false,
      platform: 'android',
      bridge: 0,
      variant: '',
      fileError: false,
      fileHang: false,
      fileBody: {},
      disk: {},
      synth: [],
    });
    tts.state.listed = ['es-US', 'es-ES', 'en-US'];
    tts.state.installed = ['es-US', 'en-US'];
    vi.stubGlobal('navigator', { language: 'es-US' });
    // Sin voces armadas (como hoy en public/voces/voces.json), salvo que la prueba diga otra cosa.
    await fakeVoces([]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // --- La voz del sistema (app), que queda para lo que no tenga audio armado ---

  it('Galaxy A06 en es-US: habla en es-US y el reporte lo dice (con el Proxy de Capacitor: antes, "motor sin usar")', async () => {
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken).toEqual([expect.objectContaining({ text: '¡Truco!', language: 'es-US' })]);
    expect(v.voiceReport()).toBe(
      'app; audios sin cargar; preparados sin empezar 0/66; motor listo; idioma es-US (español: es-ES,es-US); voz la del idioma; pedidos 1, empezó 1; cantos v0',
    );
  });

  it('celular en es-AR sin voz es-AR en la lista: la misma que antes (es-419, es-US… en ese orden)', async () => {
    vi.stubGlobal('navigator', { language: 'es-AR' });
    tts.state.listed = ['es-ES', 'es-US', 'es-MX'];
    const v = await load();
    v.speak('¡Quiero!', 0, 0.7);
    await run(100);
    expect(tts.state.spoken[0].language).toBe('es-US');
  });

  it('celular en es-AR con es-AR en la lista: es-AR', async () => {
    vi.stubGlobal('navigator', { language: 'es-AR' });
    tts.state.listed = ['es-AR', 'es-ES', 'es-US'];
    const v = await load();
    v.speak('¡Quiero!', 0, 0.7);
    await run(100);
    expect(tts.state.spoken[0].language).toBe('es-AR');
  });

  it('el motor tarda 2 s en arrancar y el primer toque es un canto: no se le pide arrancar de nuevo y se dice', async () => {
    tts.state.readyAt = 2000;
    const v = await load();
    v.warmVoice();
    v.speak('¡Truco!', 1, 0.7);
    void v.voiceCheck();
    await run(3000);
    expect(tts.state.inits).toBe(0);
    expect(tts.state.spoken).toHaveLength(1);
  });

  it('si el motor no había arrancado, se le pide UNA vez; el canto que esperó de más no se dice', async () => {
    tts.state.readyAt = Infinity;
    const v = await load();
    v.warmVoice();
    v.speak('¡Envido!', 1, 0.7);
    await run(10_000);
    expect(tts.state.inits).toBe(1);
    expect(tts.state.spoken).toHaveLength(0);
    expect(v.voiceReport()).toContain('motor listo');
    expect(v.voiceReport()).toContain('tarde 1');
    v.speak('¡Quiero!', 0, 0.7);
    await run(100);
    expect(tts.state.spoken).toHaveLength(1);
  });

  it('si el motor no arranca nunca: como mucho un pedido de arrancar cada 30 s, y Ajustes lo sabe', async () => {
    tts.state.readyAt = Infinity;
    tts.state.initDelay = Infinity;
    const v = await load();
    for (let i = 0; i < 7; i++) {
      v.speak('¡Truco!', 1, 0.7);
      await run(3000);
    }
    // A los 21 s: se pidió arrancar una sola vez (a los ~4 s).
    const check = v.voiceCheck();
    await run(5000);
    expect(await check).toBe('sin-motor');
    expect(tts.state.inits).toBe(1);
    expect(tts.state.spoken).toHaveLength(0);
    expect(v.voiceReport()).toContain('motor no arranca');
    expect(v.voiceReport()).toMatch(/errores \d+ \(el motor de voz no arranca\)/);
    // Pasados los 30 s, el próximo canto vuelve a pedirlo; y nunca más de dos veces por sesión.
    await run(30_000);
    v.speak('¡Truco!', 1, 0.7);
    await run(12_000);
    expect(tts.state.inits).toBe(2);
    for (let i = 0; i < 10; i++) {
      await run(40_000);
      v.speak('¡Truco!', 1, 0.7);
    }
    await run(12_000);
    expect(tts.state.inits).toBe(2);
  });

  it('sin ningún español bajado: habla igual con "es" y Ajustes avisa', async () => {
    tts.state.installed = ['en-US'];
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken[0].language).toBe('es');
    const check = v.voiceCheck();
    await run(100);
    expect(await check).toBe('sin-espanol');
  });

  it('celular en "es" a secas: la lista de siempre (es-US antes que es-ES)', async () => {
    vi.stubGlobal('navigator', { language: 'es' });
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken[0].language).toBe('es-US');
  });

  it('sin voces en español en la lista: lo dice el reporte', async () => {
    tts.state.listed = ['en-US'];
    tts.state.installed = ['en-US'];
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(v.voiceReport()).toContain('español: ninguno');
  });

  it('cortar la voz no se cuelga con el Proxy de Capacitor', async () => {
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    const cancel = vi.spyOn(tts.api, 'cancel');
    v.stopSpeaking();
    await run(10);
    expect(cancel).toHaveBeenCalledTimes(1);
    cancel.mockRestore();
  });

  it('una preparación colgada se ve en el reporte', async () => {
    tts.state.readyAt = Infinity;
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(1000);
    expect(v.voiceReport()).toContain('motor esperando el motor');
  });

  it('los errores del motor (llegan por evento) quedan en el reporte; cortarla a propósito no', async () => {
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    tts.state.listeners.error?.({ error: 'Speech was cancelled' });
    expect(v.voiceReport()).not.toContain('errores');
    tts.state.listeners.error?.({ error: 'Output error' });
    expect(v.voiceReport()).toContain('errores 1 (Output error)');
  });

  // --- Voces armadas (23/12/2026, Galaxy A06: "Se escucha la voz en esta versión pero tarde llega como uno o 2
  // segundos tarde"; Adriano: "Sería lo ideal ya dejar las voces armadas"). El motor falso tarda como ese. ---

  it('voces armadas: cada jugador con la suya, al instante, sin esperar al motor del celular', async () => {
    Object.assign(tts.state, { latency: 1500, length: 500 });
    const { v, a } = await withVoces(['hombre-1', 'mujer-1']);
    await run(100);
    v.speak('¡Truco!', 1, 0.7);
    v.speak('¡Quiero!', 0, 0.5);
    await run(10);
    expect(a.played).toEqual([expect.objectContaining({ text: 'mujer-1:truco', rate: 1, volume: 0.7 })]);
    await run(600);
    expect(a.played[1]).toMatchObject({ text: 'hombre-1:quiero', rate: 1, volume: 0.5 });
    expect(tts.state.spoken).toHaveLength(0);
    expect(v.voiceReport()).toBe(
      'app; audios 2 voces (66/66 frases); preparados no hace falta; motor listo; idioma es-US (español: es-ES,es-US); voz la del idioma; pedidos 2, empezó 2 (2 con audio); cantos a30 a30/530',
    );
  });

  it('menos voces que jugadores (3 contra 3 con 4 voces): los que repiten, a otra velocidad', async () => {
    const { v, a } = await withVoces(['v1', 'v2', 'v3', 'v4']);
    await run(100);
    for (let p = 0; p < 6; p++) v.speak('¡Quiero!', p, 0.7);
    await run(4000);
    expect(a.played.map((p) => [p.text, p.rate])).toEqual([
      ['v1:quiero', 1],
      ['v2:quiero', 1],
      ['v3:quiero', 1],
      ['v4:quiero', 1],
      ['v1:quiero', 0.92],
      ['v2:quiero', 0.92],
    ]);
  });

  it('una sola voz en 1 contra 1: el rival la oye a otra velocidad', async () => {
    const { v, a } = await withVoces(['v1']);
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(2000);
    expect(a.played.map((p) => [p.text, p.rate])).toEqual([
      ['v1:envido', 1],
      ['v1:quiero', 0.92],
    ]);
  });

  it('si a una voz le falta una frase, esa sale con la voz del celular, en su turno; las demás, con audio', async () => {
    Object.assign(tts.state, { latency: 300, length: 400 });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['tantos-27'] } });
    await run(100);
    v.speak('¡Quiero!', 0, 0.7);
    v.speak('27', 0, 0.7);
    v.speak('Son buenas', 1, 0.7);
    await run(3000);
    expect(a.played.map((p) => p.text)).toEqual(['v1:quiero', 'v2:son-buenas']);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['27']);
    // En orden y sin pisarse: el 27 después del quiero; son buenas cuando terminó el 27.
    expect(tts.state.spoken[0].at - a.played[0].at).toBeGreaterThanOrEqual(500);
    expect(a.played[1].at - tts.state.spoken[0].at).toBeGreaterThanOrEqual(400);
    expect(v.voiceReport()).toContain('audios 2 voces (65/66 frases)');
    expect(v.voiceReport()).toContain('empezó 3 (2 con audio)');
    expect(v.voiceReport()).not.toContain('tarde');
  });

  it('sin voces armadas (voces.json vacío) y un motor que no arma archivos: todo con la voz del celular, como antes', async () => {
    const { v, a } = await withVoces([]);
    await run(100);
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    await run(10_000);
    expect(v.voiceReport()).toMatch(/^app; audios no hay; preparados falló \(.*\) 0\/66; motor listo/);
  });

  it('si las voces todavía están bajando, el canto las espera un poco; si tardan de más, sale con la voz del celular', async () => {
    let { v, a } = await withVoces(['v1', 'v2'], { slow: 200 });
    v.speak('¡Truco!', 1, 0.7); // voces.json + voz.json + archivos: ~600 ms
    await run(1000);
    expect(a.played.map((p) => p.text)).toEqual(['v2:truco']);
    expect(tts.state.spoken).toHaveLength(0);

    ({ v, a } = await withVoces(['v1', 'v2'], { slow: 2000 }));
    v.speak('¡Truco!', 1, 0.7);
    await run(1300);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    await run(10_000);
    v.speak('¡Quiero!', 0, 0.7);
    await run(10);
    expect(a.played.map((p) => p.text)).toEqual(['v1:quiero']);
  });

  it('un audio que no se puede decodificar: esa frase con la voz del celular, y queda en el reporte', async () => {
    const { v, a } = await withVoces(['v1'], { broken: ['v1:truco'] });
    await run(100);
    v.speak('¡Truco!', 0, 0.7);
    await run(100);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    expect(v.voiceReport()).toContain('audios 1 voces (32/33 frases)');
    expect(v.voiceReport()).toContain('errores 1 (audio v1/truco no se puede decodificar)');
  });

  it('nombres raros en voz.json no se piden (solo archivos de esa carpeta)', async () => {
    const { v, fetched } = await withVoces(['v1'], { frases: { truco: '../../index.html', envido: 'envido.mp3', quiero: 'a/b.mp3' } });
    await run(100);
    expect(fetched.filter((u) => !u.endsWith('.json'))).toEqual([expect.stringMatching(/voces\/v1\/envido\.mp3$/)]);
    expect(v.voiceReport()).toContain('audios 1 voces (1/33 frases)');
  });

  it('seis tantos seguidos (equipos): suenan todos, en orden, sin contar como tarde', async () => {
    const { v, a } = await withVoces(['v1', 'v2']);
    await run(100);
    const said = ['27', '30', 'Son buenas', '33', '25', 'Son buenas'];
    for (const [i, t] of said.entries()) v.speak(t, i, 0.7);
    await run(6000);
    expect(a.played.map((p) => p.text.split(':')[1])).toEqual(['tantos-27', 'tantos-30', 'son-buenas', 'tantos-33', 'tantos-25', 'son-buenas']);
    for (let i = 1; i < said.length; i++) expect(a.played[i].at - a.played[i - 1].at).toBeGreaterThanOrEqual(400);
    expect(v.voiceReport()).not.toContain('tarde');
  });

  it('silenciar corta el audio que suena y lo que esperaba turno; después vuelve a sonar', async () => {
    const { v, a } = await withVoces(['v1', 'v2']);
    await run(100);
    v.speak('¡Truco!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(100);
    v.stopSpeaking();
    await run(3000);
    expect(a.played).toEqual([expect.objectContaining({ text: 'v1:truco', stopped: true })]);
    expect(tts.state.spoken).toHaveLength(0);
    v.speak('¡Truco!', 0, 0.7);
    await run(10);
    expect(a.played).toHaveLength(2);
  });

  it('silenciar con la voz del celular hablando: se corta y la cola no se traba', async () => {
    Object.assign(tts.state, { latency: 1000, length: 1000 });
    const v = await load();
    v.speak('¡Truco!', 0, 0.7);
    await run(1200);
    v.stopSpeaking();
    await run(10);
    expect(tts.state.cancels).toBe(1);
    v.speak('¡Quiero!', 1, 0.7);
    await run(1100);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!', '¡Quiero!']);
  });

  it('voz del celular: elige una local antes que una de red, y la de "-language" de Google', async () => {
    tts.state.voices = [
      { id: 'es-us-x-esc-network', name: 'a', language: 'es-US', isNetworkConnectionRequired: true },
      { id: 'es-us-x-esc-local', name: 'b', language: 'es-US', isNetworkConnectionRequired: false },
      { id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false },
      { id: 'es-es-x-eea-local', name: 'd', language: 'es-ES', isNetworkConnectionRequired: false },
    ];
    Object.assign(tts.state, { latency: 1500, length: 500 });
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(2100);
    expect(tts.state.spoken[0]).toMatchObject({ voiceId: 'es-US-language' });
    expect(v.voiceReport()).toContain('voz es-US-language (local); pedidos 1, empezó 1; cantos v15');
  });

  it('voz del celular: si solo hay de red, se usa y el reporte lo dice', async () => {
    tts.state.voices = [{ id: 'es-us-x-esc-network', name: 'a', language: 'es-US', isNetworkConnectionRequired: true }];
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken[0]).toMatchObject({ voiceId: 'es-us-x-esc-network' });
    expect(v.voiceReport()).toContain('voz es-us-x-esc-network (red)');
  });

  it('voz del celular: si el motor no acepta la voz elegida, vuelve a la del idioma y repite el canto', async () => {
    tts.state.voices = [{ id: 'es-us-x-rota-local', name: 'a', language: 'es-US', isNetworkConnectionRequired: false }];
    const speak = tts.api.speak;
    const bad = vi.spyOn(tts.api, 'speak').mockImplementation(async (o) => {
      if (!o.voiceId) return speak(o);
      const id = `android-utterance-${tts.state.n++}`;
      setTimeout(() => tts.state.listeners.error?.({ utteranceId: id, error: 'Synthesis error' }), 10);
      return { utteranceId: id };
    });
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    v.speak('¡Quiero!', 0, 0.7);
    await run(100);
    expect(tts.state.spoken).toEqual([
      expect.objectContaining({ text: '¡Truco!', language: 'es-US' }),
      expect.objectContaining({ text: '¡Quiero!', language: 'es-US' }),
    ]);
    expect(v.voiceReport()).toContain('voz es-us-x-rota-local (local) falló; la del idioma');
    bad.mockRestore();
  });

  // --- Navegador ---

  /** Web Speech falsa: cada frase tarda 1,2 s en empezar y dura 0,5 s. `deaf`: como Safari sin toque (ni la dice ni avisa). */
  function fakeWebSpeech(opts: { deaf?: boolean; latency?: number } = {}) {
    let busyUntil = 0;
    let waitingToStart = 0;
    const said: string[] = [];
    const synth = {
      getVoices: () => [{ name: 'Google español de Estados Unidos', lang: 'es-US', localService: false }],
      get speaking() {
        return Date.now() < busyUntil && !this.pending;
      },
      get pending() {
        return waitingToStart > 0;
      },
      speak: vi.fn((u: { text: string; volume?: number; onstart?: () => void; onend?: () => void }) => {
        if (opts.deaf) return;
        const start = Math.max(Date.now(), busyUntil) + (opts.latency ?? 1200);
        busyUntil = start + 500;
        waitingToStart++;
        setTimeout(() => {
          waitingToStart--;
          said.push(u.text);
          u.onstart?.();
        }, start - Date.now());
        setTimeout(() => u.onend?.(), busyUntil - Date.now());
      }),
      cancel: vi.fn(),
    };
    vi.stubGlobal('window', { speechSynthesis: synth });
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      constructor(public text: string) {}
    });
    return { synth, said };
  }

  it('en el navegador, las mismas voces armadas', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech();
    const { v, a } = await withVoces(['v1', 'v2']);
    await run(100);
    v.speak('¡Truco!', 1, 0.7);
    await run(10);
    expect(a.played.map((p) => p.text)).toEqual(['v2:truco']);
    expect(web.said).toEqual([]);
    expect(v.voiceReport()).toMatch(/^navegador; audios 2 voces \(66\/66 frases\); motor sin usar/);
    v.speak('¡Quiero!', 0, 0.7);
    await run(600); // cuando termina el truco
    v.stopSpeaking();
    expect(a.played[1]).toMatchObject({ text: 'v1:quiero', stopped: true });
    expect(web.synth.cancel).toHaveBeenCalled();
  });

  it('en el navegador sin voces armadas: la demora se cuenta desde que le toca y dice si la voz es local o de red', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech();
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    v.speak('¡Quiero!', 0, 0.7);
    await run(5000);
    expect(web.said).toEqual(['¡Truco!', '¡Quiero!']);
    expect(v.voiceReport()).toBe(
      'navegador; audios sin cargar; motor listo; idioma es-US (español: 1); voz Google español de Estados Unidos (red); pedidos 2, empezó 2; cantos v1200 v1200/2900',
    );
  });

  // --- Revisión aparte (23/12/2026) ---

  it('voz del celular lenta como la del A06, sin voces armadas: seis tantos seguidos se dicen todos (se le mandan sin esperar)', async () => {
    Object.assign(tts.state, { latency: 1500, length: 800 });
    const v = await load();
    const said = ['27', '30', 'Son buenas', '33', '25', 'Son buenas'];
    for (const [i, t] of said.entries()) v.speak(t, i, 0.7);
    await run(100);
    // Todos en la cola del motor enseguida: prepara el que sigue mientras suena el anterior (como antes).
    expect(tts.state.jobs).toHaveLength(6);
    await run(20_000);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(said);
    // Cada uno, 1,5 s desde que le tocaba (terminó el anterior); desde que se pidió, cada vez más.
    expect(v.voiceReport()).toContain('pedidos 6, empezó 6; cantos v1500 v1500/3800 v1500/6100 v1500/8400 v1500/10700 v1500/13000');
    expect(v.voiceReport()).not.toMatch(/tarde|sin aviso/);
  });

  it('navegador sin voces armadas: cuatro cantos seguidos se dicen todos, en orden', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech();
    const v = await load();
    for (const [i, t] of ['¡Envido!', '¡Quiero!', '27', '30'].entries()) v.speak(t, i % 2, 0.7);
    await run(10_000);
    expect(web.said).toEqual(['¡Envido!', '¡Quiero!', '27', '30']);
    expect(v.voiceReport()).not.toMatch(/tarde|sin aviso/);
  });

  it('mientras bajan las voces, si la de ese jugador ya está, suena enseguida (no espera a las demás)', async () => {
    const { v, a } = await withVoces(['v1', 'v2'], { slow: 300 });
    await run(1000); // lista a los 300 ms, v1 a los ~900; v2 todavía bajando
    const asked = Date.now();
    v.speak('¡Truco!', 0, 0.7);
    await run(20);
    expect(a.played.map((p) => [p.text, p.at - asked])).toEqual([['v1:truco', 0]]);
  });

  it('si su voz todavía baja pero esa frase ya llegó, suena sin esperar al resto', async () => {
    const { v, a } = await withVoces(['v1'], { slow: 300 }, { decodeMs: 200 });
    await run(1000); // archivos a los ~600 ms; los cantos se siguen decodificando hasta los ~2,8 s
    const asked = Date.now();
    v.speak('27', 0, 0.7);
    await run(300);
    expect(a.played.map((p) => [p.text, p.at - asked])).toEqual([['v1:tantos-27', 200]]);
  });

  it('navegador: silenciar mientras se espera la lista de voces: no dice nada', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech();
    const { v } = await withVoces(['v1'], { slow: 2000 });
    v.speak('¡Truco!', 0, 0.7);
    await run(500);
    v.stopSpeaking();
    await run(5000);
    expect(web.said).toEqual([]);
  });

  it('silenciar mientras se decodifica un audio: no suena nada', async () => {
    const { v, a } = await withVoces(['v1'], {}, { decodeMs: 200 });
    await run(5000);
    v.speak('27', 0, 0.7); // los tantos se decodifican al usarlos
    await run(100);
    v.stopSpeaking();
    await run(1000);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken).toHaveLength(0);
  });

  it('el aviso de que empezó llega antes de que se cumpla speak: igual cuenta, y el audio que sigue no espera de más', async () => {
    const early = vi.spyOn(tts.api, 'speak').mockImplementation(async (o) => {
      const id = `android-utterance-${tts.state.n++}`;
      tts.state.listeners.start?.({ utteranceId: id });
      tts.state.spoken.push({ text: o.text, at: Date.now() });
      setTimeout(() => tts.state.listeners.end?.({ utteranceId: id }), 300);
      return { utteranceId: id };
    });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(1000);
    expect(a.played.map((p) => p.text)).toEqual(['v2:quiero']);
    expect(a.played[0].at - tts.state.spoken[0].at).toBeGreaterThanOrEqual(300);
    expect(a.played[0].at - tts.state.spoken[0].at).toBeLessThan(400);
    expect(v.voiceReport()).toContain('empezó 2 (1 con audio)');
    early.mockRestore();
  });

  it('si un audio no avisa que terminó (segundo plano), se lo corta a tiempo y el siguiente no se le encima', async () => {
    const { v, a } = await withVoces(['v1', 'v2'], {}, { noEnd: true });
    await run(100);
    v.speak('¡Truco!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(2000);
    expect(a.played.map((p) => [p.text, p.stopped])).toEqual([
      ['v1:truco', true],
      ['v2:quiero', true],
    ]);
    expect(a.played[1].at - a.played[0].at).toBe(800);
  });

  it('iPhone: si Safari no dice un canto (no salió de un toque) ni avisa nada, la cola sigue a los 1,5 s', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech({ deaf: true });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(1600);
    expect(a.played.map((p) => p.text)).toEqual(['v2:quiero']);
    expect(v.voiceReport()).toContain('sin aviso 1');
    expect(web.synth.cancel).toHaveBeenCalled();
  });

  it('iPhone: con el primer toque, la voz del navegador dice algo mudo, una sola vez (en la app, no)', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech();
    let v = await load();
    v.touchVoice();
    v.touchVoice();
    expect(web.synth.speak).toHaveBeenCalledTimes(1);
    expect(web.synth.speak.mock.calls[0][0]).toMatchObject({ text: ' ', volume: 0 });
    tts.state.native = true;
    web.synth.speak.mockClear();
    v = await load();
    v.touchVoice();
    expect(web.synth.speak).not.toHaveBeenCalled();
  });

  it('voces.json que no responde: todo con la voz del celular, y el reporte lo dice', async () => {
    const { v, a } = await withVoces([], { down: true });
    await run(100);
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    expect(v.voiceReport()).toContain('audios no se pudieron cargar');
  });

  it('un archivo que falta y vuelve como la página del juego (HTML): esa frase con la voz del celular, sin decodificarla', async () => {
    const { v, a } = await withVoces(['v1'], { html: ['v1/truco.mp3'] });
    await run(100);
    v.speak('¡Truco!', 0, 0.7);
    await run(100);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    expect(v.voiceReport()).toContain('audios 1 voces (32/33 frases)');
    expect(v.voiceReport()).not.toContain('errores');
  });

  it('un archivo que no termina de bajar (mala señal): a los 12 s se deja; mientras, la voz del celular', async () => {
    const { v } = await withVoces(['v1'], { hang: ['v1/voz.json'] });
    await run(100);
    v.speak('¡Truco!', 0, 0.7);
    await run(1300);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    await run(12_000);
    expect(v.voiceReport()).toContain('audios 1 voces (0/33 frases)');
    expect(v.voiceReport()).toContain('errores 1 (voz v1: abortado)');
  });

  it('voz del celular: si la voz elegida no avisa nada (ni empieza ni da error), a los 8 s vuelve a la del idioma', async () => {
    tts.state.voices = [{ id: 'es-us-x-muda-local', name: 'a', language: 'es-US', isNetworkConnectionRequired: false }];
    const speak = tts.api.speak;
    const mute = vi.spyOn(tts.api, 'speak').mockImplementation(async (o) => (o.voiceId ? { utteranceId: `muda-${tts.state.n++}` } : speak(o)));
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(8100);
    v.speak('¡Quiero!', 0, 0.7);
    await run(100);
    expect(tts.state.spoken).toEqual([expect.objectContaining({ text: '¡Quiero!', language: 'es-US' })]);
    expect(v.voiceReport()).toContain('falló; la del idioma');
    expect(v.voiceReport()).toContain('sin aviso 1');
    mute.mockRestore();
  });

  it('voz del celular que empezó y no avisa el final: antes del audio que sigue, se la corta', async () => {
    const noEnd = vi.spyOn(tts.api, 'speak').mockImplementation(async () => {
      const id = `sin-fin-${tts.state.n++}`;
      setTimeout(() => tts.state.listeners.start?.({ utteranceId: id }), 10);
      return { utteranceId: id };
    });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(8200);
    expect(tts.state.cancels).toBe(1);
    expect(a.played.map((p) => p.text)).toEqual(['v2:quiero']);
    expect(v.voiceReport()).toContain('sin aviso 1');
    noEnd.mockRestore();
  });

  it('las voces de 3 en adelante se bajan recién cuando juega alguien de ese lugar', async () => {
    const { v, a, fetched } = await withVoces(['v1', 'v2', 'v3', 'v4']);
    await run(100);
    const dirs = () => [...new Set(fetched.filter((u) => u.endsWith('.mp3')).map((u) => u.split('/').at(-2)))];
    expect(dirs()).toEqual(['v1', 'v2']);
    expect(v.voiceReport()).toContain('audios 4 voces, 2 bajadas (66/66 frases)');
    v.needVoice(2);
    await run(100);
    expect(dirs()).toEqual(['v1', 'v2', 'v3']);
    v.speak('¡Quiero!', 3, 0.7); // la 4ª voz: se baja y se la espera (una vez)
    await run(100);
    expect(a.played.map((p) => p.text)).toEqual(['v4:quiero']);
    expect(v.voiceReport()).toContain('audios 4 voces (132/132 frases)');
  });

  it('navegador con una voz que tarda 2 s en arrancar: no se la corta, y el audio que sigue la espera', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech({ latency: 2000 });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    const asked = Date.now();
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(4000);
    expect(web.said).toEqual(['¡Envido!']);
    expect(a.played[0].at - asked).toBeGreaterThanOrEqual(2500);
    expect(v.voiceReport()).not.toContain('sin aviso');
  });

  it('motor del celular muerto (no avisa nada): tres cantos y un audio; el audio sale a los ~8 s, no a los 24', async () => {
    const dead = vi.spyOn(tts.api, 'speak').mockImplementation(async () => ({ utteranceId: `muerto-${tts.state.n++}` }));
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido', 'tantos-27', 'tantos-30'] } });
    await run(100);
    const asked = Date.now();
    for (const t of ['¡Envido!', '27', '30']) v.speak(t, 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(10_000);
    expect(a.played.map((p) => p.text)).toEqual(['v2:quiero']);
    expect(a.played[0].at - asked).toBeLessThan(8200);
    expect(v.voiceReport()).toContain('sin aviso 1');
    dead.mockRestore();
  });

  it('motor del celular que avisa que empieza pero nunca que termina: no encadena 8 s por canto', async () => {
    let k = 0;
    const noEnd = vi.spyOn(tts.api, 'speak').mockImplementation(async () => {
      const id = `sin-fin-${tts.state.n++}`;
      setTimeout(() => tts.state.listeners.start?.({ utteranceId: id }), 300 + 1000 * k++);
      return { utteranceId: id };
    });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido', 'tantos-27', 'tantos-30', 'son-buenas'] } });
    await run(100);
    const asked = Date.now();
    for (const t of ['¡Envido!', '27', '30', 'Son buenas']) v.speak(t, 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(12_000);
    expect(v.voiceReport()).toContain('empezó 5 (1 con audio)');
    // El último empezó a los ~3,3 s: se lo da por terminado a los 4 s de empezar.
    expect(a.played[0].at - asked).toBeLessThan(8000);
    expect(v.voiceReport()).toContain('sin aviso 1');
    noEnd.mockRestore();
  });

  it('voz del celular elegida por id: apenas habla el primer canto, los demás se le mandan sin esperar', async () => {
    tts.state.voices = [{ id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false }];
    Object.assign(tts.state, { latency: 1500, length: 500 });
    const v = await load();
    for (const t of ['¡Envido!', '¡Quiero!', '27', '30']) v.speak(t, 0, 0.7);
    await run(100);
    expect(tts.state.jobs).toHaveLength(1);
    await run(1600);
    expect(tts.state.jobs).toHaveLength(4);
    await run(10_000);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Envido!', '¡Quiero!', '27', '30']);
    expect(tts.state.spoken.every((x) => x.voiceId === 'es-US-language')).toBe(true);
  });

  it('iPhone: si Safari no tomó ese toque (no dijo lo mudo), se prueba con el siguiente', async () => {
    tts.state.native = false;
    const web = fakeWebSpeech({ deaf: true });
    const v = await load();
    v.touchVoice();
    await run(2100);
    v.touchVoice();
    expect(web.synth.speak).toHaveBeenCalledTimes(2);
  });

  it('silenciar mientras un audio espera a que termine la voz del celular: no suena', async () => {
    Object.assign(tts.state, { latency: 300, length: 400 });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(200);
    v.stopSpeaking();
    await run(2000);
    expect(a.played).toHaveLength(0);
  });

  it('después de silenciar no se vuelve a cortar la voz del celular por algo que ya se cortó', async () => {
    const noEnd = vi.spyOn(tts.api, 'speak').mockImplementation(async () => {
      const id = `sin-fin-${tts.state.n++}`;
      setTimeout(() => tts.state.listeners.start?.({ utteranceId: id }), 10);
      return { utteranceId: id };
    });
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v1: ['envido'] } });
    await run(100);
    v.speak('¡Envido!', 0, 0.7);
    await run(4200); // no avisó el final: queda para cortar antes del próximo audio
    v.stopSpeaking();
    await run(10);
    expect(tts.state.cancels).toBe(1);
    v.speak('¡Quiero!', 1, 0.7);
    await run(1000);
    expect(a.played.map((p) => p.text)).toEqual(['v2:quiero']);
    expect(tts.state.cancels).toBe(1);
    noEnd.mockRestore();
  });

  it('voz elegida que tarda 3 s en arrancar la primera vez: el canto de atrás no cuenta esa espera como tarde', async () => {
    tts.state.voices = [{ id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false }];
    Object.assign(tts.state, { latency: 3000, length: 500 });
    const v = await load();
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(12_000);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Envido!', '¡Quiero!']);
    expect(v.voiceReport()).not.toContain('tarde');
  });

  // --- Cantos preparados en el celular (23/12/2026, A06 con 45db8f8: "Sigue llegando super tarde") ---

  /** La app "recién abierta": arma los cantos con el motor (cada frase tarda latency + length). */
  async function openApp(
    opts: { latency?: number; length?: number; store?: Map<string, ArrayBuffer>; putFails?: boolean; matchHang?: boolean } = {},
  ) {
    // Otro arranque: el plugin vuelve a numerar desde 0 (los archivos repiten nombre).
    Object.assign(tts.state, { files: true, latency: opts.latency ?? 300, length: opts.length ?? 200, n: 0, jobs: [] });
    const store = fakeCaches(opts.store, { putFails: opts.putFails, matchHang: opts.matchHang });
    const v = await load();
    v.preparePhrases(true);
    return { v, store };
  }

  it('A06 sin voces armadas: al abrir la app arma las 33 frases en dos tonos; después suenan preparadas, al instante', async () => {
    const { v, store } = await openApp();
    await run(10_000);
    expect(v.voiceReport()).toMatch(/preparados armando \d+\/66/);
    // Primero los cantos (los dos tonos), después los tantos.
    expect(tts.state.synth.slice(0, 4).map((x) => [x.text, x.pitch])).toEqual([
      ['¡Truco!', 1.1],
      ['¡Truco!', 0.8],
      ['¡Envido!', 1.1],
      ['¡Envido!', 0.8],
    ]);
    await run(30_000);
    expect(tts.state.synth).toHaveLength(66);
    expect(store.size).toBe(66);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
    // La partida (el primer toque): los cantos salen de lo preparado, sin la voz en vivo.
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    v.speak('¡Quiero!', 2, 0.7);
    await run(2000);
    expect(a.played.map((p) => [p.text, p.rate])).toEqual([
      ['0.8|¡Truco!', 1],
      ['1.1|¡Quiero!', 0.92],
    ]);
    expect(tts.state.spoken).toHaveLength(0);
    expect(v.voiceReport()).toContain('empezó 2 (2 preparados)');
    expect(v.voiceReport()).toContain('cantos p30 p30/530');
  });

  it('la segunda vez que se abre la app ya están guardadas: no se arma nada', async () => {
    const first = await openApp();
    await run(40_000);
    expect(tts.state.synth).toHaveLength(66);
    tts.state.synth = [];
    tts.state.n = 0; // el contador del plugin vuelve a 0
    const { v } = await openApp({ store: first.store });
    await run(10_000);
    // Solo la frase testigo (para ver si la voz del sistema cambió): es igual, no se arma nada más.
    expect(tts.state.synth.map((x) => [x.text, x.pitch])).toEqual([['¡Truco!', 1.1]]);
    expect(v.voiceReport()).toContain('preparados listos 66/66, testigo igual');
  });

  it('al volver a abrir, lo guardado suena desde el principio (antes de arrancar el motor y de la testigo)', async () => {
    const first = await openApp();
    await run(40_000);
    tts.state.spoken = [];
    const { v } = await openApp({ store: first.store });
    await run(100);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Envido!', 1, 0.7);
    await run(200);
    expect(a.played.map((p) => p.text)).toEqual(['0.8|¡Envido!']);
    expect(tts.state.spoken).toHaveLength(0);
  });

  it('si el guardado no contesta, el canto sale en vivo a los 0,5 s (la cola no se traba)', async () => {
    const first = await openApp();
    await run(40_000);
    const { v } = await openApp({ store: first.store, matchHang: true });
    await run(10_000);
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    v.speak('¡Quiero!', 0, 0.7);
    await run(2000);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!', '¡Quiero!']);
  });

  it('silenciar mientras la preparación espera la pausa después de un canto: no arma nada', async () => {
    const { v } = await openApp();
    await run(6100); // armando
    v.speak('No quiero', 0, 0.7);
    await run(1000);
    v.preparePhrases(false);
    const jobs = tts.state.synth.length;
    await run(20_000);
    expect(tts.state.jobs).toHaveLength(0);
    expect(tts.state.synth).toHaveLength(jobs);
  });

  it('si la voz cambia mientras una frase espera su turno, se guarda con la voz con que se armó', async () => {
    tts.state.voices = [{ id: 'es-us-x-rota-local', name: 'a', language: 'es-US', isNetworkConnectionRequired: false }];
    const speak = tts.api.speak;
    const bad = vi.spyOn(tts.api, 'speak').mockImplementation(async (o) => {
      if (!o.voiceId) return speak(o);
      const id = `android-utterance-${tts.state.n++}`;
      setTimeout(() => tts.state.listeners.error?.({ utteranceId: id, error: 'Synthesis error' }), 10);
      return { utteranceId: id };
    });
    const { v, store } = await openApp();
    await run(4990);
    v.speak('No quiero', 0, 0.7); // la voz elegida falla: la del idioma (la primera frase ya calculó su clave)
    await run(60_000);
    expect(v.voiceReport()).toContain('falló; la del idioma');
    expect(tts.state.synth.every((x) => !x.voiceId && x.language === 'es-US')).toBe(true);
    expect([...store.keys()].every((k) => k.startsWith('/__voz/1/es-US/'))).toBe(true);
    bad.mockRestore();
  });

  it('un canto en vivo pasa adelante de la frase que se está armando, y esa se arma después', async () => {
    const { v } = await openApp({ latency: 1000, length: 500 });
    await run(6200); // empieza a los 5 s: armando "¡Truco!" en el primer tono
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    const asked = Date.now();
    v.speak('No quiero', 0, 0.7);
    await run(1100);
    expect(tts.state.cancels).toBe(1);
    expect(tts.state.spoken.map((x) => [x.text, x.at - asked])).toEqual([['No quiero', 1000]]);
    await run(120_000);
    expect(tts.state.synth).toHaveLength(66);
    expect(tts.state.synth.filter((x) => x.text === '¡Truco!')).toHaveLength(2);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
  });

  it('un canto justo mientras se encola la frase (antes de saber su id): la suelta igual y no se traba', async () => {
    const { v } = await openApp({ latency: 1000, length: 500 });
    tts.state.bridge = 50;
    await run(6530); // desde los 5 s: "¡Truco!" 1,1 listo (1,5 s); "¡Truco!" 0,8 recién pedido, sin respuesta
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    const asked = Date.now();
    v.speak('No quiero', 0, 0.7);
    await run(1100);
    expect(tts.state.spoken.map((x) => [x.text, x.at - asked])).toEqual([['No quiero', 1000]]);
    await run(200_000);
    expect(tts.state.synth).toHaveLength(66);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
  });

  it('si el sistema borró una frase guardada, esa sale con la voz en vivo', async () => {
    const { v, store } = await openApp();
    await run(40_000);
    store.clear();
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    await run(400); // el motor tarda 300 ms en arrancar
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
  });

  it('el reporte guarda el primer canto y los últimos 11', async () => {
    const { v } = await openApp();
    await run(40_000);
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    for (let i = 0; i < 14; i++) {
      v.speak('¡Quiero!', i % 2, 0.7);
      await run(1000);
    }
    const cantos = v.voiceReport().split('; cantos ')[1].split(' ');
    expect(cantos).toHaveLength(12);
    expect(cantos.every((x) => x === 'p30')).toBe(true);
    expect(v.voiceReport()).toContain('empezó 14 (14 preparados)');
  });

  it('con voces armadas completas no se prepara nada (y lo armado antes se borra)', async () => {
    tts.state.files = true;
    const store = fakeCaches(new Map([['/__voz/1/viejo.wav', new ArrayBuffer(100)]]));
    const { v } = await withVoces(['v1', 'v2']);
    await run(5000);
    expect(tts.state.synth).toHaveLength(0);
    expect(store.size).toBe(0);
    expect(v.voiceReport()).toContain('preparados no hace falta');
  });

  it('con la voz apagada se pausa; al prenderla sigue donde quedó', async () => {
    const { v } = await openApp();
    await run(5000 + 2600); // 5 frases y armando la 6ª
    v.preparePhrases(false);
    v.stopSpeaking();
    const done = tts.state.synth.length;
    expect(done).toBe(5);
    await run(20_000);
    expect(tts.state.synth).toHaveLength(done);
    v.preparePhrases(true);
    await run(40_000);
    expect(tts.state.synth).toHaveLength(66);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
  });

  it('si cambia la voz del celular, se arman de nuevo y lo de la voz vieja se borra', async () => {
    const first = await openApp();
    await run(40_000);
    tts.state.synth = [];
    tts.state.voices = [{ id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false }];
    const { v, store } = await openApp({ store: first.store });
    await run(6000); // el motor ya eligió la voz nueva; armando
    // Lo guardado con la voz vieja ya no suena: hasta que se rearma, en vivo con la nueva.
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Quiero!', 1, 0.7);
    await run(1000);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => [x.text, x.voiceId])).toEqual([['¡Quiero!', 'es-US-language']]);
    await run(40_000);
    expect(tts.state.synth).toHaveLength(66);
    expect(tts.state.synth.every((x) => x.voiceId === 'es-US-language')).toBe(true);
    expect(store.size).toBe(66);
    expect(v.voiceReport()).toContain('preparados listos 66/66');
  });

  it('si el motor no arma archivos: los cantos siguen en vivo y el reporte lo dice', async () => {
    const v = await load();
    v.preparePhrases(true);
    await run(8000);
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    expect(v.voiceReport()).toContain('preparados falló (');
    expect(v.voiceReport()).not.toContain('errores');
  });

  it('en el navegador no se prepara nada (la Web Speech no arma archivos)', async () => {
    tts.state.native = false;
    fakeWebSpeech();
    const v = await load();
    v.preparePhrases(true);
    await run(10_000);
    expect(tts.state.synth).toHaveLength(0);
    // Ni siquiera se carga el plugin.
    expect(tts.state.inits).toBe(0);
    expect(v.voiceReport()).toContain('motor sin usar');
    expect(v.voiceReport()).not.toContain('preparados');
  });

  it('en iPhone (app) tampoco: el plugin arma .caf y no avisa el final', async () => {
    tts.state.platform = 'ios';
    const { v } = await openApp();
    await run(20_000);
    expect(tts.state.synth).toHaveLength(0);
    expect(tts.state.jobs).toHaveLength(0);
    expect(v.voiceReport()).not.toContain('preparados');
  });

  it('después de un canto, la preparación espera 3 s antes de armar otra frase', async () => {
    const { v } = await openApp();
    await run(6100); // armando
    v.speak('No quiero', 0, 0.7); // la suelta; suena a los 300 ms y termina a los 500
    await run(500);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['No quiero']);
    await run(2900);
    expect(tts.state.jobs).toHaveLength(0);
    await run(300);
    expect(tts.state.jobs.map((j) => j.text)).toHaveLength(1);
  });

  it('también después de un canto preparado (no se rearma enseguida detrás de él)', async () => {
    const { v } = await openApp();
    await run(6100); // los dos "¡Truco!" listos; armando "¡Envido!" (termina a los 6,5 s)
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    await run(600);
    expect(a.played.map((p) => p.text)).toEqual(['0.8|¡Truco!']);
    expect(tts.state.jobs).toHaveLength(0);
    await run(2900);
    expect(tts.state.jobs).toHaveLength(0);
    await run(500);
    expect(tts.state.jobs).toHaveLength(1);
  });

  it('un canto en vivo que tarda en sonar: no se arma nada detrás de él (iría antes que el canto siguiente)', async () => {
    const { v } = await openApp();
    await run(6000); // armando
    tts.state.latency = 4000;
    v.speak('No quiero', 0, 0.7);
    await run(3500);
    // Solo el canto en el motor (pasaron los 3 s de pausa, pero el canto todavía no terminó).
    expect(tts.state.jobs.map((j) => j.text)).toEqual(['No quiero']);
    await run(1000);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['No quiero']);
  });

  it('voces armadas con alguna frase de menos: se preparan solo esas, y suenan en su lugar', async () => {
    tts.state.files = true;
    Object.assign(tts.state, { latency: 300, length: 200 });
    fakeCaches();
    const { v, a } = await withVoces(['v1', 'v2'], { missing: { v2: ['quiero'] } });
    await run(10_000);
    expect(tts.state.synth.map((x) => [x.text, x.pitch])).toEqual([
      ['¡Quiero!', 1.1],
      ['¡Quiero!', 0.8],
    ]);
    expect(v.voiceReport()).toContain('preparados listos 2/2');
    v.speak('¡Truco!', 1, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    v.speak('¡Quiero!', 0, 0.7);
    await run(3000);
    expect(a.played.map((p) => p.text)).toEqual(['v2:truco', '0.8|¡Quiero!', 'v1:quiero']);
    expect(tts.state.spoken).toHaveLength(0);
  });

  it('con el audio del juego suspendido (no tocó todavía): el canto preparado no "suena" mudo, va en vivo', async () => {
    const { v } = await openApp();
    await run(40_000);
    const a = fakeAudio();
    Object.assign(a.ctx, { state: 'suspended' });
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    await run(400);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
  });

  it('una vez por sesión: cambiar Ajustes después no vuelve a preparar', async () => {
    const { v, store } = await openApp();
    await run(40_000);
    store.clear();
    tts.state.synth = [];
    v.preparePhrases(true);
    await run(40_000);
    expect(tts.state.synth).toHaveLength(0);
  });

  it('cuando ya armó una frase con la voz elegida, los cantos en vivo no la esperan (van al motor enseguida)', async () => {
    tts.state.voices = [{ id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false }];
    const { v } = await openApp();
    await run(5600); // "¡Truco!" 1,1 armado; armando el 0,8
    v.speak('¡Envido!', 0, 0.7);
    v.speak('¡Quiero!', 1, 0.7);
    await run(50);
    expect(tts.state.jobs.map((j) => j.text)).toEqual(['¡Envido!', '¡Quiero!']);
  });

  it('un error al armar no cambia la voz de los cantos en vivo', async () => {
    tts.state.voices = [{ id: 'es-US-language', name: 'c', language: 'es-US', isNetworkConnectionRequired: false }];
    tts.state.fileError = true;
    const { v } = await openApp();
    await run(20_000);
    expect(v.voiceReport()).toContain('preparados falló 0/66');
    expect(v.voiceReport()).not.toContain('la del idioma');
    v.speak('¡Truco!', 1, 0.7);
    await run(1000);
    expect(tts.state.spoken.map((x) => [x.text, x.voiceId])).toEqual([['¡Truco!', 'es-US-language']]);
  });

  it('un motor que nunca termina de armar: a los 15 s se lo vacía; a las 3, se deja (los cantos siguen en vivo)', async () => {
    tts.state.fileHang = true;
    const { v } = await openApp();
    await run(5000 + 15_000 + 100);
    expect(tts.state.cancels).toBe(1);
    await run(31_000);
    expect(tts.state.cancels).toBe(3);
    expect(v.voiceReport()).toContain('preparados falló 0/66');
    v.speak('¡Truco!', 1, 0.7);
    await run(400);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
  });

  it('una frase preparada que no se puede decodificar: sale en vivo y se borra del guardado', async () => {
    tts.state.fileBody = { '¡Truco!': 'ROTO' };
    const { v, store } = await openApp();
    await run(40_000);
    expect(store.size).toBe(66);
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    await run(400);
    expect(a.played).toHaveLength(0);
    expect(tts.state.spoken.map((x) => x.text)).toEqual(['¡Truco!']);
    expect(store.size).toBe(65);
  });

  it('si no se puede guardar, quedan en memoria (y el reporte lo dice)', async () => {
    const { v } = await openApp({ putFails: true });
    await run(40_000);
    expect(v.voiceReport()).toContain('preparados listos 66/66 (en memoria)');
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 1, 0.7);
    await run(200);
    expect(a.played.map((p) => p.text)).toEqual(['0.8|¡Truco!']);
  });

  it('otra voz con el mismo id (cambió en los ajustes de Android): la frase testigo cambia y se arma todo de nuevo', async () => {
    const first = await openApp();
    await run(40_000);
    tts.state.synth = [];
    tts.state.variant = 'B';
    const { v, store } = await openApp({ store: first.store });
    await run(45_000);
    // La testigo dos veces (la segunda queda) y las otras 65.
    expect(tts.state.synth).toHaveLength(67);
    expect(store.size).toBe(66);
    expect(v.voiceReport()).toContain('preparados listos (voz nueva) 66/66, testigo voz nueva');
    const a = fakeAudio();
    v.setVoiceOutput(a.ctx);
    v.speak('¡Truco!', 0, 0.7);
    await run(200);
    expect(a.played.map((p) => p.text)).toEqual(['B1.1|¡Truco!']);
  });

  it('un motor que no arma siempre igual: la testigo distinta una vez no rearma nada', async () => {
    const first = await openApp();
    await run(40_000);
    tts.state.synth = [];
    let n = 0;
    tts.state.variant = () => (n++ % 2 ? 'x' : 'xyz');
    const { v } = await openApp({ store: first.store });
    await run(20_000);
    expect(tts.state.synth).toHaveLength(2);
    expect(v.voiceReport()).toContain('preparados listos 66/66, testigo distinta una vez');
  });

  it('las primeras voces bajadas antes del primer toque se decodifican al recibir el audio', async () => {
    await fakeVoces(['v1', 'v2']);
    const v = await load();
    v.warmVoice();
    await run(2000);
    const a = fakeAudio();
    const decode = vi.spyOn(a.ctx, 'decodeAudioData');
    v.setVoiceOutput(a.ctx);
    await run(100);
    expect(decode).toHaveBeenCalledTimes(22);
  });

  it('Ajustes sabe si hay voces armadas completas, con alguna frase de menos o ninguna', async () => {
    const state = async (dirs: string[], opts?: Parameters<typeof fakeVoces>[1]) => {
      const { v } = await withVoces(dirs, opts);
      const loaded = v.voicePacksLoaded();
      await run(100);
      await loaded;
      return v.voicePacks();
    };
    expect(await state(['v1', 'v2'])).toBe('todas');
    expect(await state(['v1', 'v2'], { missing: { v2: ['flor'] } })).toBe('algunas');
    expect(await state([])).toBe('no');
  });
});
