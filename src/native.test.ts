import { describe, expect, it, vi } from 'vitest';

// Simula estar dentro de la app de Android, con Preferences en memoria.
const prefs = new Map<string, string>();
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
// Como el de verdad: un Proxy de Capacitor (responde a `then`; ver la regla de plugins en CLAUDE.md).
vi.mock('@capacitor/preferences', async () => {
  const { registerPlugin } = await vi.importActual<typeof import('@capacitor/core')>('@capacitor/core');
  return {
    Preferences: registerPlugin('PreferencesFalso', {
      web: {
        keys: async () => ({ keys: [...prefs.keys()] }),
        get: async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null }),
        set: async ({ key, value }: { key: string; value: string }) => void prefs.set(key, value),
        remove: async ({ key }: { key: string }) => void prefs.delete(key),
      },
    }),
  };
});

const { deviceBackend } = await import('./native');
const { flush, initStorage, read, write } = await import('./storage');

describe('guardado en la app (Preferences)', () => {
  it('lee, escribe y borra en Preferences', async () => {
    prefs.set('truco-libre/v1/prefs', '{"name":"Ana"}');
    prefs.set('otra-cosa', 'x');
    await initStorage(await deviceBackend());
    expect(read('prefs')).toEqual({ name: 'Ana' });
    write('learn', ['cartas']);
    write('prefs', null);
    await flush();
    expect(prefs.get('truco-libre/v1/learn')).toBe('["cartas"]');
    expect(prefs.has('truco-libre/v1/prefs')).toBe(false);
    expect(prefs.get('otra-cosa')).toBe('x');
  });
});
