/**
 * Reacciones en la partida (Adriano, 15/12/2026): emojis, frases y stickers FIJOS. No hay chat libre (cambiaría las
 * condiciones de Play). Viajan por la red solo como un id de esta lista: lo que no está acá se descarta. Una versión
 * que no las conoce (la 50) ignora el mensaje entero, así que no hace falta subir NET_VERSION.
 * Más adelante pueden venderse paquetes por monedas del juego: los ids de acá no se cambian nunca.
 */

export type ReactionKind = 'emoji' | 'frase' | 'sticker';

export interface Reaction {
  kind: ReactionKind;
  /** El emoji o la frase (para los stickers, el nombre). */
  text: string;
  /** Para lectores de pantalla. */
  label: string;
}

export const REACTIONS = {
  'e:risa': { kind: 'emoji', text: '😂', label: 'Risa' },
  'e:sorpresa': { kind: 'emoji', text: '😮', label: 'Sorpresa' },
  'e:canchero': { kind: 'emoji', text: '😎', label: 'Canchero' },
  'e:pensando': { kind: 'emoji', text: '🤔', label: 'Pensando' },
  'e:enojo': { kind: 'emoji', text: '😡', label: 'Enojo' },
  'e:aplauso': { kind: 'emoji', text: '👏', label: 'Aplauso' },
  'e:porfa': { kind: 'emoji', text: '🙏', label: 'Por favor' },
  'e:mate': { kind: 'emoji', text: '🧉', label: 'Mate' },
  'f:buena': { kind: 'frase', text: '¡Buena!', label: '¡Buena!' },
  'f:mala': { kind: 'frase', text: '¡Uh, qué mala!', label: '¡Uh, qué mala!' },
  'f:toma': { kind: 'frase', text: '¡Tomá!', label: '¡Tomá!' },
  'f:yahora': { kind: 'frase', text: '¿Y ahora?', label: '¿Y ahora?' },
  'f:miravos': { kind: 'frase', text: 'Mirá vos…', label: 'Mirá vos…' },
  'f:vamos': { kind: 'frase', text: '¡Vamos!', label: '¡Vamos!' },
  'f:bien': { kind: 'frase', text: 'Bien jugado', label: 'Bien jugado' },
  'f:suerte': { kind: 'frase', text: '¡Suerte!', label: '¡Suerte!' },
  's:mate': { kind: 'sticker', text: 'Mate', label: 'Sticker: mate humeante' },
  's:fosforo': { kind: 'sticker', text: 'Fósforo', label: 'Sticker: fósforo prendido' },
  's:risa': { kind: 'sticker', text: 'Carta muerta de risa', label: 'Sticker: carta muerta de risa' },
  's:llanto': { kind: 'sticker', text: 'Carta llorando', label: 'Sticker: carta llorando' },
  's:macho': { kind: 'sticker', text: 'El macho', label: 'Sticker: el ancho de espada' },
  's:saludo': { kind: 'sticker', text: 'Saludo', label: 'Sticker: sombrero que saluda' },
} as const satisfies Record<string, Reaction>;

export type ReactionId = keyof typeof REACTIONS;

export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];
export const EMOJI_IDS = REACTION_IDS.filter((r) => REACTIONS[r].kind === 'emoji');
export const FRASE_IDS = REACTION_IDS.filter((r) => REACTIONS[r].kind === 'frase');
export const STICKER_IDS = REACTION_IDS.filter((r) => REACTIONS[r].kind === 'sticker');

export function isReaction(x: unknown): x is ReactionId {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(REACTIONS, x);
}

/** Como mucho una reacción cada 3 s por persona (el anfitrión deja pasar desde 2,5 s, por las demoras de la red). */
export const REACT_GAP_MS = 3000;
export const REACT_GAP_NET_MS = 2500;
/** Cuánto se ve en la mesa. */
export const reactShowMs = (r: ReactionId) => (REACTIONS[r].kind === 'sticker' ? 3200 : 2600);

const pick = <T>(xs: readonly T[], rng: () => number): T => xs[Math.floor(rng() * xs.length) % xs.length];

/**
 * La compu reacciona de vez en cuando a cómo le fue en la mano, desde su lado: mine/theirs = puntos que se llevaron
 * su equipo y el otro; won = terminó la partida (true si ganó, false si perdió, null si sigue).
 */
export function aiReaction(ev: { mine: number; theirs: number; won: boolean | null }, rng: () => number): ReactionId | null {
  const { mine, theirs, won } = ev;
  if (won === true) return rng() < 0.5 ? pick(['e:canchero', 'f:vamos', 'e:mate'] as const, rng) : null;
  if (won === false) return rng() < 0.7 ? pick(['f:bien', 'e:aplauso'] as const, rng) : null;
  if (mine >= 3 && mine > theirs) return rng() < 0.35 ? pick(['f:toma', 'e:canchero', 'e:risa', 's:risa'] as const, rng) : null;
  if (theirs >= 3 && theirs > mine) return rng() < 0.35 ? pick(['f:miravos', 'e:sorpresa', 'f:buena', 'e:enojo'] as const, rng) : null;
  return rng() < 0.06 ? pick(['e:mate', 'e:pensando'] as const, rng) : null;
}

const REPLIES: Partial<Record<ReactionId, readonly ReactionId[]>> = {
  'e:risa': ['e:enojo', 'e:pensando', 'f:yahora'],
  's:risa': ['e:enojo', 's:llanto'],
  'f:toma': ['f:miravos', 'e:enojo'],
  'e:canchero': ['e:pensando', 'f:yahora'],
  'f:yahora': ['e:canchero', 'e:mate'],
  'f:suerte': ['f:suerte'],
  'f:bien': ['e:porfa'],
  'e:aplauso': ['e:porfa', 's:saludo'],
  'f:buena': ['e:canchero', 'e:porfa'],
  'e:mate': ['e:mate', 's:mate'],
  's:mate': ['e:mate'],
  'e:enojo': ['e:risa', 'e:mate'],
  's:llanto': ['e:risa'],
  's:saludo': ['s:saludo'],
};

/** La compu a veces le contesta a una reacción tuya (1 de cada 4). */
export function aiReply(r: ReactionId, rng: () => number): ReactionId | null {
  if (rng() >= 0.25) return null;
  return pick(REPLIES[r] ?? (['e:mate', 'e:pensando'] as const), rng);
}
