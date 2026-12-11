import { describe, expect, it } from 'vitest';
import { fakeGoogle } from './testing';
import { verifyIdToken } from './token';

const NOW = 1_800_000_000;

describe('tokens de Firebase', () => {
  it('acepta uno bueno y devuelve el uid', async () => {
    const g = await fakeGoogle();
    expect(await verifyIdToken(await g.token('uid-ana', NOW), 'truco-libre', g.keys, NOW + 10)).toBe('uid-ana');
  });

  it('rechaza vencido, de otro proyecto, firmado por otro o mal armado', async () => {
    const g = await fakeGoogle();
    const other = await fakeGoogle();
    expect(await verifyIdToken(await g.token('a', NOW), 'truco-libre', g.keys, NOW + 7200)).toBeNull();
    expect(await verifyIdToken(await g.token('a', NOW, 'otro'), 'truco-libre', g.keys, NOW)).toBeNull();
    expect(await verifyIdToken(await other.token('a', NOW), 'truco-libre', g.keys, NOW)).toBeNull();
    expect(await verifyIdToken('no.es.token', 'truco-libre', g.keys, NOW)).toBeNull();
    expect(await verifyIdToken('', 'truco-libre', g.keys, NOW)).toBeNull();
    const none = await g.sign({ iss: 'https://securetoken.google.com/truco-libre', aud: 'truco-libre', sub: 'a', iat: NOW, exp: NOW + 60 }, { alg: 'none', kid: 'clave-1' });
    expect(await verifyIdToken(none, 'truco-libre', g.keys, NOW)).toBeNull();
    const sinSub = await g.sign({ iss: 'https://securetoken.google.com/truco-libre', aud: 'truco-libre', iat: NOW, exp: NOW + 60 });
    expect(await verifyIdToken(sinSub, 'truco-libre', g.keys, NOW)).toBeNull();
  });

  it('un token cambiado a mano ya no vale', async () => {
    const g = await fakeGoogle();
    const [h, , s] = (await g.token('ana', NOW)).split('.');
    const fake = btoa(JSON.stringify({ iss: 'https://securetoken.google.com/truco-libre', aud: 'truco-libre', sub: 'admin', iat: NOW, exp: NOW + 60 }))
      .replace(/=+$/, '');
    expect(await verifyIdToken(`${h}.${fake}.${s}`, 'truco-libre', g.keys, NOW)).toBeNull();
  });
});
