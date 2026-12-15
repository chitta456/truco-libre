import type { GameConfig, GameState, Seat, TeamConfig, TeamState } from '../engine';
import { parseFriendCode } from '../friends';
import { parseCode, type Ready } from '../net/protocol';
import type { GuestStatus } from '../net/session';

/** En equipos, tu asiento (el anfitrión también es el 0). */
export const ME: Seat = 0;

/** Un invitado en una sala de equipos. */
export interface TeamPlayer {
  token: string;
  name: string;
  seat: Seat;
  /** Se cortó la conexión. */
  away: boolean;
}

/**
 * Sala de un reto entre amigos: id del reto (null mientras el que reta abre la sala), el amigo, y cuántas partidas
 * de este reto ya se anotaron (las revanchas suman: ganadas/perdidas entre amigos).
 */
export interface RetoLink {
  id: string | null;
  code: string;
  name: string;
  played: number;
}

/**
 * Partida en red: el anfitrión corre el motor y los invitados mandan jugadas.
 * 1 contra 1: anfitrión = jugador 1, invitado = jugador 2. Equipos: anfitrión = asiento 0; la compu juega en los
 * lugares sin persona.
 */
export type Net =
  | ({
      role: 'host';
      code: string | null;
      config: GameConfig;
      guestName: string | null;
      guestToken: string | null;
      /** Se cortó la conexión con el invitado. */
      away: boolean;
      reto?: RetoLink;
    } & Watching)
  | ({ role: 'teamHost'; code: string | null; config: TeamConfig; players: TeamPlayer[] } & Watching)
  /** seat: tu lugar en una sala de equipos (null hasta saberlo o en 1 contra 1). */
  | { role: 'guest'; code: string; name: string; token: string; status: GuestStatus; seat: number | null; reto?: RetoLink }
  /** Mirando una partida de otros (no juega; ve solo lo de la mesa). */
  | { role: 'watch'; code: string; name: string; token: string; status: GuestStatus };

/** Uno que mira la partida. */
export interface Watcher {
  token: string;
  name: string;
}

/** Del anfitrión: quiénes miran y si deja mirar (por defecto sí; Adriano 15/12/2026: lo decide el que crea la sala). */
export interface Watching {
  watchers?: Watcher[];
  noWatch?: boolean;
}

export type HostNet = Extract<Net, { role: 'host' | 'teamHost' }>;
export type TeamHostNet = Extract<Net, { role: 'teamHost' }>;
export type GuestNet = Extract<Net, { role: 'guest' }>;
export type WatchNet = Extract<Net, { role: 'watch' }>;

/** Lo que se guarda de una partida en red (para retomarla si se recarga la página). */
export interface SavedNet {
  net: Net;
  game: GameState | null;
  team?: TeamState | null;
  ready: Ready;
}

export function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Código de amigo de un link (?amigo=XXXXXX); se saca de la dirección. */
export function takeFriendLink(): string | null {
  const params = new URLSearchParams(location.search);
  const raw = params.get('amigo');
  if (raw === null) return null;
  params.delete('amigo');
  const rest = params.toString();
  history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : ''));
  return parseFriendCode(raw);
}

/** Código de una invitación (?sala=XXXXX); se saca de la dirección para no reusarlo al recargar. */
export function takeInvite(): string | null {
  const params = new URLSearchParams(location.search);
  const raw = params.get('sala');
  if (raw === null) return null;
  history.replaceState(null, '', location.pathname);
  return parseCode(raw);
}

/** Sala de equipos: quién está en cada lugar (null = la compu). */
export function seatNames(n: TeamHostNet): (string | null)[] {
  const seats: (string | null)[] = Array(n.config.size * 2).fill(null);
  seats[ME] = n.config.names[ME];
  for (const p of n.players) seats[p.seat] = p.name;
  return seats;
}
