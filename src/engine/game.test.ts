import { describe, expect, it, vi } from 'vitest';
import type { CardId } from './cards';
import {
  DEFAULT_BUDGET,
  DEFAULT_CONFIG,
  IllegalAction,
  applyAction,
  available,
  createGame,
  envidoNoQuieroPoints,
  exactResult,
  handWinner,
} from './game';
import type { Action, GameConfig, GameState, PlayerId } from './types';

function game(overrides: Partial<GameConfig> = {}): GameState {
  return createGame({ ...DEFAULT_CONFIG, ...overrides });
}

/** Aplica una secuencia de [jugador, acción]. */
function run(s: GameState, steps: [PlayerId, Action][]): GameState {
  return steps.reduce((acc, [p, a]) => applyAction(acc, p, a), s);
}

const play = (card: CardId): Action => ({ type: 'play', card });

describe('handWinner', () => {
  it('resuelve bazas y pardas como el truco normal', () => {
    expect(handWinner([0], 0)).toBeNull();
    expect(handWinner([0, 0], 1)).toBe(0);
    expect(handWinner([0, 1], 0)).toBeNull();
    expect(handWinner(['parda', 1], 0)).toBe(1);
    expect(handWinner(['parda', 'parda'], 0)).toBeNull();
    expect(handWinner([1, 'parda'], 0)).toBe(1);
    expect(handWinner([0, 1, 1], 0)).toBe(1);
    expect(handWinner([0, 1, 'parda'], 1)).toBe(0);
    expect(handWinner(['parda', 'parda', 1], 0)).toBe(1);
    expect(handWinner(['parda', 'parda', 'parda'], 1)).toBe(1);
  });
});

describe('mano básica (variante original)', () => {
  it('el que sale con las más altas gana la mano y el pozo se rearma', () => {
    let s = game();
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-copa')],
      [0, play('1-basto')],
      [1, play('4-oro')],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.hand.winner).toBe(0);
    expect(s.scores).toEqual([1, 0]);
    expect(s.pool).not.toContain('1-espada');

    s = applyAction(s, 0, { type: 'nextHand' });
    expect(s.hand.mano).toBe(1);
    expect(s.hand.turn).toBe(1);
    expect(s.pool).toHaveLength(40);
  });

  it('una carta tirada no se puede volver a usar', () => {
    const s = applyAction(game(), 0, play('1-espada'));
    expect(() => applyAction(s, 1, play('1-espada'))).toThrow(IllegalAction);
  });

  it('no deja jugar fuera de turno', () => {
    expect(() => applyAction(game(), 1, play('1-espada'))).toThrow(IllegalAction);
  });

  it('sale el que ganó la baza anterior', () => {
    const s = run(game(), [
      [0, play('4-copa')],
      [1, play('5-copa')],
    ]);
    expect(s.hand.turn).toBe(1);
  });
});

