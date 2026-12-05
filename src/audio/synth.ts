/** Sonidos sintetizados con Web Audio (sin archivos ni licencias). */

export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const pluckCache = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

/** Cuerda pulsada (algoritmo Karplus-Strong): suena parecido a una guitarra. */
export function pluckBuffer(ctx: BaseAudioContext, midi: number, duration = 1.8): AudioBuffer {
  let cache = pluckCache.get(ctx);
  if (!cache) {
    cache = new Map();
    pluckCache.set(ctx, cache);
  }
  const hit = cache.get(midi);
  if (hit) return hit;

  const sr = ctx.sampleRate;
  const len = Math.floor(sr * duration);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const n = Math.max(2, Math.round(sr / midiToFreq(midi)));
  const ring = new Float32Array(n);
  // Ruido inicial suavizado: ataque menos metálico.
  let prev = 0;
  for (let i = 0; i < n; i++) {
    prev += 0.55 * (Math.random() * 2 - 1 - prev);
    ring[i] = prev;
  }
  const decay = midi < 50 ? 0.9975 : 0.996;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = idx + 1 === n ? 0 : idx + 1;
    const v = ring[idx];
    out[i] = v;
    ring[idx] = decay * 0.5 * (v + ring[next]);
    idx = next;
  }
  // Fundido final para que no haga "click".
  const fade = Math.floor(sr * 0.05);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  cache.set(midi, buf);
  return buf;
}

export function pluck(ctx: BaseAudioContext, dest: AudioNode, midi: number, time: number, gain = 0.4): void {
  const src = ctx.createBufferSource();
  src.buffer = pluckBuffer(ctx, midi);
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(dest);
  src.start(time);
}

let noise: AudioBuffer | null = null;
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const len = Math.floor(ctx.sampleRate * 0.3);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

/** Carta golpeando la mesa. */
export function cardSlap(ctx: BaseAudioContext, dest: AudioNode, time: number, gain = 0.6): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2200;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
  src.connect(bp).connect(g).connect(dest);
  src.start(time);
  src.stop(time + 0.12);

  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(150, time);
  thump.frequency.exponentialRampToValueAtTime(60, time + 0.06);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(gain * 0.6, time);
  tg.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
  thump.connect(tg).connect(dest);
  thump.start(time);
  thump.stop(time + 0.08);
}

/** Mezclar el mazo. */
export function shuffle(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  for (let i = 0; i < 7; i++) cardSlap(ctx, dest, time + i * 0.045 + Math.random() * 0.01, 0.18 + Math.random() * 0.1);
}

/** Secuencia de notas con un oscilador (para cantos y fanfarrias). */
export function tones(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  notes: number[],
  { type = 'triangle', dur = 0.14, gap = 0.1, gain = 0.25, last = 0.35 }: { type?: OscillatorType; dur?: number; gap?: number; gain?: number; last?: number } = {},
): void {
  notes.forEach((midi, i) => {
    const t = time + i * gap;
    const d = i === notes.length - 1 ? last : dur;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = midiToFreq(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    osc.connect(lp).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + d + 0.02);
  });
}

/** Rasguido de un acorde con la guitarra. */
export function strum(ctx: BaseAudioContext, dest: AudioNode, time: number, notes: number[], gain = 0.22, spread = 0.025): void {
  notes.forEach((m, i) => pluck(ctx, dest, m, time + i * spread, gain));
}
