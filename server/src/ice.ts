/**
 * GET /red/ice -> { iceServers, ttl }: por dónde se conectan los celulares (STUN) y, si no pueden directo (datos
 * móviles), el TURN de Cloudflare que les pasa los datos. Las credenciales vencen; la clave no sale del servidor:
 *   TURN_KEY_ID         (texto)   id de la clave TURN
 *   TURN_KEY_API_TOKEN  (secreto) la clave
 * Sin la clave: lista vacía, y la app usa los servidores públicos de siempre. Si Cloudflare no contesta: 503 (ídem, y la
 * app vuelve a pedir enseguida).
 * ICE_LIMITER (Rate Limiting de Workers), por IP. Holgado: con datos móviles muchos salen por la misma IP.
 */
/** Cuánto valen (s). La app pide otras a la mitad (src/net/ice.ts). */
export const ICE_TTL = 2 * 3600;

export interface IceEnv {
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  ICE_LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

/** Con todas las direcciones el navegador tarda más: una por UDP y dos por TCP para redes que bloquean lo demás. */
const KEEP = new Set([
  'stun:stun.cloudflare.com:3478',
  'turn:turn.cloudflare.com:3478?transport=udp',
  'turn:turn.cloudflare.com:80?transport=tcp',
  'turns:turn.cloudflare.com:443?transport=tcp',
]);

/** Solo lo que sirve de la respuesta de Cloudflare (si cambian las direcciones, quedan todas). */
export function pickServers(data: unknown): IceServer[] {
  const list = (data as { iceServers?: unknown } | null)?.iceServers;
  if (!Array.isArray(list)) return [];
  return list.flatMap((s: { urls?: unknown; username?: unknown; credential?: unknown } | null) => {
    const all = (Array.isArray(s?.urls) ? s.urls : [s?.urls]).filter((u): u is string => typeof u === 'string');
    const urls = all.some((u) => KEEP.has(u)) ? all.filter((u) => KEEP.has(u)) : all;
    if (!urls.length) return [];
    return [{ urls, ...(typeof s?.username === 'string' && typeof s.credential === 'string' ? { username: s.username, credential: s.credential } : {}) }];
  });
}

async function turnServers(env: IceEnv, fetcher: typeof fetch): Promise<IceServer[] | null> {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return [];
  try {
    const r = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID.trim())}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: ICE_TTL }),
      signal: AbortSignal.timeout(4000),
    });
    const list = r.ok ? pickServers(await r.json()) : [];
    if (list.length) return list;
    console.error('turn', r.status);
  } catch (e) {
    console.error('turn', e);
  }
  return null;
}

export async function handleIce(request: Request, env: IceEnv, origins: string[], fetcher: typeof fetch = fetch): Promise<Response> {
  const origin = request.headers.get('Origin') ?? '';
  if (!origins.includes(origin)) return new Response('origen no permitido', { status: 403 });
  const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'GET') return new Response('{"error":"método"}', { status: 405, headers });
  if (env.ICE_LIMITER) {
    const { success } = await env.ICE_LIMITER.limit({ key: `ice:${request.headers.get('CF-Connecting-IP') ?? ''}` });
    if (!success) return new Response('{"error":"muchos pedidos"}', { status: 429, headers });
  }
  const iceServers = await turnServers(env, fetcher);
  if (!iceServers) return new Response('{"error":"turn"}', { status: 503, headers });
  return new Response(JSON.stringify({ iceServers, ttl: ICE_TTL }), { status: 200, headers });
}
