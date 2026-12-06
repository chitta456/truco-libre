import type { Action, GameState, PlayerId } from '../engine/types';

/**
 * Juego en red: el que crea la sala (anfitrión) es el árbitro y corre el motor; el invitado manda sus jugadas y
 * recibe el estado. Subir NET_VERSION cuando cambie la forma de GameState o de los mensajes.
 */
export const NET_VERSION = 1;

/** El anfitrión es siempre el jugador 1 (índice 0); el invitado, el 2. */
export const HOST: PlayerId = 0;
export const GUEST: PlayerId = 1;

/** Sin I, O, 0 ni 1 para que no se confundan al dictarlo. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export function randomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  return code;
}

/** Normaliza lo que escribe la persona; null si no es un código válido. */
export function parseCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

export function peerId(code: string): string {
  return `truco-libre-${code}`;
}

export function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}?sala=${code}`;
}

export type Ready = [boolean, boolean];

export type GuestMsg =
  | { t: 'hello'; v: number; name: string; token: string }
  | { t: 'action'; action: Action }
  /** Listo para la siguiente mano (o la revancha). */
  | { t: 'ready' }
  | { t: 'bye' };

export type HostMsg =
  | { t: 'state'; state: GameState; ready: Ready }
  | { t: 'error'; message: string }
  | { t: 'reject'; reason: 'full' | 'version' }
  | { t: 'bye' };

/**
 * Lo que puede ver `viewer`: sin las cartas del otro ni la semilla (con la semilla se podrían calcular los repartos).
 */
export function redact(s: GameState, viewer: PlayerId): GameState {
  const t = structuredClone(s);
  const o = (1 - viewer) as PlayerId;
  t.seed = 0;
  if (t.hand.hands) t.hand.hands[o] = [];
  if (t.hand.dealt) t.hand.dealt[o] = [];
  return t;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** Los mensajes llegan de otro dispositivo: se revisa la forma antes de usarlos. */
export function parseGuestMsg(raw: unknown): GuestMsg | null {
  try {
    const m: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isObj(m)) return null;
    switch (m.t) {
      case 'hello':
        return typeof m.v === 'number' && typeof m.name === 'string' && typeof m.token === 'string'
          ? { t: 'hello', v: m.v, name: m.name.slice(0, 16), token: m.token.slice(0, 64) }
          : null;
      case 'action':
        return isObj(m.action) && typeof m.action.type === 'string' ? { t: 'action', action: m.action as Action } : null;
      case 'ready':
      case 'bye':
        return { t: m.t };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function parseHostMsg(raw: unknown): HostMsg | null {
  try {
    const m: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isObj(m)) return null;
    switch (m.t) {
      case 'state':
        return isObj(m.state) && isObj(m.state.hand) && Array.isArray(m.ready)
          ? { t: 'state', state: m.state as unknown as GameState, ready: [!!m.ready[0], !!m.ready[1]] }
          : null;
      case 'error':
        return { t: 'error', message: String(m.message ?? 'Error') };
      case 'reject':
        return { t: 'reject', reason: m.reason === 'version' ? 'version' : 'full' };
      case 'bye':
        return { t: 'bye' };
      default:
        return null;
    }
  } catch {
    return null;
  }
}