describe('truco', () => {
  it('quiero, retruco del que tiene el quiero y no quiero', () => {
    let s = run(game(), [
      [0, { type: 'truco' }],
      [1, { type: 'quiero' }],
    ]);
    expect(s.hand.trucoLevel).toBe(1);
    // El que cantó no puede volver a subir; el que quiso sí, en su turno.
    expect(available(s, 0).truco).toBeNull();
    s = applyAction(s, 0, play('4-copa'));
    expect(available(s, 1).truco).toBe(2);
    s = run(s, [
      [1, { type: 'truco' }],
      [0, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.scores).toEqual([0, 2]);
  });

  it('responder con retruco acepta el truco', () => {
    const s = run(game(), [
      [0, { type: 'truco' }],
      [1, { type: 'truco' }],
      [0, { type: 'truco' }],
      [1, { type: 'noQuiero' }],
    ]);
    expect(s.scores).toEqual([3, 0]);
  });

  it('irse al mazo da lo que vale la mano', () => {
    const s = run(game(), [
      [0, { type: 'truco' }],
      [1, { type: 'quiero' }],
      [0, { type: 'mazo' }],
    ]);
    expect(s.scores).toEqual([0, 2]);
  });
});

describe('envido', () => {
  it('puntos de no quiero', () => {
    expect(envidoNoQuieroPoints(['envido'])).toBe(1);
    expect(envidoNoQuieroPoints(['envido', 'envido'])).toBe(2);
    expect(envidoNoQuieroPoints(['envido', 'real'])).toBe(2);
    expect(envidoNoQuieroPoints(['envido', 'envido', 'real'])).toBe(4);
    expect(envidoNoQuieroPoints(['real', 'falta'])).toBe(3);
  });

  it('solo en la primera baza y antes de tirar tu carta', () => {
    let s = applyAction(game(), 0, play('4-copa'));
    expect(available(s, 1).envido).toContain('envido');
    s = applyAction(s, 1, play('5-copa'));
    expect(available(s, 1).envido).toEqual([]);
  });

  it('no querido: suma al final de la mano', () => {
    let s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('play');
    expect(s.scores).toEqual([0, 0]);
    s = run(s, [
      [0, play('4-copa')],
      [1, play('1-espada')],
      [1, play('1-basto')],
      [0, play('4-oro')],
    ]);
    expect(s.scores).toEqual([1, 1]);
  });

  it('el envido está primero y después se responde el truco', () => {
    let s = run(game(), [
      [0, { type: 'truco' }],
      [1, { type: 'envido', call: 'envido' }],
      [0, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
    ]);
    expect(s.hand.phase).toBe('respondTruco');
    expect(s.hand.envido.winner).toBe(0);
    s = applyAction(s, 1, { type: 'quiero' });
    expect(s.hand.trucoLevel).toBe(1);
  });

  it('el ganador demuestra con las cartas que tiró', () => {
    const s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('4-oro')],
      [0, play('6-copa')],
      [1, play('4-basto')],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.hand.envidoAward).toMatchObject({ player: 0, points: 2 });
    expect(s.scores).toEqual([3, 0]);
  });

  it('si le roban la carta y termina en 2 bazas, completa del pozo o pierde', () => {
    let s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('6-copa')], // le roba el 6 de copa
      [0, play('7-oro')],
      [1, play('4-basto')],
    ]);
    // Mano ganó 2 bazas pero tiene 7: tiene que completar.
    expect(s.hand.phase).toBe('complete');
    expect(() => applyAction(s, 0, { type: 'complete', card: '6-copa' })).toThrow(IllegalAction);
    // Con el 6 de oro llega a 33 (7 y 6 de oro).
    const ok = applyAction(s, 0, { type: 'complete', card: '6-oro' });
    expect(ok.hand.phase).toBe('over');
    expect(ok.hand.envidoAward).toMatchObject({ player: 0, points: 2 });
    expect(ok.scores).toEqual([3, 0]);

    s = applyAction(s, 0, { type: 'noLlego' });
    expect(s.hand.envidoAward).toMatchObject({ player: 1, points: 2 });
    expect(s.scores).toEqual([1, 2]);
  });

  it('tiene que dar exacto: mostrar más de lo que dijo pierde el envido', () => {
    const s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 27 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('4-oro')],
      [0, play('6-copa')], // 33, dijo 27
      [1, play('4-basto')],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ player: 1, points: 2 });
  });

  it('al completar no deja usar una carta que te pase', () => {
    const s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 27 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('4-oro')],
      [0, play('1-espada')],
      [1, play('4-basto')],
    ]);
    expect(s.hand.phase).toBe('complete');
    const av = available(s, 0);
    expect(av.completableCards).toContain('12-copa'); // 7 + 0 + 20 = 27
    expect(av.completableCards).not.toContain('6-copa'); // daría 33
    expect(() => applyAction(s, 0, { type: 'complete', card: '6-copa' })).toThrow(IllegalAction);
    const ok = applyAction(s, 0, { type: 'complete', card: '12-copa' });
    expect(ok.hand.envidoAward).toMatchObject({ player: 0, points: 2 });
  });

  it('el pie tiene que declarar más o decir son buenas', () => {
    const s = run(game(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 30 }],
    ]);
    expect(available(s, 1).declareOptions).toEqual([31, 32, 33]);
    expect(() => applyAction(s, 1, { type: 'declare', points: 30 })).toThrow(IllegalAction);
    const t = applyAction(s, 1, { type: 'declare', points: 31 });
    expect(t.hand.envido.winner).toBe(1);
    expect(t.hand.envido.declared).toBe(31);
  });

  it('irse al mazo con envido querido sin resolver lo pierde', () => {
    const s = run(game(), [
      [0, { type: 'envido', call: 'real' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, { type: 'mazo' }],
    ]);
    expect(s.scores).toEqual([0, 4]);
  });

  it('a 6 exacto no hay mazo', () => {
    const s = game({ target: 6, exact: true });
    expect(available(s, 0).mazo).toBe(false);
    expect(() => applyAction(s, 0, { type: 'mazo' })).toThrow(IllegalAction);
    const t = run(s, [[0, { type: 'truco' }]]);
    expect(available(t, 1).mazo).toBe(false);
  });

  it('falta envido vale lo que le falta al que va ganando', () => {
    let s = game({ target: 15 });
    s = { ...s, scores: [10, 4] };
    s = run(s, [
      [0, { type: 'envido', call: 'falta' }],
      [1, { type: 'quiero' }],
    ]);
    expect(s.hand.envido.points).toBe(5);
  });
});

