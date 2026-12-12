/**
 * Cantos con voz. En el navegador, la del dispositivo (Web Speech); en la app, el motor de texto a voz del sistema
 * (la WebView de Android no trae speechSynthesis). La calidad depende del dispositivo.
 */
import { Capacitor } from '@capacitor/core';

const LANGS = ['es-AR', 'es-419', 'es-US', 'es-MX', 'es-ES', 'es'];

/** El primer español de la lista, en ese orden de preferencia. */
export function pickLang<T>(items: T[], lang: (x: T) => string): T | undefined {
  for (const p of LANGS) {
    const v = items.find((x) => lang(x).replace('_', '-').toLowerCase().startsWith(p.toLowerCase()));
    if (v) return v;
  }
  return undefined;
}

const PITCH = [1.1, 0.8, 1.25, 0.95, 1.0, 0.7];

// --- Navegador ---

let chosen: SpeechSynthesisVoice | null = null;

function webSpeak(text: string, player: number, volume: number): void {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  chosen ??= pickLang(synth.getVoices(), (v) => v.lang) ?? null;
  if (chosen) u.voice = chosen;
  u.lang = chosen?.lang ?? 'es-AR';
  u.rate = 1.05;
  u.pitch = PITCH[player % PITCH.length];
  u.volume = volume;
  synth.speak(u);
}

// --- App (Android/iOS) ---

type NativeTts = typeof import('@capgo/capacitor-speech-synthesis').SpeechSynthesis;
let nativeTts: Promise<NativeTts> | null = null;
let nativeLang: string | null = null;

async function nativeSpeak(text: string, player: number, volume: number): Promise<void> {
  nativeTts ??= import('@capgo/capacitor-speech-synthesis').then((m) => m.SpeechSynthesis);
  const tts = await nativeTts;
  if (!nativeLang) {
    // La lista llega vacía hasta que el motor arranca: entonces 'es-AR' y el sistema elige el español que tenga.
    const { languages } = await tts.getLanguages().catch(() => ({ languages: [] as string[] }));
    nativeLang = pickLang(languages, (l) => l) ?? null;
  }
  await tts.speak({
    text,
    language: nativeLang ?? 'es-AR',
    rate: 1.0,
    pitch: PITCH[player % PITCH.length],
    volume,
    queueStrategy: 'Add',
  });
}

const native = Capacitor.isNativePlatform();

export function speak(text: string, player: number, volume: number): void {
  if (native) nativeSpeak(text, player, volume).catch(() => {});
  else webSpeak(text, player, volume);
}

export function stopSpeaking(): void {
  if (native) nativeTts?.then((t) => t.cancel()).catch(() => {});
  else window.speechSynthesis?.cancel();
}
