import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_VERSION, NET_VERSION } from './compat';
import { fetchOutdated, outdatedFrom } from './update';

describe('cartel de actualizar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('compara lo que publica el servidor con esta versión', () => {
    expect(outdatedFrom({ red: NET_VERSION, api: API_VERSION })).toEqual({ red: false, api: false });
    expect(outdatedFrom({ red: NET_VERSION + 1, api: API_VERSION })).toEqual({ red: true, api: false });
    expect(outdatedFrom({ red: NET_VERSION, api: API_VERSION + 1 })).toEqual({ red: false, api: true });
    // Una app más nueva que el servidor (la de prueba) no pide nada.
    expect(outdatedFrom({ red: NET_VERSION - 1, api: API_VERSION - 1 })).toEqual({ red: false, api: false });
    // El servidor de antes (sin /version) contesta { ok, servicio }: sin datos = al día.
    expect(outdatedFrom({ ok: true, servicio: 'reportes de Trucardo' })).toEqual({ red: false, api: false });
    expect(outdatedFrom(null)).toEqual({ red: false, api: false });
    expect(outdatedFrom({ red: '99' })).toEqual({ red: false, api: false });
  });

  it('pregunta en /version y, si falla, no sabe', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ red: NET_VERSION + 1, api: API_VERSION })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchOutdated('https://api.ejemplo/')).toEqual({ red: true, api: false });
    expect(fetchMock).toHaveBeenCalledWith('https://api.ejemplo/version', expect.anything());
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    expect(await fetchOutdated('https://api.ejemplo')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('sin internet'))));
    expect(await fetchOutdated('https://api.ejemplo')).toBeNull();
    expect(await fetchOutdated('')).toBeNull();
  });
});
