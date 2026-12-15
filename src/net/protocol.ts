import type { TeamAction, TeamState } from '../engine/team';
import type { GameState, PlayerId } from '../engine/types';
import { NET_VERSION } from '../compat';
import { isReaction, type ReactionId } from '../reactions';

/**
 * Juego en red: el que crea la sala (anfitrión) es el árbitro y corre el motor; los invitados mandan sus jugadas y
 * reciben el estado (cada uno, solo lo que puede ver). 1 contra 1: un invitado. Equipos: hasta 5 invitados, la compu
 * juega en los lugares que quedan libres. Subir NET_VERSION cuando cambie la forma de los estados o de los mensajes.
 */
export { NET_VERSION };

/**
 * Qué decir cuando el que crea la sala y el que entra tienen versiones distintas del juego en red. theirs = la versión
 * del otro (undefined si es una app vieja que no la manda); seen = desde dónde se ve: el que entra ('guest') o el que
 * creó la sala ('host', con el nombre del que quiso entrar). newer = el otro tiene una más nueva: hay que actualizar.
 */
export function versionClash(theirs: number | undefined, seen: 'guest' | 'host', name = ''): { text: string; newer: boolean } {
  const other = seen === 'guest' ? 'El que creó la sala' : name || 'Alguien';
  if (theirs === undefined)
    return {
      text: 'Tienen versiones distintas de Trucardo: el que tenga la vieja tiene que actualizarla (en el celular, desde Play; en la web, recargando la página).',
      newer: false,
    };
  if (theirs > NET_VERSION) return { text: `${other} tiene una versión más nueva de Trucardo: actualizá la tuya para jugar en red.`, newer: true };
  const verb = seen === 'guest' ? 'tiene' : 'quiso entrar con';
  return { text: `${other} ${verb} una versión vieja de Trucardo: tiene que actualizarla para jugar con vos.`, newer: false };
}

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

/** base: la dirección de la web (en la app no sirve la propia, https://localhost: ver links.ts publicBase). */
export function inviteLink(code: string, base = `${location.origin}${location.pathname}`): string {
  return `${base}?sala=${code}`;
}

/** Quién ya tocó "Siguiente mano" / "Revancha" (por jugador o por asiento). */
export type Ready = boolean[];

/** Sala de equipos antes de empezar: quién está sentado en cada lugar (null = la compu). */
export interface LobbyInfo {
  seats: (string | null)[];
  /** Tu lugar. */
  you: number;
  summary: string;
}

/** Los que miran no tienen lugar: sus reacciones llegan con lugar 6 + su número en la lista de los que miran. */
export const WATCH_SEAT0 = 6;
/** Como mucho, 4 mirando (Adriano, 15/12/2026). */
export const MAX_WATCHERS = 4;

export type GuestMsg =
  | { t: 'hello'; v: number; name: string; token: string }
  /** Entrar a MIRAR (no juega). Una sala de una versión que no lo conoce no contesta. */
  | { t: 'watch'; v: number; name: string; token: string }
  | { t: 'action'; action: TeamAction }
  /** Listo para la siguiente mano (o la revancha). */
  | { t: 'ready' }
  /** Reacción fija (reactions.ts). Las versiones que no la conocen la ignoran. */
  | { t: 'react'; r: ReactionId }
  | { t: 'bye' };

export type HostMsg =
  /**
   * seat: tu lugar (-1 si mirás); away: lugares de personas que se desconectaron; watchers: quiénes miran (null o
   * ausente = la sala no deja mirar; las salas de versiones anteriores no lo mandan).
   */
  | { t: 'state'; state: GameState | TeamState; ready: Ready; seat: number; away: number[]; watchers?: string[] | null }
  | { t: 'lobby'; lobby: LobbyInfo }
  | { t: 'error'; message: string }
  /** v: la versión del que creó la sala (al rechazar por versión), para saber quién tiene que actualizar. */
  | { t: 'reject'; reason: 'full' | 'version' | 'nowatch'; v?: number }
  /** La reacción de alguien de la sala (seat: su lugar; en 1 contra 1, el jugador). */
  | { t: 'react'; seat: number; r: ReactionId }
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

/** Lo que ve el que mira: lo de la mesa, sin las cartas en la mano de nadie. */
export function redactWatch(s: GameState): GameState {
  const t = structuredClone(s);
  t.seed = 0;
  if (t.hand.hands) t.hand.hands = [[], []];
  if (t.hand.dealt) t.hand.dealt = [[], []];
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
      case 'watch':
        return typeof m.v === 'number' && typeof m.name === 'string' && typeof m.token === 'string'
          ? { t: m.t, v: m.v, name: m.name.slice(0, 16), token: m.token.slice(0, 64) }
          : null;
      case 'action':
        return isObj(m.action) && typeof m.action.type === 'string' ? { t: 'action', action: m.action as TeamAction } : null;
      case 'ready':
      case 'bye':
        return { t: m.t };
      case 'react':
        return isReaction(m.r) ? { t: 'react', r: m.r } : null;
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
          ? {
              t: 'state',
              state: m.state as unknown as GameState | TeamState,
              ready: m.ready.map((x) => !!x),
              seat: typeof m.seat === 'number' ? m.seat : GUEST,
              away: Array.isArray(m.away) ? m.away.filter((x): x is number => typeof x === 'number') : [],
              watchers: Array.isArray(m.watchers)
                ? m.watchers.filter((x): x is string => typeof x === 'string').slice(0, MAX_WATCHERS).map((x) => x.slice(0, 24))
                : null,
            }
          : null;
      case 'lobby': {
        const l = m.lobby;
        if (!isObj(l) || !Array.isArray(l.seats) || typeof l.you !== 'number') return null;
        return {
          t: 'lobby',
          lobby: {
            seats: l.seats.map((x) => (typeof x === 'string' ? x.slice(0, 24) : null)),
            you: l.you,
            summary: String(l.summary ?? ''),
          },
        };
      }
      case 'error':
        return { t: 'error', message: String(m.message ?? 'Error') };
      case 'reject':
        return {
          t: 'reject',
          reason: m.reason === 'version' ? 'version' : m.reason === 'nowatch' ? 'nowatch' : 'full',
          ...(typeof m.v === 'number' && Number.isFinite(m.v) ? { v: m.v } : {}),
        };
      case 'react':
        return isReaction(m.r) && typeof m.seat === 'number' && Number.isInteger(m.seat) && m.seat >= 0 && m.seat < WATCH_SEAT0 + MAX_WATCHERS
          ? { t: 'react', seat: m.seat, r: m.r }
          : null;
      case 'bye':
        return { t: 'bye' };
      default:
        return null;
    }
  } catch {
    return null;
  }
}
