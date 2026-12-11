/**
 * El Worker de Cloudflare de Truco Libre: reportes ("¿Algo que debamos mejorar?") y cuentas (/cuenta…).
 * Se arma en un solo archivo con `npm run build:server` -> server/worker.js (ese es el que se pega en el panel).
 */
import { handleAccount, type AccountEnv } from './cuentas';
import { ALLOWED_ORIGINS, handle as handleReport } from './reportes.js';

export default {
  fetch(request: Request, env: AccountEnv & Parameters<typeof handleReport>[1]): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/cuenta' || path.startsWith('/cuenta/')) return handleAccount(request, env, ALLOWED_ORIGINS);
    return handleReport(request, env);
  },
};
