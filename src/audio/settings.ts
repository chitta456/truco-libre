import { readWith, write } from '../storage';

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

export const loadSound = (): SoundSettings => readWith('sound', DEFAULT_SOUND);

export const saveSound = (s: SoundSettings): void => write('sound', s);
