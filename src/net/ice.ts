import { SERVER_URL } from '../account/config';

/**
 * Por dónde se conectan los celulares (WebRTC). El servidor da credenciales TURN que vencen (server/src/ice.ts); se
 * guardan en memoria y se renuevan a la mitad. Sin ellas se usa lo público de siempre: STUN de Google y TURN de PeerJS.
 */
const GOOGLE: RTCIceServer = { urls: 'stun:stun.l.google.com:19302' };
/** Lo mismo que trae PeerJS si no se le dice nada. */
const PUBLIC: RTCIceServer[] = [
  GOOGLE,
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];
const TIMEOUT_MS = 5000;
/** Cuándo volver a preguntar: el servidor no tiene TURN, o falló (sin internet, muchos pedidos). */
const NONE_MS = 30 * 60_000;
const ERROR_MS = 20_000;

let own: { servers: RTCIceServer[]; renewAt: number; expiresAt: number } | null = null;
let nextTry = 0;
let loading: Promise<void> | null = null;

export function iceConfig(now = Date.now()): RTCConfiguration {
  return { iceServers: own && own.expiresAt > now ? [...own.servers, GOOGLE] : PUBLIC };
}

/** Pide credenciales si hacen falta. Nunca falla: sin ellas se sigue con lo público. */
export function loadIce(base = SERVER_URL): Promise<void> {
  const now = Date.now();
  if (!base || now < (own?.renewAt ?? 0) || now < nextTry) return Promise.resolve();
  loading ??= (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(new URL('/red/ice', base), { signal: ctrl.signal });
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as { iceServers?: RTCIceServer[]; ttl?: number } | null;
      const ttl = typeof d?.ttl === 'number' && d.ttl > 0 ? d.ttl * 1000 : 0;
      // Sin TURN (falta la clave en el servidor) conviene lo público.
      if (ttl && Array.isArray(d?.iceServers) && d.iceServers.some((s) => s?.credential))
        own = { servers: d.iceServers, renewAt: now + ttl / 2, expiresAt: now + ttl };
      else nextTry = now + NONE_MS;
    } catch {
      // Sin internet o servidor caído: se prueba de nuevo en la próxima conexión, con un respiro.
      nextTry = Date.now() + ERROR_MS;
    } finally {
      clearTimeout(timer);
      loading = null;
    }
  })();
  return loading;
}

/** Para los tests. */
export function resetIce(): void {
  own = null;
  nextTry = 0;
  loading = null;
}
