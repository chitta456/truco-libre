import { GOOGLE_WEB_CLIENT_ID } from './config';

/**
 * Entrar con Google desde el ícono de la pantalla de inicio del iPhone (web app instalada). Ahí la ventana de Google
 * se abre en Safari, que no comparte nada con la app, y el popup de Firebase se queda esperando para siempre. Así:
 * 1. La app arma un login pendiente (id + clave + nonce, guardado en 'login') y abre Google en otra ventana, que
 *    vuelve a la misma página con el token de Google en el # (response_type=id_token; el state lleva id y clave).
 * 2. Esa página (en Safari) cifra el token con la clave y lo deja en el servidor (/cuenta/traspaso), que no puede
 *    leerlo. Dice "Listo, volvé a Truco Libre".
 * 3. La app lo retira (/cuenta/traspaso/buscar, una sola vez), lo descifra, revisa el nonce y entra a Firebase con
 *    ese token (como en Android).
 * Si no se pudo abrir otra ventana, la app misma va a Google (here) y a la vuelta usa el token directo.
 * Requiere la dirección de la página en "URIs de redireccionamiento autorizados" del cliente web de Google.
 */

export interface PendingLogin {
  id: string;
  key: string;
  nonce: string;
  at: number;
  /** La app misma fue a Google (no se pudo abrir otra ventana): a la vuelta usa el token directo. */
  here?: boolean;
}

export interface GoogleReturn {
  id: string;
  key: string;
  idToken: string | null;
  /** Lo que dijo Google si no hay token (por ejemplo access_denied: canceló). */
  error: string | null;
}

/** Cuánto se espera la vuelta de Google. */
export const LOGIN_TTL = 10 * 60_000;
/** Lo que se deja en el servidor si el jugador canceló en Google (para que la app deje de esperar). */
export const CANCELLED = '!cancelado';

export function isIosHomeScreen(): boolean {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
function b64url(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function newLogin(now = Date.now()): PendingLogin {
  return { id: hex(random(16)), key: b64url(random(32)), nonce: hex(random(16)), at: now };
}

/** La dirección de la ventana de Google. redirectUri = esta misma página (sin # ni ?). */
export function googleUrl(p: PendingLogin, redirectUri: string, clientId = GOOGLE_WEB_CLIENT_ID): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'id_token',
    scope: 'openid profile',
    nonce: p.nonce,
    state: `${p.id}.${p.key}`,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Lo que trae el # cuando vuelve de Google, o null si no es eso. */
export function parseReturn(hash: string): GoogleReturn | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const m = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/.exec(q.get('state') ?? '');
  if (!m) return null;
  const idToken = q.get('id_token');
  const error = q.get('error');
  if (!idToken && !error) return null;
  return { id: m[1], key: m[2], idToken, error: idToken ? null : error };
}

async function aes(key: string, use: KeyUsage): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromB64url(key), 'AES-GCM', false, [use]);
}

export async function seal(key: string, text: string): Promise<string> {
  const iv = random(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key, 'encrypt'), new TextEncoder().encode(text)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64url(out);
}

export async function unseal(key: string, data: string): Promise<string> {
  const b = fromB64url(data);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aes(key, 'decrypt'), b.slice(12));
  return new TextDecoder().decode(pt);
}

/** El nonce que trae un token de Google (sin verificar la firma: eso lo hace Firebase). */
export function tokenNonce(idToken: string): string | null {
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(idToken.split('.')[1] ?? ''))) as { nonce?: unknown };
    return typeof payload.nonce === 'string' ? payload.nonce : null;
  } catch {
    return null;
  }
}

type Send = typeof fetch;
const post = (send: Send, url: string, body: unknown) =>
  send(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Paso 2: la página de vuelta deja el token cifrado. false = no se pudo (sin internet o el servidor no anda). */
export async function dropToken(baseUrl: string, ret: GoogleReturn, send: Send = (...a) => fetch(...a)): Promise<boolean> {
  try {
    const data = await seal(ret.key, ret.idToken ?? CANCELLED);
    return (await post(send, `${baseUrl}/traspaso`, { id: ret.id, data })).ok;
  } catch {
    return false;
  }
}

/**
 * Paso 3: el token (ya revisado), CANCELLED si canceló en Google, o null si todavía no llegó (o no hay internet).
 * Tira un error si llegó algo que no corresponde a este login.
 */
export async function pickToken(baseUrl: string, p: PendingLogin, send: Send = (...a) => fetch(...a)): Promise<string | null> {
  let data: unknown;
  try {
    const res = await post(send, `${baseUrl}/traspaso/buscar`, { id: p.id });
    if (!res.ok) return null;
    data = ((await res.json()) as { data?: unknown }).data;
  } catch {
    return null;
  }
  if (typeof data !== 'string') return null;
  const text = await unseal(p.key, data);
  if (text === CANCELLED) return CANCELLED;
  if (tokenNonce(text) !== p.nonce) throw new Error('El token de Google no es de este pedido');
  return text;
}

/** Si al abrir la página llegó la vuelta de Google en esta misma app (ver main.tsx). */
let arrived: GoogleReturn | null = null;
export function setArrived(r: GoogleReturn | null): void {
  arrived = r;
}
export function takeArrived(): GoogleReturn | null {
  const r = arrived;
  arrived = null;
  return r;
}
