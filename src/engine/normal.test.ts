import { describe, expect, it } from 'vitest';
import type { CardId } from './cards';
import { DEFAULT_CONFIG, IllegalAction, applyAction, available, createGame } from './game';
import type { Action, GameConfig, GameState, PlayerId } from './types';

function game(overrides: Partial<GameConfig> = {}, seed = 1): GameState {
  return createGame({ ...DEFAULT_CONFIG, mode: 'normal', persistentDeck: true, ...overrides }, seed);
}

/** Fija las cartas repartidas (para que los tests no dependan del azar). */
function withHands(s: GameState, h0: CardId[], h1: CardId[]): GameState {
  const t = structuredClone(s);
  t.hand.dealt = [h0, h1];
  t.hand.hands = [[...h0], [...h1]];
  return t;
}

function run(s: GameState, steps: [PlayerId, Action][]): GameState {
  return steps.reduce((acc, [p, a]) => applyAction(acc, p, a), s);
}

const play = (card: CardId): Action => ({ type: 'play', card });

describe('modo normal: reparto', () => {
  it('reparte 3 cartas distintas a cada uno y solo podés tirar las tuyas', () => {
    const s = game();
    const [a, b] = s.hand.dealt!;
    expect(a).toHaveLength(3);
    expect(b).toHaveLength(3);
    expect(new Set([...a, ...b]).size).toBe(6);
    expect(available(s, 0).playableCards.sort()).toEqual([...a].sort());
    expect(() => applyAction(s, 0, play(b[0]))).toThrow(IllegalAction);
  });

  it('el reparto es reproducible con la misma semilla', () => {
    expect(game({}, 42).hand.dealt).toEqual(game({}, 42).hand.dealt);
    expect(game({}, 42).hand.dealt).not.toEqual(game({}, 43).hand.dealt);
  });

  it('salen del mazo las cartas tiradas; las que nadie vio vuelven', () => {
    let s = withHands(game(), ['1-espada', '1-basto', '4-oro'], ['4-copa', '5-copa', '6-oro']);
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-copa')],
      [0, play('1-basto')],
      [1, play('5-copa')],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.pool).toHaveLength(36);
    expect(s.pool).toContain('4-oro');
    expect(s.pool).toContain('6-oro');
    s = applyAction(s, 0, { type: 'nextHand' });
    expect(s.pool).toHaveLength(36);
  });

  it('con menos de 6 cartas en el mazo se rearma', () => {
    let s = withHands(game(), ['1-espada', '1-basto', '4-oro'], ['4-copa', '5-copa', '6-oro']);
    s = { ...s, pool: ['1-espada', '1-basto', '4-oro', '4-copa', '5-copa', '6-oro', '7-oro'] };
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-copa')],
      [0, play('1-basto')],
      [1, play('5-copa')],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.pool).toHaveLength(40);
    expect(s.hand.dealt![0]).toHaveLength(3);
  });
});

describe('modo normal: envido', () => {
  const base = () => withHands(game(), ['7-copa', '6-copa', '4-oro'], ['1-espada', '1-basto', '12-oro']);

  it('el ganador muestra sus cartas al final y tienen que dar exacto', () => {
    const s = run(base(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, play('4-oro')],
      [1, play('1-espada')],
      [1, play('1-basto')],
      [0, play('7-copa')],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ player: 0, points: 2 });
    // Mostró el 6 de copa (el 7 ya lo había tirado): sale del mazo.
    expect(s.hand.shown![0]).toEqual(['6-copa']);
    expect(s.pool).not.toContain('6-copa');
  });

  it('si dijo un número que no tiene, el envido es del otro', () => {
    const s = run(base(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 30 }],
      [1, { type: 'sonBuenas' }],
      [0, play('4-oro')],
      [1, play('1-espada')],
      [1, play('1-basto')],
      [0, play('7-copa')],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ player: 1, points: 2 });
    expect(s.hand.shown![0]).toEqual([]);
  });

  it('irse al mazo no pierde el envido: igual se muestra', () => {
    const s = run(base(), [
      [0, { type: 'envido', call: 'envido' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [0, { type: 'mazo' }],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ player: 0, points: 2 });
    expect(s.hand.trucoAward).toMatchObject({ player: 1, points: 1 });
    expect(s.hand.shown![0].sort()).toEqual(['6-copa', '7-copa']);
  });
});

