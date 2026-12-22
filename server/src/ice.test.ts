import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleIce, ICE_TTL } from './ice';
import worker from './index';

const ORIGIN = 'https://trucardo.com.ar';
const ask = (init: RequestInit = {}, origin = ORIGIN) => new Request('https://api.prueba/red/ice', { ...init, headers: { Origin: origin } });
const env = { TURN_KEY_ID: 'clave', TURN_KEY_API_TOKEN: 'secreto' };
/** Lo que contesta Cloudflare (documentación de Realtime TURN, 12/2026). */
const reply = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:53?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turn:turn.cloudflare.com:80?transport=tcp',
        'turns:turn.cloudflare.com:5349?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u',
      credential: 'c',
    },
  ],
};

afterEach(() => vi.restoreAllMocks());

describe('/red/ice', () => {
  it('pide credenciales que vencen y manda solo lo necesario, sin la clave', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json(reply, { status: 201 }));
    const r = await handleIce(ask(), env, [ORIGIN], fetcher as never);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/clave/credentials/generate-ice-servers');
    expect(init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer secreto' }, body: JSON.stringify({ ttl: ICE_TTL }) });
    const text = await r.text();
    expect(text).not.toContain('secreto');
    expect(JSON.parse(text)).toEqual({
      ttl: ICE_TTL,
      iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478'] },
        {
          urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'],
          username: 'u',
          credential: 'c',
        },
      ],
    });
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });

  it('sin la clave, o si Cloudflare falla, contesta una lista vacía (la app usa lo público)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const never = vi.fn();
    expect(await (await handleIce(ask(), {}, [ORIGIN], never as never)).json()).toEqual({ iceServers: [], ttl: ICE_TTL });
    expect(never).not.toHaveBeenCalled();
    for (const bad of [async () => new Response('no', { status: 401 }), async () => new Response('<html>'), async () => Promise.reject(new Error('red')), async () => Response.json({ iceServers: [null, {}, { urls: 5 }] })])
      expect(await (await handleIce(ask(), env, [ORIGIN], bad as never)).json()).toEqual({ iceServers: [], ttl: ICE_TTL });
  });

  it('solo desde la app, solo GET, y con tope por IP si está configurado', async () => {
    expect((await handleIce(ask({}, 'https://otro.com'), env, [ORIGIN])).status).toBe(403);
    expect((await handleIce(ask({ method: 'POST' }), env, [ORIGIN])).status).toBe(405);
    expect((await handleIce(ask({ method: 'OPTIONS' }), env, [ORIGIN])).status).toBe(204);
    const limited = { ...env, ICE_LIMITER: { limit: async () => ({ success: false }) } };
    expect((await handleIce(ask(), limited, [ORIGIN])).status).toBe(429);
    expect((await worker.fetch(ask(), {} as never)).status).toBe(200);
  });
});
