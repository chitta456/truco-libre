import { Capacitor } from '@capacitor/core';
import { voiceReport } from './audio/voice';
import { routeReport } from './net/route';
import { perfReport } from './perf';
import { read, write } from './storage';

/**
 * "¿Algo que debamos mejorar?": el mensaje va a nuestro servidor (Cloudflare Worker, server/src/reportes.js), que lo manda
 * por mail. La app no sabe a qué mail: eso vive en el servidor. La dirección llega al compilar en VITE_FEEDBACK_URL
 * (en GitHub Actions, del secret FEEDBACK_URL; para probar, un servidor local). Vacía = el botón no aparece.
 */
export const FEEDBACK_URL: string = import.meta.env.VITE_FEEDBACK_URL || '';

/** Lo que se manda (el servidor valida los mismos límites). */
export interface Report {
  message: string;
  /** Nombre o contacto, si quiere que le respondan. */
  contact: string;
  /** Datos para encontrar el error: versión, celular, pantalla, modo de juego… (nada personal). */
  meta: Record<string, string>;
  /** Cuándo lo escribió (ISO). */
  at: string;
  /** Campo trampa para robots: una persona nunca lo llena. */
  website?: string;
}

export const MAX_MESSAGE = 2000;
export const MAX_CONTACT = 200;
const MAX_PENDING = 20;

/** Versión, plataforma, navegador y pantalla, más lo que agregue quien llama (modo de juego, mano…). */
export function reportMeta(extra: Record<string, string> = {}): Record<string, string> {
  return {
    version: `${__APP_VERSION__} (${__BUILD_ID__})`,
    plataforma: Capacitor.getPlatform(),
    navegador: navigator.userAgent,
    pantalla: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
    idioma: navigator.language,
    // 22/12/2026 (Galaxy A06: lento y sin voz en la app): cómo anda la voz y cómo rinde en ESTE dispositivo.
    voz: voiceReport(),
    rendimiento: perfReport(),
    // 0.3.0: si se encontraron por el servidor propio o el de respaldo, y si los datos van directo o por TURN.
    conexion: routeReport(),
    ...extra,
  };
}

/** ok: llegó. offline: sin internet o el servidor no anda (se guarda y se reintenta). rejected: el servidor no lo aceptó. */
export type SendResult = 'ok' | 'offline' | 'rejected';

export async function sendReport(r: Report, url = FEEDBACK_URL): Promise<SendResult> {
  if (!url) return 'offline';
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) });
    if (res.ok) return 'ok';
    // 429 (muchos seguidos) o 5xx: se reintenta más tarde; el resto (mal armado) no va a andar nunca.
    return res.status === 429 || res.status >= 500 ? 'offline' : 'rejected';
  } catch {
    return 'offline';
  }
}

export function pendingReports(): Report[] {
  const p = read<Report[]>('feedback');
  return Array.isArray(p) ? p : [];
}

/** Guarda un reporte para mandarlo cuando haya internet. */
export function queueReport(r: Report): void {
  write('feedback', [...pendingReports(), r].slice(-MAX_PENDING));
}

let flushing: Promise<void> | null = null;

/**
 * Manda los que quedaron pendientes (al abrir la app y al volver internet). Uno a la vez: si ya está mandando,
 * devuelve ese mismo intento (si no, se mandarían repetidos).
 */
export function flushReports(url = FEEDBACK_URL): Promise<void> {
  if (!url) return Promise.resolve();
  flushing ??= (async () => {
    const done = new Set<string>();
    for (const r of pendingReports()) {
      if ((await sendReport(r, url)) === 'offline') break;
      done.add(reportId(r));
    }
    // Se vuelve a leer: mientras tanto pudo guardarse otro.
    const left = pendingReports().filter((r) => !done.has(reportId(r)));
    write('feedback', left.length ? left : null);
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

const reportId = (r: Report) => `${r.at}|${r.message}`;
