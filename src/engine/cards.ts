export type Suit = 'espada' | 'basto' | 'oro' | 'copa';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;
export type CardId = `${Rank}-${Suit}`;

export const SUITS: readonly Suit[] = ['espada', 'basto', 'oro', 'copa'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

export const FULL_DECK: readonly CardId[] = SUITS.flatMap((s) => RANKS.map((r) => `${r}-${s}` as CardId));

export function rankOf(id: CardId): Rank {
  return Number(id.split('-')[0]) as Rank;
}

export function suitOf(id: CardId): Suit {
  return id.split('-')[1] as Suit;
}

/** Fuerza en el truco: 14 = ancho de espada ... 1 = cuatros. En la variante A también es el costo en fichas. */
export function power(id: CardId): number {
  const rank = rankOf(id);
  const suit = suitOf(id);
  if (rank === 1 && suit === 'espada') return 14;
  if (rank === 1 && suit === 'basto') return 13;
  if (rank === 7 && suit === 'espada') return 12;
  if (rank === 7 && suit === 'oro') return 11;
  switch (rank) {
    case 3: return 10;
    case 2: return 9;
    case 1: return 8;
    case 12: return 7;
    case 11: return 6;
    case 10: return 5;
    case 7: return 4;
    case 6: return 3;
    case 5: return 2;
    case 4: return 1;
  }
}

export const cost = power;

/** Valor de una carta para el envido: 1 a 7 valen su número; 10, 11 y 12 valen 0. */
export function envidoValue(id: CardId): number {
  const rank = rankOf(id);
  return rank <= 7 ? rank : 0;
}

/** Tantos de un conjunto de cartas: dos del mismo palo = 20 + sus valores; sin pareja, la más alta. */
export function envidoOf(ids: readonly CardId[]): number {
  let best = 0;
  for (const id of ids) best = Math.max(best, envidoValue(id));
  for (const suit of SUITS) {
    const values = ids
      .filter((id) => suitOf(id) === suit)
      .map(envidoValue)
      .sort((a, b) => b - a);
    if (values.length >= 2) best = Math.max(best, 20 + values[0] + values[1]);
  }
  return best;
}

/** Números que se pueden declarar en el envido. */
export const ENVIDO_VALUES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, ...Array.from({ length: 14 }, (_, i) => 20 + i)];

export function isValidEnvido(n: number): boolean {
  return ENVIDO_VALUES.includes(n);
}

export function cardName(id: CardId): string {
  const rank = rankOf(id);
  const suit = suitOf(id);
  const r = rank === 1 ? 'ancho' : String(rank);
  return `${r} de ${suit}`;
}

/** Flor: las tres cartas del mismo palo. */
export function hasFlor(ids: readonly CardId[]): boolean {
  return ids.length === 3 && ids.every((id) => suitOf(id) === suitOf(ids[0]));
}

/** Valor de la flor para compararla con otra: 20 + los valores de las tres cartas. */
export function florValue(ids: readonly CardId[]): number {
  return 20 + ids.reduce((t, id) => t + envidoValue(id), 0);
}

/** Las cartas que forman los tantos (las que hay que mostrar para demostrarlos). */
export function envidoCards(ids: readonly CardId[]): CardId[] {
  let best: CardId[] = [];
  let bestValue = -1;
  for (const id of ids) {
    if (envidoValue(id) > bestValue) {
      bestValue = envidoValue(id);
      best = [id];
    }
  }
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (suitOf(ids[i]) !== suitOf(ids[j])) continue;
      const v = 20 + envidoValue(ids[i]) + envidoValue(ids[j]);
      if (v > bestValue) {
        bestValue = v;
        best = [ids[i], ids[j]];
      }
    }
  }
  return best;
}
