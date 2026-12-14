import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_VERSION, APP_VERSION, isNewer, NET_VERSION } from './compat';
import { fetchOutdated, outdatedFrom } from './update';

describe('cartel de actualizar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('compara lo que publica el servidor con esta versión', () => {
    expect(outdatedFrom({ red: NET_VERSION, api: API_VERSION })).toEqual({ red: false, api: false, latest: null });
    expect(outdatedFrom({ red: NET_VERSION + 1, api: API_VERSION })).toEqual({ red: true, api: false, latest: null });
    expect(outdatedFrom({ red: NET_VERSION, api: API_VERSION + 1 })).toEqual({ red: false, api: true, latest: null });
    // Una app más nueva que el servidor (la de prueba) no pide nada.
    expect(outdatedFrom({ red: NET_VERSION - 1, api: API_VERSION - 1 })).toEqual({ red: false, api: false, latest: null });
    // El servidor de antes (sin /version) contesta { ok, servicio }: sin datos = al día.
    expect(outdatedFrom({ ok: true, servicio: 'reportes de Trucardo' })).toEqual({ red: false, api: false, latest: null });
    expect(outdatedFrom(null)).toEqual({ red: false, api: false, latest: null });
    expect(outdatedFrom({ red: '99' })).toEqual({ red: false, api: false, latest: null });
  });

  it('versión nueva lanzada: solo la sugiere', () => {
    expect(isNewer('0.2.0', '0.1.0')).toBe(true);
    expect(isNewer('0.10.0', '0.9.5')).toBe(true);
    expect(isNewer('1.0', '0.99.99')).toBe(true);
    expect(isNewer('0.1.0', '0.1.0')).toBe(false);
    expect(isNewer('0.1.0', '0.2.0')).toBe(false);
    const base = { red: NET_VERSION, api: API_VERSION };
    expect(outdatedFrom({ ...base, ultima: '0.2.0' }, '0.1.0')).toEqual({ red: false, api: false, latest: '0.2.0' });
    expect(outdatedFrom({ ...base, ultima: '0.1.0' }, '0.1.0').latest).toBeNull();
    // La de prueba puede ser más nueva que la lanzada: nada.
    expect(outdatedFrom({ ...base, ultima: '0.1.0' }, '0.2.0').latest).toBeNull();
    expect(outdatedFrom({ ...base, ultima: '<b>9</b>' }, '0.1.0').latest).toBeNull();
    expect(outdatedFrom({ ...base, ultima: APP_VERSION }).latest).toBeNull();
  });

  it('pregunta en /version y, si falla, no sabe', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ red: NET_VERSION + 1, api: API_VERSION })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchOutdated('https://api.ejemplo/')).toEqual({ red: true, api: false, latest: null });
    expect(fetchMock).toHaveBeenCalledWith('https://api.ejemplo/version', expect.anything());
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    expect(await fetchOutdated('https://api.ejemplo')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('sin internet'))));
    expect(await fetchOutdated('https://api.ejemplo')).toBeNull();
    expect(await fetchOutdated('')).toBeNull();
  });
});
