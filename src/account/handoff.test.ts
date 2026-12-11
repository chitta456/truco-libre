import { describe, expect, it } from 'vitest';
import { handleAccount } from '../../server/src/cuentas';
import { memoryD1 } from '../../server/src/testing';
import { CANCELLED, dropToken, googleUrl, newLogin, parseReturn, pickToken, seal, tokenNonce, unseal } from './handoff';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fakeToken = (nonce: string) => `${b64({ alg: 'RS256' })}.${b64({ sub: '123', nonce, name: 'Ana Pérez' })}.firma`;

/** fetch contra el Worker de verdad (con D1 imitada). */
function server() {
  const db = memoryD1();
  const send = (async (url: string, init: RequestInit) => {
    const req = new Request(url, { ...init, headers: { ...(init.headers as Record<string, string>), Origin: 'https://chitta456.github.io' } });
    return handleAccount(req, { DB: db }, ['https://chitta456.github.io'], { keys: async () => [], now: () => Date.now() });
  }) as unknown as typeof fetch;
  return send;
}

describe('entrar desde el ícono del iPhone (traspaso)', () => {
  it('la URL de Google pide el token con nonce y lleva id y clave en el state', () => {
    const p = newLogin();
    const u = new URL(googleUrl(p, 'https://chitta456.github.io/truco-libre/', 'cliente'));
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      client_id: 'cliente',
      redirect_uri: 'https://chitta456.github.io/truco-libre/',
      response_type: 'id_token',
      nonce: p.nonce,
      state: `${p.id}.${p.key}`,
    });
  });

  it('lee la vuelta de Google (token o cancelado) y no confunde otros #', () => {
    const p = newLogin();
    expect(parseReturn(`#state=${p.id}.${p.key}&id_token=abc&authuser=0`)).toEqual({ id: p.id, key: p.key, idToken: 'abc', error: null });
    expect(parseReturn(`#error=access_denied&state=${p.id}.${p.key}`)).toMatchObject({ idToken: null, error: 'access_denied' });
    expect(parseReturn('')).toBeNull();
    expect(parseReturn('#reglas')).toBeNull();
    expect(parseReturn(`#state=${p.id}.${p.key}`)).toBeNull();
    expect(parseReturn('#state=corto.clave&id_token=abc')).toBeNull();
  });

  it('cifra y descifra; con otra clave no se puede leer', async () => {
    const a = newLogin();
    const b = newLogin();
    const data = await seal(a.key, 'hola');
    expect(data).not.toContain('hola');
    expect(await unseal(a.key, data)).toBe('hola');
    await expect(unseal(b.key, data)).rejects.toThrow();
    expect(tokenNonce(fakeToken('n1'))).toBe('n1');
    expect(tokenNonce('basura')).toBeNull();
  });

  it('de punta a punta: la página deja el token, la app lo retira una vez y revisa el nonce', async () => {
    const send = server();
    const p = newLogin();
    expect(await pickToken('https://srv.example/cuenta', p, send)).toBeNull();
    const token = fakeToken(p.nonce);
    const ret = parseReturn(`#state=${p.id}.${p.key}&id_token=${token}`)!;
    expect(await dropToken('https://srv.example/cuenta', ret, send)).toBe(true);
    expect(await pickToken('https://srv.example/cuenta', p, send)).toBe(token);
    expect(await pickToken('https://srv.example/cuenta', p, send)).toBeNull();

    // Canceló en Google: la app deja de esperar.
    const q = newLogin();
    await dropToken('https://srv.example/cuenta', parseReturn(`#error=access_denied&state=${q.id}.${q.key}`)!, send);
    expect(await pickToken('https://srv.example/cuenta', q, send)).toBe(CANCELLED);

    // Un token con otro nonce no se usa.
    const r = newLogin();
    await dropToken('https://srv.example/cuenta', parseReturn(`#state=${r.id}.${r.key}&id_token=${fakeToken('otro')}`)!, send);
    await expect(pickToken('https://srv.example/cuenta', r, send)).rejects.toThrow();
  });

  it('sin internet: dejarlo dice false y retirarlo sigue esperando', async () => {
    const off = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const p = newLogin();
    expect(await dropToken('https://srv.example/cuenta', parseReturn(`#state=${p.id}.${p.key}&id_token=x`)!, off)).toBe(false);
    expect(await pickToken('https://srv.example/cuenta', p, off)).toBeNull();
  });
});
