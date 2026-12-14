import { describe, expect, it } from 'vitest';
import { API_VERSION, APP_VERSION, NET_VERSION } from '../../src/compat';
import worker from './index';

const env = {} as Parameters<typeof worker.fetch>[1];

describe('servidor: GET /version', () => {
  it('publica las versiones de lo online, con CORS para la app', async () => {
    const r = await worker.fetch(new Request('https://api.ejemplo/version', { headers: { Origin: 'https://trucardo.com.ar' } }), env);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://trucardo.com.ar');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(await r.json()).toEqual({ ultima: APP_VERSION, red: NET_VERSION, api: API_VERSION });
  });

  it('desde la app de Android (https://localhost) también', async () => {
    const r = await worker.fetch(new Request('https://api.ejemplo/version', { headers: { Origin: 'https://localhost' } }), env);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
  });

  it('un origen desconocido no recibe nada', async () => {
    const r = await worker.fetch(new Request('https://api.ejemplo/version', { headers: { Origin: 'https://otro.com' } }), env);
    expect(r.status).toBe(403);
  });
});
