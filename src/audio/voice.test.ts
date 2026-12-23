import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Motor de voz del sistema falso (el plugin de la app), como el de Android: arranca solo al abrir (tarda `readyAt` ms),
 * cada initialize() crea otro motor, getLanguages lista los idiomas de las voces e isLanguageAvailable mira solo el
 * idioma (es-AR "está" si hay cualquier español bajado).
 */
const tts = vi.hoisted(() => {
  const state = {
    readyAt: 0,
    /** ms que tarda en arrancar después de initialize() (Infinity = no arranca nunca). */
    initDelay: 500,
    listed: [] as string[],
    installed: [] as string[],
    spoken: [] as { text: string; language?: string }[],
    listeners: {} as Record<string, (e: { error?: string }) => void>,
    inits: 0,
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
    speak: async (o: { text: string; language?: string }) => {
      if (Date.now() < state.readyAt) throw new Error('Text-to-Speech engine not initialized');
      state.spoken.push(o);
      state.listeners.start?.({});
      return { utteranceId: 'u' };
    },
    cancel: async () => {},
    addListener: async (name: string, f: (e: { error?: string }) => void) => {
      state.listeners[name] = f;
      return { remove: async () => {} };
    },
  };
  return { state, api };
});

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }));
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

describe('voz en la app (motor del sistema)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(tts.state, { readyAt: 0, initDelay: 500, spoken: [], listeners: {}, inits: 0 });
    tts.state.listed = ['es-US', 'es-ES', 'en-US'];
    tts.state.installed = ['es-US', 'en-US'];
    vi.stubGlobal('navigator', { language: 'es-US' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('Galaxy A06 en es-US: habla en es-US y el reporte lo dice (con el Proxy de Capacitor: antes, "motor sin usar")', async () => {
    const v = await load();
    v.speak('¡Truco!', 1, 0.7);
    await run(100);
    expect(tts.state.spoken).toEqual([expect.objectContaining({ text: '¡Truco!', language: 'es-US' })]);
    expect(v.voiceReport()).toBe('app; motor listo; idioma es-US (español: es-ES,es-US); pedidos 1, empezó 1');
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
});
