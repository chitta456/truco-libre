import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, applyAction, createGame } from '../engine/game';
import type { Action, GameState, PlayerId } from '../engine/types';
import { eventsBetween } from './events';

function step(s: GameState, p: PlayerId, a: Action) {
  const next = applyAction(s, p, a);
  return { next, ev: eventsBetween(s, next, p).map((e) => e.type) };
}

describe('eventos de sonido', () => {
  it('detecta cantos, respuestas, cartas, bazas y fin de mano', () => {
    let s = createGame(DEFAULT_CONFIG);
    let r = step(s, 0, { type: 'truco' });
    expect(r.ev).toEqual(['truco']);
    r = step(r.next, 1, { type: 'quiero' });
    expect(r.ev).toEqual(['answer']);
    r = step(r.next, 0, { type: 'play', card: '1-espada' });
    expect(r.ev).toEqual(['card']);
    r = step(r.next, 1, { type: 'play', card: '4-copa' });
    expect(r.ev).toEqual(['card', 'baza']);
    r = step(r.next, 0, { type: 'play', card: '1-basto' });
    r = step(r.next, 1, { type: 'play', card: '4-oro' });
    expect(r.ev).toEqual(['card', 'baza', 'handOver']);
    s = r.next;
    r = step(s, 0, { type: 'nextHand' });
    expect(r.ev).toEqual(['newHand']);
  });

  it('envido: canto, quiero, declaraciones y no quiero al truco', () => {
    const s = createGame(DEFAULT_CONFIG);
    let r = step(s, 0, { type: 'envido', call: 'envido' });
    expect(r.ev).toEqual(['envido']);
    r = step(r.next, 1, { type: 'envido', call: 'real' });
    expect(r.ev).toEqual(['envido']);
    r = step(r.next, 0, { type: 'quiero' });
    expect(r.ev).toEqual(['answer']);
    r = step(r.next, 0, { type: 'declare', points: 33 });
    expect(r.ev).toEqual(['declare']);
    r = step(r.next, 1, { type: 'sonBuenas' });
    expect(r.ev).toEqual(['declare']);
    r = step(r.next, 0, { type: 'truco' });
    r = step(r.next, 1, { type: 'noQuiero' });
    expect(r.ev).toEqual(['answer']);
    // El ganador del envido todavía tiene que completar sus tantos.
    expect(r.next.hand.phase).toBe('complete');
    r = step(r.next, 0, { type: 'noLlego' });
    expect(r.ev).toEqual(['handOver']);
  });
});
