/** Maneja el audio del juego: efectos, música y voz según los ajustes. */
import type { PlayerId } from '../engine/types';
import { answerPhrase, declarePhrase, envidoPhrase, FLOR, MAZO, TRUCO_PHRASES } from './cantos';
import type { GameEvent } from './events';
import { Milonga } from './music';
import type { SoundSettings } from './settings';
import { cardSlap, pluck, shuffle, strum, tones } from './synth';
import { needVoice, preparePhrases, setVoiceOutput, speak, stopSpeaking, touchVoice, warmVoice } from './voice';

class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private music: Milonga | null = null;
  private settings: SoundSettings | null = null;
  private voiceWarm = false;

  /** Los navegadores solo dejan sonar después de un toque o clic: se llama en el primer gesto. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.ctx.destination);
      this.musicBus.connect(this.ctx.destination);
      this.music = new Milonga(this.ctx, this.musicBus);
      setVoiceOutput(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.touchVoice();
    if (this.settings) this.apply(this.settings);
  }

  /** iPhone: la voz del navegador tiene que hablar una vez desde un toque (este mismo). */
  touchVoice(): void {
    if (this.settings?.voice && !this.settings.muted) touchVoice();
  }

  apply(s: SoundSettings): void {
    this.settings = s;
    // En la app, los cantos se preparan desde que se abre, con la voz prendida (sin esperar un toque).
    preparePhrases(!s.muted && s.voice);
    if (!this.ctx || !this.sfxBus || !this.musicBus || !this.music) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(s.muted || !s.sfx ? 0 : s.sfxVolume, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.muted ? 0 : s.musicVolume * 0.6, t, 0.1);
    if (s.music && !s.muted) this.music.start();
    else this.music.stop();
    if (s.muted || !s.voice) stopSpeaking();
    // Con la voz prendida (también si se prende después del primer toque): bajar las voces y preparar el motor.
    else if (!this.voiceWarm) {
      this.voiceWarm = true;
      warmVoice();
    }
  }

  /** Reproduce los eventos de una jugada. good(p) = si a ese jugador le conviene sonar "positivo". */
  play(events: GameEvent[], good: (p: PlayerId) => boolean): void {
    const s = this.settings;
    if (!s || s.muted) return;
    const voice = s.voice;
    const ctx = this.ctx;
    const out = this.sfxBus;
    const sfx = s.sfx && ctx && out && ctx.state === 'running';
    const t = ctx ? ctx.currentTime + 0.02 : 0;

    for (const e of events) {
      // Que cada jugador tenga su voz armada cuando cante (las de 3 en adelante se bajan cuando juegan).
      if (voice && 'player' in e) needVoice(e.player);
      switch (e.type) {
        case 'newHand':
          if (sfx) shuffle(ctx, out, t);
          break;
        case 'card':
          if (sfx) cardSlap(ctx, out, t);
          break;
        case 'baza':
          if (sfx && e.winner !== 'parda') {
            if (good(e.winner)) tones(ctx, out, t + 0.12, [76, 83], { gain: 0.12, gap: 0.08, last: 0.25 });
            else tones(ctx, out, t + 0.12, [71, 67], { gain: 0.1, gap: 0.09, last: 0.25 });
          }
          break;
        case 'truco':
          if (sfx) tones(ctx, out, t, [64, 69, 73, 76].slice(0, e.level + 1), { type: 'sawtooth', gain: 0.14, gap: 0.1, last: 0.4 });
          if (voice) speak(TRUCO_PHRASES[e.level], e.player, s.sfxVolume);
          break;
        case 'envido':
          if (sfx) tones(ctx, out, t, [72, 79], { type: 'triangle', gain: 0.22, gap: 0.12, last: 0.35 });
          if (voice) speak(envidoPhrase(e.call), e.player, s.sfxVolume);
          break;
        case 'flor':
          if (sfx) tones(ctx, out, t, [72, 76, 79, 84], { type: 'triangle', gain: 0.22, gap: 0.1, last: 0.45 });
          if (voice) speak(FLOR, e.player, s.sfxVolume);
          break;
        case 'answer':
          if (sfx) {
            if (e.yes) [76, 81].forEach((m, i) => pluck(ctx, out, m, t + i * 0.08, 0.35));
            else [72, 67].forEach((m, i) => pluck(ctx, out, m, t + i * 0.1, 0.3));
          }
          if (voice) speak(answerPhrase(e.yes), e.player, s.sfxVolume);
          break;
        case 'declare':
          if (sfx) pluck(ctx, out, 81, t, 0.2);
          if (voice) speak(declarePhrase(e.points), e.player, s.sfxVolume);
          break;
        case 'mazo':
          if (sfx) tones(ctx, out, t, [60, 55], { type: 'triangle', gain: 0.2, gap: 0.12, last: 0.3 });
          if (voice) speak(MAZO, e.player, s.sfxVolume);
          break;
        case 'handOver':
          if (sfx) strum(ctx, out, t + 0.25, [45, 52, 57, 60, 64], 0.2, 0.03);
          break;
        case 'gameOver':
          if (sfx) {
            if (good(e.winner)) tones(ctx, out, t + 0.4, [69, 73, 76, 81], { type: 'triangle', gain: 0.25, gap: 0.12, last: 0.8 });
            else tones(ctx, out, t + 0.4, [69, 65, 62, 57], { type: 'triangle', gain: 0.22, gap: 0.16, last: 0.8 });
          }
          break;
      }
    }
  }
}

export const audio = new AudioManager();
