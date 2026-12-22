import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { iceConfig, loadIce, resetIce } from './ice';
import { routeOf } from './route';
import { ownPlace } from './servers';

const BASE = 'https://api.prueba';
const TTL = 6 * 3600;
const turn = { urls: ['turn:t'], username: 'u', credential: 'c' };
const urls = () => (iceConfig().iceServers ?? []).flatMap((s) => s.urls);
let fetcher: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetIce();
  vi.useFakeTimers();
  fetcher = vi.fn(async () => Response.json({ iceServers: [turn], ttl: TTL }));
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('credenciales TURN', () => {
  it('se piden una vez, se renuevan a la mitad y vencidas no se usan', async () => {
    await Promise.all([loadIce(BASE), loadIce(BASE)]);
    await loadIce(BASE);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(urls()).toContain('turn:t');
    vi.advanceTimersByTime((TTL / 2) * 1000);
    await loadIce(BASE);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(TTL * 1000);
    expect(urls()).not.toContain('turn:t');
    expect(urls().some((u) => u.startsWith('turn:'))).toBe(true);
  });

  it('sin TURN en el servidor usa lo público y no insiste', async () => {
    fetcher.mockImplementation(async () => Response.json({ iceServers: [], ttl: TTL }));
    await loadIce(BASE);
    await loadIce(BASE);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(urls()).toContain('stun:stun.l.google.com:19302');
  });

  it('sin internet (o sin servidor) no falla', async () => {
    fetcher.mockRejectedValue(new Error('red'));
    await expect(loadIce(BASE)).resolves.toBeUndefined();
    await expect(loadIce('')).resolves.toBeUndefined();
    vi.advanceTimersByTime(20_001);
    fetcher.mockImplementation(async () => new Response('no', { status: 429 }));
    await loadIce(BASE);
    vi.advanceTimersByTime(20_001);
    await loadIce(BASE);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

it('el servidor propio: una ruta por sala y latido cada 30 s', () => {
  expect(ownPlace('')).toBeNull();
  expect(ownPlace('https://api.trucardo.com.ar')!.options('ABCDE')).toEqual({ host: 'api.trucardo.com.ar', port: 443, path: '/sala/ABCDE/', secure: true, pingInterval: 30_000 });
  expect(ownPlace('http://localhost:8788')!.options('ABCDE')).toMatchObject({ port: 8788, secure: false });
});

it('por dónde van los datos', () => {
  const stats = (local: string, remote: string) => [
    { id: 'T', type: 'transport', selectedCandidatePairId: 'P' },
    { id: 'P', type: 'candidate-pair', localCandidateId: 'L', remoteCandidateId: 'R' },
    { id: 'L', type: 'local-candidate', candidateType: local },
    { id: 'R', type: 'remote-candidate', candidateType: remote },
  ];
  expect(routeOf(stats('host', 'host'))).toBe('misma red');
  expect(routeOf(stats('host', 'srflx'))).toBe('directa');
  expect(routeOf(stats('prflx', 'relay'))).toBe('TURN');
  expect(routeOf([])).toBe('?');
});
