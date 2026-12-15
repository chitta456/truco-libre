import { Capacitor } from '@capacitor/core';
import { API_VERSION, APP_VERSION, isNewer, NET_VERSION } from './compat';
import { SERVER_URL } from './account/config';

/** La ficha de Trucardo en Play (en la app de celular el botón "Actualizar" va ahí). */
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.trucardo.app';

/** Qué parte de lo online ya no anda con esta versión: red = juego en red; api = la cuenta en el servidor. */
export type Outdated = { red: boolean; api: boolean };
export const UP_TO_DATE: Outdated = { red: false, api: false };

/** Lo que dijo el servidor: qué ya no anda (bloquea) y la última versión si es más nueva que esta (solo sugiere). */
export type Check = Outdated & { latest: string | null };

/** Compara lo que publica el servidor (GET /version: { ultima, red, api }) con esta versión. Sin datos = al día. */
export function outdatedFrom(data: unknown, mine = APP_VERSION): Check {
  if (typeof data !== 'object' || data === null) return { ...UP_TO_DATE, latest: null };
  const d = data as Record<string, unknown>;
  const newer = (x: unknown, v: number) => typeof x === 'number' && Number.isFinite(x) && x > v;
  const latest = typeof d.ultima === 'string' && /^\d+(\.\d+)*$/.test(d.ultima) && isNewer(d.ultima, mine) ? d.ultima : null;
  return { red: newer(d.red, NET_VERSION), api: newer(d.api, API_VERSION), latest };
}

/** Pregunta al servidor. null = no se pudo saber (sin internet, servidor viejo sin /version, etc.). */
export async function fetchOutdated(base = SERVER_URL): Promise<Check | null> {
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
