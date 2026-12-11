/**
 * Verificación de los tokens de Firebase Authentication, sin dependencias (WebCrypto, anda igual en Workers y en
 * Node). Reglas de Firebase: firma RS256 con una de las claves públicas de Google, aud = id del proyecto,
 * iss = https://securetoken.google.com/<proyecto>, sin vencer y con sub (el uid del jugador).
 */

export const GOOGLE_KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface PublicJwk {
  kid?: string;
  kty?: string;
  n?: string;
  e?: string;
  alg?: string;
}

/** De dónde salen las claves (en los tests, unas propias). */
export type KeySource = () => Promise<PublicJwk[]>;

let cached: { keys: PublicJwk[]; until: number } | null = null;

/** Las claves públicas de Google, guardadas el tiempo que dice Cache-Control (cambian cada tantas horas). */
export async function googleKeys(fetcher: typeof fetch = fetch): Promise<PublicJwk[]> {
  const now = Date.now();
  if (cached && cached.until > now) return cached.keys;
  const res = await fetcher(GOOGLE_KEYS_URL);
  if (!res.ok) throw new Error(`claves de Google: ${res.status}`);
  const { keys } = (await res.json()) as { keys: PublicJwk[] };
  const age = /max-age=(\d+)/.exec(res.headers.get('Cache-Control') ?? '')?.[1];
  cached = { keys, until: now + (age ? Number(age) * 1000 : 3_600_000) };
  return keys;
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const decodeJson = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(fromBase64Url(part)));

/** Diferencia de reloj que se tolera, en segundos. */
const SKEW = 300;

/** El uid si el token es válido para este proyecto; si no, null. now en segundos. */
export async function verifyIdToken(token: string, projectId: string, keys: KeySource, now = Date.now() / 1000): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 8000) return null;
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = decodeJson(parts[0]);
    claims = decodeJson(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const jwk = (await keys()).find((k) => k.kid === header.kid);
  if (!jwk?.n || !jwk.e) return null;
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64Url(parts[2]), data))) return null;
  } catch {
    return null;
  }
  if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof claims.exp !== 'number' || claims.exp <= now - 60) return null;
  if (typeof claims.iat !== 'number' || claims.iat > now + SKEW) return null;
  if (typeof claims.auth_time === 'number' && claims.auth_time > now + SKEW) return null;
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128) return null;
  return claims.sub;
}
