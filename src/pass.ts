import type { MatchFacts } from './rewards';
import type { DeckLook, DorsoLook, MantelLook } from './looks';
import type { ItemKind } from './shop';

/**
 * Pase de temporada (dic 2026). Cada temporada dura unos 2 meses y tiene 30 niveles: la experiencia (XP) sale de
 * jugar (partidas terminadas y desafíos del día) y cada nivel da un premio (monedas o un artículo exclusivo). El
 * camino gratis es para todos; el premium (más adelante, con Google Play Billing) suma el mazo estrella de la
 * temporada. Las temporadas son datos (src/seasons/); cómo se arma una: PASES.md.
 * Las reglas de XP son las mismas para todas las temporadas y las usa también el servidor.
 */

export const PASS_LEVELS = 30;

/** XP por partida terminada: ganar da el doble. A 30 vale el doble que a 15; a 6 exacto, menos (es corta). */
export function matchXp(f: Pick<MatchFacts, 'won' | 'target' | 'exact'>): number {
  const base = f.exact ? 6 : f.target >= 30 ? 30 : 15;
  return f.won ? base * 2 : base;
}

/** XP por desafío del día cumplido (fácil, medio, difícil). */
export const DAILY_XP = [40, 60, 80] as const;

/** Lo que da un nivel. */
export interface PassReward {
  coins?: number;
  /** Clave del artículo, como 'dorso:beta' (tiene que estar en los items de alguna temporada o en la tienda). */
  item?: string;
}

/** Un artículo nuevo de la temporada (no se vende: sale del pase o es un regalo). */
export type SeasonItem =
  | { kind: 'mazo'; id: string; name: string; text: string; look: DeckLook }
  | { kind: 'dorso'; id: string; name: string; text: string; look: DorsoLook }
  | { kind: 'mantel'; id: string; name: string; text: string; look: MantelLook };

export interface Season {
  /** Corto y único, para siempre: 't0', 't1'… (se guarda en el progreso). */
  id: string;
  /** "Temporada 0: la beta". */
  name: string;
  /** Para los textos cortos: "Temporada 0". */
  short: string;
  /** Una línea de qué trata. */
  theme: string;
  /** Desde (incluido) y hasta (sin incluir), fechas locales AAAA-MM-DD. */
  start: string;
  end: string;
  /** XP por nivel. */
  levelXp: number;
  /** Premio de cada nivel del camino gratis (índice 0 = nivel 1). Exactamente PASS_LEVELS. */
  free: PassReward[];
  /** Camino premium (todavía no se vende). */
  premium?: PassReward[];
  /** Premio estrella: el artículo y cómo se consigue. */
  star?: { item: string; how: string };
  items: SeasonItem[];
}

export interface PassProgress {
  season: string;
  xp: number;
  /** Último nivel cobrado. */
  level: number;
}

export const EMPTY_PASS: PassProgress = { season: '', xp: 0, level: 0 };

export const levelFor = (season: Season, xp: number): number => Math.min(PASS_LEVELS, Math.floor(xp / season.levelXp));

/** La temporada de una fecha, de una lista (o null si no hay ninguna en curso). */
export function seasonAt(list: readonly Season[], date: string): Season | null {
  return list.find((s) => s.start <= date && date < s.end) ?? null;
}

/** La próxima en empezar después de una fecha. */
export function nextSeasonAt(list: readonly Season[], date: string): Season | null {
  return [...list].filter((s) => s.start > date).sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
}

/** Días que faltan para el fin (contando hoy). */
export function daysLeft(season: Season, date: string): number {
  return Math.max(0, Math.round((Date.parse(season.end) - Date.parse(date)) / 86_400_000));
}

/** Los artículos del camino gratis hasta un nivel (al crear una cuenta con progreso del celular). */
export function freeItemsUpTo(season: Season, level: number): string[] {
  return season.free.slice(0, level).flatMap((r) => (r.item ? [r.item] : []));
}

/** Cómo se consigue cada artículo de una temporada (el texto que muestra la tienda). */
export function unlockText(season: Season, kind: ItemKind, id: string): string {
  const key = `${kind}:${id}`;
  if (season.star?.item === key) return season.star.how;
  const free = season.free.findIndex((r) => r.item === key);
  if (free >= 0) return `${season.short} · pase, nivel ${free + 1}`;
  const premium = season.premium?.findIndex((r) => r.item === key) ?? -1;
  if (premium >= 0) return `${season.short} · pase premium, nivel ${premium + 1}`;
  return season.short;
}
