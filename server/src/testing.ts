/** Ayudas para los tests del servidor: una D1 de mentira con SQLite en memoria y tokens firmados con claves propias. */
import { DatabaseSync } from 'node:sqlite';
import type { D1, D1Statement } from './cuentas';
import type { PublicJwk } from './token';

export function memoryD1(): D1 & { sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  return {
    sqlite,
    prepare(sql: string): D1Statement {
      let args: unknown[] = [];
      const st: D1Statement = {
        bind(...values) {
          args = values;
          return st;
        },
        async first<T>() {
          return (sqlite.prepare(sql).get(...(args as never[])) as T | undefined) ?? null;
        },
        async all<T>() {
          return { results: sqlite.prepare(sql).all(...(args as never[])) as T[] };
        },
        async run() {
          const r = sqlite.prepare(sql).run(...(args as never[]));
          return { meta: { changes: Number(r.changes) } };
        },
      };
      return st;
    },
  };
}

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Un "Google" propio: claves para firmar tokens como los de Firebase. */
export async function fakeGoogle(kid = 'clave-1') {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as PublicJwk;
  const keys: PublicJwk[] = [{ ...jwk, kid, alg: 'RS256' }];
  async function sign(claims: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid, typ: 'JWT' }) {
    const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(data));
    return `${data}.${b64url(sig)}`;
  }
  /** Un token válido de Firebase para el proyecto, emitido en `now` (segundos). */
  const token = (uid: string, now: number, project = 'truco-libre') =>
    sign({ iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, iat: now, auth_time: now, exp: now + 3600 });
  return { keys: async () => keys, sign, token };
}
