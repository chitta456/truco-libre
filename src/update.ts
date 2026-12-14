import { Capacitor } from '@capacitor/core';
import { API_VERSION, NET_VERSION } from './compat';
import { FEEDBACK_URL } from './feedback';

/** La ficha de Trucardo en Play (en la app de celular el botón "Actualizar" va ahí). */
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.trucardo.app';

/** Qué parte de lo online ya no anda con esta versión: red = juego en red; api = la cuenta en el servidor. */
export type Outdated = { red: boolean; api: boolean };
export const UP_TO_DATE: Outdated = { red: false, api: false };

/** Compara lo que publica el servidor (GET /version: { red, api }) con lo de esta versión. Sin datos = al día. */
export function outdatedFrom(data: unknown): Outdated {
  if (typeof data !== 'object' || data === null) return UP_TO_DATE;
  const d = data as Record<string, unknown>;
  const newer = (x: unknown, mine: number) => typeof x === 'number' && Number.isFinite(x) && x > mine;
  return { red: newer(d.red, NET_VERSION), api: newer(d.api, API_VERSION) };
}

/** Pregunta al servidor. null = no se pudo saber (sin internet, servidor viejo sin /version, etc.). */
export async function fetchOutdated(base = FEEDBACK_URL): Promise<Outdated | null> {
  if (!base) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(`${base.replace(/\/+$/, '')}/version`, { signal: ctrl.signal });
    if (!r.ok) return null;
    return outdatedFrom(await r.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** En la app de celular se actualiza desde Play; en la web alcanza con recargar. */
export const inApp = (): boolean => Capacitor.isNativePlatform();