describe('modo normal: mazo en primera', () => {
  it('sin envido cantado, el rival suma 2 (1 por el envido) y queda en el historial', () => {
    let s = game({ playerNames: ['Pedro', 'Compu'] });
    const p = s.hand.mano;
    s = applyAction(s, p, { type: 'mazo' });
    expect(s.hand.envidoAward).toMatchObject({ player: 1 - p, points: 1 });
    expect(s.scores[1 - p]).toBe(2);
    expect(s.log).toContain(`${s.config.playerNames[p]} se va al mazo`);
  });

  it('es fijo: una opción vieja guardada en false no lo apaga', () => {
    let s = game({ mazoEnvido: false });
    s = applyAction(s, s.hand.mano, { type: 'mazo' });
    expect(s.scores[0] + s.scores[1]).toBe(2);
  });

  it('terminada la primera baza, irse al mazo da solo 1', () => {
    let s = game();
    const p = s.hand.mano;
    const q = (1 - p) as PlayerId;
    s = applyAction(s, p, { type: 'play', card: s.hand.hands![p][0] });
    s = applyAction(s, q, { type: 'play', card: s.hand.hands![q][0] });
    const next = s.hand.turn;
    s = applyAction(s, next, { type: 'mazo' });
    expect(s.hand.envidoAward).toBeNull();
    expect(s.scores[0] + s.scores[1]).toBe(1);
  });

  it('con truco querido no suma el envido (ya no se podía cantar)', () => {
    let s = game();
    const p = s.hand.mano;
    s = run(s, [
      [p, { type: 'truco' }],
      [(1 - p) as PlayerId, { type: 'quiero' }],
      [p, { type: 'mazo' }],
    ]);
    expect(s.scores[1 - p]).toBe(2);
  });

  it('contestando un truco con el mazo, sí (el envido estaba primero)', () => {
    let s = game();
    const p = s.hand.mano;
    s = run(s, [
      [p, { type: 'truco' }],
      [(1 - p) as PlayerId, { type: 'mazo' }],
    ]);
    expect(s.scores[p]).toBe(2);
  });
});

describe('modo normal: flor', () => {
  it('sin flor activada no se puede cantar', () => {
    const s = withHands(game({ flor: false }), ['7-copa', '6-copa', '5-copa'], ['1-espada', '1-basto', '12-oro']);
    expect(available(s, 0).flor).toBe(false);
  });

  it('flor vale 3, anula el envido y se muestra', () => {
    let s = withHands(game({ flor: true }), ['7-copa', '6-copa', '5-copa'], ['1-espada', '1-basto', '12-oro']);
    expect(available(s, 0).flor).toBe(true);
    expect(available(s, 1).flor).toBe(false);
    s = applyAction(s, 0, { type: 'flor' });
    expect(available(s, 0).envido).toEqual([]);
    s = run(s, [
      [0, play('5-copa')],
      [1, play('1-espada')],
      [1, play('1-basto')],
      [0, play('6-copa')],
    ]);
    expect(s.hand.florAward).toMatchObject({ player: 0, points: 3 });
    expect(s.scores).toEqual([3, 1]);
    expect(s.hand.shown![0]).toEqual(['7-copa']);
  });

  it('cantarla como respuesta a un envido lo anula', () => {
    let s = withHands(game({ flor: true }), ['1-espada', '1-basto', '12-oro'], ['7-copa', '6-copa', '5-copa']);
    s = applyAction(s, 0, { type: 'envido', call: 'envido' });
    expect(available(s, 1).flor).toBe(true);
    s = applyAction(s, 1, { type: 'flor' });
    expect(s.hand.envido.status).toBe('none');
    expect(s.hand.phase).toBe('play');
    expect(s.hand.turn).toBe(0);
  });

  it('flor contra flor: la más alta se lleva 6', () => {
    let s = withHands(game({ flor: true }), ['7-copa', '6-copa', '5-copa'], ['7-oro', '6-oro', '4-oro']);
    s = run(s, [
      [0, { type: 'flor' }],
      [0, play('5-copa')],
      [1, { type: 'flor' }],
      [1, play('4-oro')],
      [0, play('6-copa')],
      [1, play('6-oro')], // parda: gana el que ganó la 1ª
    ]);
    // Copa: 20 + 7 + 6 + 5 = 38; oro: 20 + 7 + 6 + 4 = 37.
    expect(s.hand.florAward).toMatchObject({ player: 0, points: 6 });
    expect(s.hand.shown![1].sort()).toEqual(['7-oro']);
  });
});
