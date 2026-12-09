import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, actor, applyAction, createGame } from '../engine/game';
import type { GameState } from '../engine/types';
import { advise } from './coach';
import { decideNormal } from './normal';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('consejos', () => {
  it('sugieren siempre una jugada válida, con su explicación', () => {
    let checked = 0;
    for (const flor of [false, true]) {
      let s: GameState = createGame({ ...DEFAULT_CONFIG, mode: 'normal', flor, persistentDeck: false, target: 15 }, flor ? 11 : 5);
      const rng = seeded(flor ? 3 : 4);
      for (let step = 0; step < 400 && s.winner === null; step++) {
        const p = actor(s);
        if (p === null) {
          s = applyAction(s, s.hand.mano, { type: 'nextHand' });
          continue;
        }
        if (step % 3 === 0) {
          const tip = advise(s, p);
          expect(tip).not.toBeNull();
          expect(tip!.reason.length).toBeGreaterThan(10);
          expect(tip!.label.length).toBeGreaterThan(3);
          expect(() => applyAction(s, p, tip!.action)).not.toThrow();
          checked++;
        }
        s = applyAction(s, p, decideNormal(s, p, { style: rng() < 0.5 ? 'picara' : 'calculadora', rng })!);
      }
    }
    expect(checked).toBeGreaterThan(40);
    // En los servidores de GitHub tarda ~8 s (acá ~2 s).
  }, 60000);
});
