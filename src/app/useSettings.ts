import { useEffect, useState } from 'react';
import { audio } from '../audio/manager';
import { loadSound, saveSound, type SoundSettings } from '../audio/settings';
import { loadInventory, saveInventory, type Inventory } from '../shop';
import { loadPrefs, savePrefs, type UiPrefs } from '../ui/prefs';

/** Sonido, preferencias e inventario (tienda): se guardan al cambiar; el audio arranca con el primer toque (regla de los navegadores). */
export function useSettings() {
  const [sound, setSound] = useState<SoundSettings>(loadSound);
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);
  const [inventory, setInventory] = useState<Inventory>(loadInventory);

  useEffect(() => {
    saveSound(sound);
    audio.apply(sound);
  }, [sound]);

  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => saveInventory(inventory), [inventory]);

  useEffect(() => {
    const unlock = () => audio.unlock();
    // En el iPhone, para la voz del navegador cuenta el final del toque (pointerup), no el comienzo.
    const touch = () => audio.touchVoice();
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
    document.addEventListener('pointerup', touch);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('pointerup', touch);
    };
  }, []);

  return { sound, setSound, prefs, setPrefs, inventory, setInventory };
}

/** Un aviso de error que se borra solo a los 4 segundos. */
export function useError() {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);
  return [error, setError] as const;
}
