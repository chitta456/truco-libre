import { describe, expect, it } from 'vitest';
import { FULL_DECK, power, type CardId } from '../engine/cards';
import { handWinner } from '../engine/game';
import { other, type BazaResult, type PlayerId } from '../engine/types';
import { search, type Leaf, type PlayState } from './normal';

/** La búsqueda de siempre, sin cortes: todas las cartas de todos. */
function full(st: PlayState, me: PlayerId, leaf: Leaf): number {
  const done = handWinner(st.bazas, st.mano);
  if (done !== null) return leaf[done];
  const p = st.turn;
  const hand = st.hands[p];
  if (hand.length === 0) return leaf[st.mano];
  let best = p === me ? -Infinity : Infinity;
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i];
    const next: PlayState = {
      hands: [st.hands[0].filter((x) => x !== c), st.hands[1].filter((x) => x !== c)],
      played: [[...st.played[0]], [...st.played[1]]],
      bazas: [...st.bazas],
      turn: st.turn,
      mano: st.mano,
    };
    next.played[p].push(c);
    const q = other(p);
    if (next.played[q].length < next.played[p].length) next.turn = q;
    else {
      const j = next.bazas.length;
      const a = power(next.played[0][j]);
      const b = power(next.played[1][j]);
      const r: BazaResult = a > b ? 0 : b > a ? 1 : 'parda';
      next.bazas.push(r);
      next.turn = r === 'parda' ? st.mano : r;
    }
    const v = full(next, me, leaf);
    if (p === me ? v > best : v < best) best = v;
  }
  return best;
}

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

describe('búsqueda de cartas con corte (22/12/2026, celular lento)', () => {
  it('da lo mismo que mirar todas las jugadas', () => {
    const r = rng(42);
    for (let n = 0; n < 3000; n++) {
      const deck = [...FULL_DECK].sort(() => r() - 0.5) as CardId[];
      const hands: [CardId[], CardId[]] = [deck.slice(0, 3), deck.slice(3, 6)];
      const st: PlayState = { hands, played: [[], []], bazas: [], turn: (n % 2) as PlayerId, mano: (n % 2) as PlayerId };
      // A veces ya se jugó una baza o media.
      const pre = n % 3;
      for (let k = 0; k < pre && handWinner(st.bazas, st.mano) === null; k++) {
        const p = st.turn;
        const c = st.hands[p].shift()!;
        st.played[p].push(c);
        const q = other(p);
        if (st.played[q].length < st.played[p].length) st.turn = q;
        else {
          const j = st.bazas.length;
          const a = power(st.played[0][j]);
          const b = power(st.played[1][j]);
          const res: BazaResult = a > b ? 0 : b > a ? 1 : 'parda';
          st.bazas.push(res);
          st.turn = res === 'parda' ? st.mano : res;
        }
      }
      const me = (n % 4 < 2 ? 0 : 1) as PlayerId;
      // Hojas como las de verdad: ganar puede valer más o (a 6 exacto) menos que perder.
      const leaf: Leaf = n % 5 === 0 ? [0.2, -0.7] : [r() * 2 - 1, r() * 2 - 1];
      const copy = JSON.parse(JSON.stringify(st)) as PlayState;
      expect(search(st, me, leaf)).toBe(full(copy, me, leaf));
      // Deja el estado como estaba.
      expect(st).toEqual(copy);
    }
  });
});
