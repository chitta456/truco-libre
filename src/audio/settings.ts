export interface SoundSettings {
  /** Silencio general (botón rápido). */
  muted: boolean;
  music: boolean;
  musicVolume: number;
  sfx: boolean;
  sfxVolume: number;
  /** La voz del dispositivo dice los cantos. */
  voice: boolean;
}

export const DEFAULT_SOUND: SoundSettings = {
  muted: false,
  music: true,
  musicVolume: 0.35,
  sfx: true,
  sfxVolume: 0.7,
  voice: false,
};

const KEY = 'truco-libre/v1/sound';

export function loadSound(): SoundSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SOUND, ...(JSON.parse(raw) as Partial<SoundSettings>) } : DEFAULT_SOUND;
  } catch {
    return DEFAULT_SOUND;
  }
}

export function saveSound(s: SoundSettings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}
