import { Capacitor } from '@capacitor/core';
import { webBackend, type Backend } from './storage';

/**
 * Dónde se guarda según dónde corre: en la app de celular, Preferences (el sistema no lo borra, a diferencia del
 * localStorage de la WebView); en el navegador, localStorage.
 */
export async function deviceBackend(): Promise<Backend> {
  if (!Capacitor.isNativePlatform()) return webBackend();
  const { Preferences } = await import('@capacitor/preferences');
  const backend: Backend = {
    async readAll() {
      const { keys } = await Preferences.keys();
      const all = new Map<string, string>();
      for (const key of keys) {
        if (!key.startsWith('truco-libre/')) continue;
        const { value } = await Preferences.get({ key });
        if (value !== null) all.set(key, value);
      }
      if (all.size > 0) return all;
      // Primera vez: si había algo en el localStorage de la WebView, se pasa a Preferences.
      const old = webBackend().readAll() as Map<string, string>;
      for (const [key, value] of old) await Preferences.set({ key, value });
      return old;
    },
    set: (key, value) => Preferences.set({ key, value }),
    remove: (key) => Preferences.remove({ key }),
  };
  return backend;
}
