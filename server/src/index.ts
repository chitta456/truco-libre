/**
 * El Worker de Cloudflare de Trucardo: reportes ("¿Algo que debamos mejorar?") y cuentas (/cuenta…).
 * Se arma en un solo archivo con `npm run build:server` -> server/worker.js (ese es el que se pega en el panel).
 */
import { API_VERSION, APP_VERSION, NET_VERSION } from '../../src/compat';
import { handleAccount, type AccountEnv } from './cuentas';
import { ALLOWED_ORIGINS, cors, handle as handleReport } from './reportes.js';

/**
 * GET /version: la última versión lanzada (ultima) y las versiones de lo online (red, api). Una app más vieja que
 * ultima ve un cartelito que sugiere actualizar; una con red o api más bajos, el cartel que bloquea lo online
 * (src/update.ts). Por eso este worker.js se pega el día del lanzamiento,
 * después de publicar en Play (LANZAMIENTO.md).
 */
export function versionReply(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'OPTIONS') return null;
  const origin = request.headers.get('Origin');
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return null;
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify({ ultima: APP_VERSION, red: NET_VERSION, api: API_VERSION }), { status: 200, headers });
}

export default {
  fetch(request: Request, env: AccountEnv & Parameters<typeof handleReport>[1]): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/cuenta' || path.startsWith('/cuenta/')) return handleAccount(request, env, ALLOWED_ORIGINS);
    if (path === '/version') {
      const r = versionReply(request);
      if (r) return Promise.resolve(r);
    }
    return handleReport(request, env);
  },
};
