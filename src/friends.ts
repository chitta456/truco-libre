/**
 * Amigos (pedido de Adriano, 14/12/2026): agregarse con un código de amigo (o el link para WhatsApp) o buscando por
 * nombre, y retarse a partidas 1 contra 1. Sin chat. Solo con cuenta de Google: el servidor guarda el nombre de
 * Personalizar, el código, la lista de amigos, si estás conectado y las ganadas y perdidas entre amigos.
 * Esto es lo que comparten la app y el servidor (server/src/amigos.ts).
 */

/** Sin I, O, 0 ni 1 (como los códigos de sala), para dictarlo sin confusiones. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 6 letras: no se confunde con un código de sala (5). */
export const FRIEND_CODE_LENGTH = 6;
export const NAME_MIN = 2;
export const NAME_MAX = 20;
/** Lo mínimo para buscar por nombre. */
export const SEARCH_MIN = 3;
/** Un reto sin contestar se vence a los 2 minutos. */
export const CHALLENGE_TTL_MS = 120_000;
/** Conectado = la app preguntó hace menos de esto. */
export const ONLINE_MS = 90_000;
export const MAX_FRIENDS = 100;

export function randomFriendCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) code += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  return code;
}

/** Lo que escribió la persona, como código de amigo; null si no es uno. */
export function parseFriendCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== FRIEND_CODE_LENGTH) return null;
  return [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

/**
 * El nombre que ven los amigos: sin espacios de más ni caracteres raros, de 2 a 20. Letras (con tildes), números,
 * espacios y . - _ '. null si no sirve.
 */
export function cleanName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} .\-_']/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return null;
  return /[\p{L}\p{N}]/u.test(name) ? name : null;
}

/** Para buscar: minúsculas y sin tildes ("José" lo encuentra "jose"). */
export function searchKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Las opciones de un reto: siempre truco normal 1 contra 1. */
export interface ChallengeRules {
  points: 15 | 30;
  flor: boolean;
}

export const cleanRules = (r: { points?: unknown; flor?: unknown }): ChallengeRules | null =>
  (r.points === 15 || r.points === 30) && typeof r.flor === 'boolean' ? { points: r.points, flor: r.flor } : null;

export const rulesText = (r: ChallengeRules) => `a ${r.points}, ${r.flor ? 'con' : 'sin'} flor`;

// --- Lo que devuelve el servidor ---

export interface Person {
  code: string;
  name: string;
}

export interface Friend extends Person {
  online: boolean;
  playing: boolean;
  won: number;
  lost: number;
  /** La sala de la partida que está jugando, si deja mirar (servidores anteriores no lo mandan). */
  watch?: string;
}

/** Un reto que te hicieron. */
export interface IncomingChallenge extends Person, ChallengeRules {
  id: string;
}

export type ChallengeStatus = 'pendiente' | 'aceptado' | 'rechazado' | 'cancelado' | 'vencido';

/** El último reto que hiciste. */
export interface OutgoingChallenge extends Person {
  id: string;
  status: ChallengeStatus;
}

export interface FriendsState {
  me: Person;
  friends: Friend[];
  /** Te pidieron ser amigos. */
  received: Person[];
  /** Pediste y todavía no contestaron. */
  sent: Person[];
  blocked: Person[];
  challenges: IncomingChallenge[];
  mine: OutgoingChallenge | null;
  /** El servidor tiene avisos por WebSocket (GET /cuenta/amigos/avisos). Los servidores viejos no lo mandan. */
  push?: boolean;
}
