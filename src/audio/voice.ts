/** Cantos con la voz del dispositivo (Web Speech). La calidad depende del navegador y del sistema. */

let chosen: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  if (chosen !== undefined && chosen !== null) return chosen;
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const prefs = ['es-AR', 'es-419', 'es-US', 'es-MX', 'es-ES', 'es'];
  for (const p of prefs) {
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase().startsWith(p.toLowerCase()));
    if (v) return (chosen = v);
  }
  chosen = null;
  return null;
}

const PITCH = [1.1, 0.8, 1.25, 0.95, 1.0, 0.7];

export function speak(text: string, player: number, volume: number): void {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'es-AR';
  u.rate = 1.05;
  u.pitch = PITCH[player % PITCH.length];
  u.volume = volume;
  synth.speak(u);
}

export function stopSpeaking(): void {
  window.speechSynthesis?.cancel();
}
