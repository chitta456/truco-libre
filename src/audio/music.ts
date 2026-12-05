/**
 * Música de fondo: milonga en guitarra sintetizada (La menor), con melodía que varía en cada vuelta.
 * Ritmo de milonga: 8 semicorcheas por compás agrupadas 3 + 3 + 2.
 */
import { pluck, pluckBuffer, strum } from './synth';

interface Chord {
  bass: number;
  fifth: number;
  notes: number[];
  /** Notas de melodía que suenan bien sobre el acorde. */
  melody: number[];
}

const Am: Chord = { bass: 45, fifth: 52, notes: [57, 60, 64], melody: [69, 72, 76, 81, 71, 74] };
const E7: Chord = { bass: 40, fifth: 47, notes: [56, 59, 62], melody: [68, 71, 74, 76, 80] };
const Dm: Chord = { bass: 50, fifth: 45, notes: [57, 62, 65], melody: [69, 74, 77, 81, 72] };

const PROGRESSION: Chord[] = [Am, Am, E7, E7, E7, E7, Am, Am, Dm, Dm, Am, Am, E7, E7, Am, Am];
const BPM = 72;
const STEP = 60 / BPM / 4; // semicorchea

export class Milonga {
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private lastMelody = 76;
  private out: GainNode;

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
  }

  get playing() {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer !== null) return;
    // Pre-genera las cuerdas para que no haya trabas al empezar.
    for (const c of [Am, E7, Dm]) [c.bass, c.fifth, ...c.notes, ...c.melody].forEach((m) => pluckBuffer(this.ctx, m));
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(1, now + 1.5);
    this.nextTime = now + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stop(): void {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + 0.4);
  }

  private schedule(): void {
    while (this.nextTime < this.ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % (PROGRESSION.length * 8);
      this.nextTime += STEP;
    }
  }

  private playStep(step: number, t: number): void {
    const bar = Math.floor(step / 8);
    const s = step % 8;
    const chord = PROGRESSION[bar];
    const out = this.out;
    const human = () => (Math.random() - 0.5) * 0.012;

    if (s === 0) pluck(this.ctx, out, chord.bass, t + human(), 0.55);
    if (s === 3) strum(this.ctx, out, t + human(), chord.notes, 0.16);
    if (s === 6) {
      pluck(this.ctx, out, bar % 2 === 0 ? chord.fifth : chord.bass, t + human(), 0.45);
      strum(this.ctx, out, t + 0.01, chord.notes, 0.12);
    }

    // Melodía: aparece en la segunda mitad de cada frase, con variaciones al azar.
    const phrase = bar % 4;
    if (phrase >= 2 && (s === 0 || s === 3 || s === 6) && Math.random() < 0.7) {
      const options = chord.melody;
      const near = options.filter((m) => Math.abs(m - this.lastMelody) <= 5);
      const pool = near.length ? near : options;
      const note = pool[Math.floor(Math.random() * pool.length)];
      this.lastMelody = note;
      pluck(this.ctx, out, note, t + human(), 0.2);
    }
  }
}
