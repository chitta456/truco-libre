import type { PeerOptions } from 'peerjs';
import { SERVER_URL } from '../account/config';
import { HEARTBEAT_MS } from './heartbeat';

/**
 * Los servidores de encuentro, en el orden en que se prueban (0.3.0, docs/PLAN-0.3.0.md):
 * - propio: nuestro Worker (server/src/sala.ts), una sala por código. Falta si la app se compila sin servidor.
 * - respaldo: el público de PeerJS (0.peerjs.com). El que crea la sala se anota también ahí: sirve si el nuestro se cae
 *   y para que las versiones anteriores, que solo conocen ese, encuentren la sala y vean que tienen que actualizar.
 * Para pruebas locales: VITE_PEER_HOST / VITE_PEER_PORT / VITE_PEER_PATH / VITE_PEER_SECURE cambian el de respaldo.
 */
export interface Place {
  kind: 'propio' | 'respaldo';
  /** Lo que PeerJS necesita para hablar con ese servidor. */
  options(code: string): PeerOptions;
}

export function ownPlace(base: string): Place | null {
  if (!base) return null;
  const url = new URL(base);
  const secure = url.protocol === 'https:';
  return {
    kind: 'propio',
    options: (code) => ({
      host: url.hostname,
      port: Number(url.port) || (secure ? 443 : 80),
      path: `/sala/${code}/`,
      secure,
      pingInterval: HEARTBEAT_MS,
    }),
  };
}

function backupPlace(): Place {
  const env = import.meta.env;
  return {
    kind: 'respaldo',
    options: () =>
      env.VITE_PEER_HOST
        ? {
            host: env.VITE_PEER_HOST as string,
            port: Number(env.VITE_PEER_PORT || 9000),
            path: (env.VITE_PEER_PATH as string) || '/',
            secure: env.VITE_PEER_SECURE === 'true',
          }
        : {},
  };
}

export function places(): Place[] {
  const own = ownPlace(SERVER_URL);
  return own ? [own, backupPlace()] : [backupPlace()];
}