describe('modo a 6 exacto', () => {
  it('no hay falta envido', () => {
    const s = game({ target: 6, exact: true });
    expect(available(s, 0).envido).toEqual(['envido', 'real']);
  });

  it('el que se pasa pierde (se suma todo: envido y truco)', () => {
    let s = game({ target: 6, exact: true });
    s = { ...s, scores: [4, 4] };
    s = run(s, [
      [0, { type: 'envido', call: 'real' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('4-oro')],
      [0, play('6-copa')],
      [1, play('4-basto')],
    ]);
    expect(s.scores).toEqual([8, 4]);
    expect(s.winner).toBe(1);
  });

  it('llegar a 6 con el envido y ganar la mano = te pasás', () => {
    let s = game({ target: 6, exact: true });
    s = { ...s, scores: [3, 0] };
    s = run(s, [
      [0, { type: 'envido', call: 'real' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('4-oro')],
      [0, play('6-copa')],
      [1, play('4-basto')],
    ]);
    expect(s.scores).toEqual([7, 0]);
    expect(s.winner).toBe(1);
  });

  it('si los dos llegan a 6 se tira una moneda', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.7);
    let s = game({ target: 6, exact: true });
    s = { ...s, scores: [3, 5] };
    s = run(s, [
      [0, { type: 'envido', call: 'real' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('7-copa')],
      [1, play('1-espada')],
      [1, play('1-basto')],
      [0, play('6-copa')],
    ]);
    spy.mockRestore();
    expect(s.scores).toEqual([6, 6]);
    expect(s.hand.coin).toBe(1);
    expect(s.winner).toBe(1);
  });

  it('exactResult', () => {
    expect(exactResult([6, 7], 6)).toBe(0);
    expect(exactResult([7, 3], 6)).toBe(1);
    expect(exactResult([6, 6], 6)).toBe('coin');
    expect(exactResult([7, 8], 6)).toBe('coin');
    expect(exactResult([5, 4], 6)).toBeNull();
  });

  it('llegar justo a 6 gana', () => {
    let s = game({ target: 6, exact: true });
    s = { ...s, scores: [5, 0] };
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-oro')],
      [0, play('1-basto')],
      [1, play('4-basto')],
    ]);
    expect(s.winner).toBe(0);
  });
});

describe('variante A: fichas', () => {
  it('cobra la carta y obliga a guardar 1 ficha por carta restante', () => {
    let s = game({ budget: { ...DEFAULT_BUDGET, mode: 'fixed', perHand: 20 } });
    s = applyAction(s, 0, play('1-espada'));
    expect(s.fichas[0]).toBe(6);
    s = applyAction(s, 1, play('4-oro'));
    // Le quedan 6 y falta 1 carta después de esta: puede gastar hasta 5.
    const playable = available(s, 0).playableCards;
    expect(playable).toContain('10-oro');
    expect(playable).not.toContain('11-oro');
    expect(() => applyAction(s, 0, play('7-espada'))).toThrow(IllegalAction);
  });

  it('fijas: se reinician cada mano', () => {
    let s = game({ budget: { ...DEFAULT_BUDGET, mode: 'fixed', perHand: 30 } });
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-oro')],
      [0, play('1-basto')],
      [1, play('4-basto')],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.fichas).toEqual([30, 30]);
  });

  it('con recarga: se acumulan con tope', () => {
    let s = game({ budget: { ...DEFAULT_BUDGET, mode: 'recharge', start: 30, recharge: 20, cap: 50 } });
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-oro')],
      [0, play('1-basto')],
      [1, play('4-basto')],
      [0, { type: 'nextHand' }],
    ]);
    // Jugador 1: 30 - 27 + 20 = 23. Jugador 2: 30 - 2 + 20 = 48.
    expect(s.fichas).toEqual([23, 48]);
    s = run(s, [
      [1, play('4-oro')],
      [0, play('5-oro')],
      [0, play('4-basto')],
      [1, play('5-basto')],
      [1, play('4-copa')],
      [0, play('5-copa')],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.fichas[1]).toBe(50);
  });
});

describe('variante C: mazo que se gasta', () => {
  it('las cartas tiradas no vuelven en la mano siguiente', () => {
    let s = game({ persistentDeck: true });
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-oro')],
      [0, play('1-basto')],
      [1, play('4-basto')],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.pool).toHaveLength(36);
    expect(s.pool).not.toContain('1-espada');
  });

  it('se rearma cuando quedan menos de 6', () => {
    let s = game({ persistentDeck: true });
    s = { ...s, pool: s.pool.slice(0, 8) };
    const [a, b, c, d] = s.pool;
    s = run(s, [
      [0, { type: 'mazo' }],
    ]);
    expect(s.pool).toHaveLength(8);
    s = applyAction(s, 0, { type: 'nextHand' });
    expect(s.pool).toHaveLength(8);
    s = run(s, [
      [1, play(a)],
      [0, play(b)],
    ]);
    const next = s.hand.turn;
    s = run(s, [
      [next, play(c)],
      [next === 0 ? 1 : 0, play(d)],
    ]);
    if (s.hand.phase !== 'over') {
      const t = s.hand.turn;
      s = run(s, [
        [t, play(s.pool[0])],
        [t === 0 ? 1 : 0, play(s.pool[1])],
      ]);
    }
    expect(s.pool.length).toBeLessThan(6);
    s = applyAction(s, 0, { type: 'nextHand' });
    expect(s.pool).toHaveLength(40);
  });
});
