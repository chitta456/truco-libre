import { describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET, DEFAULT_CONFIG, actor, applyAction, createGame } from '../engine/game';
import type { CardId } from '../engine/cards';
import type { AiStyle, GameConfig, GameState } from '../engine/types';
import { chooseAction } from './decide';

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

const CONFIGS: [string, Partial<GameConfig>][] = [
  ['original', {}],
  ['A fijas', { budget: { ...DEFAULT_BUDGET, mode: 'fixed' } }],
  ['A recarga', { budget: { ...DEFAULT_BUDGET, mode: 'recharge' } }],
  ['C', { persistentDeck: true }],
  ['A+C', { budget: { ...DEFAULT_BUDGET }, persistentDeck: true }],
  ['a 6 exacto', { target: 6, exact: true }],
  ['normal', { mode: 'normal', persistentDeck: true }],
  ['normal con flor', { mode: 'normal', persistentDeck: true, flor: true }],
  ['normal a 6 exacto', { mode: 'normal', persistentDeck: true, flor: true, target: 6, exact: true }],
  ['normal sin gastar mazo a 30', { mode: 'normal', persistentDeck: false, target: 30 }],
];

/** Juega una partida completa IA contra IA. Falla si alguna acción es inválida. */
function selfPlay(overrides: Partial<GameConfig>, styles: [AiStyle, AiStyle], seed: number) {
  const rng = seeded(seed);
  let s: GameState = createGame({ ...DEFAULT_CONFIG, ...overrides }, seed);
  let actions = 0;
  let slowest = 0;
  while (s.winner === null && actions < 2000) {
    if (s.hand.phase === 'over') {
      s = applyAction(s, 0, { type: 'nextHand' });
      continue;
    }
    const p = actor(s)!;
    const t0 = performance.now();
    const a = chooseAction(s, p, { style: styles[p], rng });
    slowest = Math.max(slowest, performance.now() - t0);
    expect(a).not.toBeNull();
    s = applyAction(s, p, a!);
    actions++;
  }
  return { s, actions, slowest };
}

describe('IA', () => {
  it('como mano en la original (sin envido) canta truco y tira el ancho de espada', () => {
    let s = createGame(DEFAULT_CONFIG);
    s.hand.envido.status = 'rejected'; // sin envido posible, solo cuenta el truco
    // Tiene la mano ganada: primero canta truco.
    expect(chooseAction(s, 0, { style: 'calculadora' })).toEqual({ type: 'truco' });
    s = applyAction(s, 0, { type: 'truco' });
    s = applyAction(s, 1, { type: 'quiero' });
    expect(chooseAction(s, 0, { style: 'calculadora' })).toEqual({ type: 'play', card: '1-espada' });
  });

  it('dice no quiero si el truco está perdido', () => {
    // J1 ganó la 1ª con el ancho de espada y sale con el ancho de basto disponible: J2 no puede ganar.
    let s = createGame(DEFAULT_CONFIG);
    s = applyAction(s, 0, { type: 'play', card: '1-espada' });
    s = applyAction(s, 1, { type: 'play', card: '4-copa' });
    s = applyAction(s, 0, { type: 'truco' });
    expect(chooseAction(s, 1, { style: 'calculadora' })).toEqual({ type: 'noQuiero' });
  });

  it('no quiere un falta envido sin tantos, ni yendo ganando ni yendo perdiendo', () => {
    const cfg: GameConfig = { ...DEFAULT_CONFIG, mode: 'normal', persistentDeck: true, target: 30 };
    let seed = 1;
    while (actor(createGame(cfg, seed)) !== 0) seed++;
    for (const scores of [[5, 25], [20, 5], [0, 0]] as [number, number][]) {
      let s = createGame(cfg, seed);
      s.scores = scores;
      const hands = [['7-oro', '6-oro', '4-copa'], ['4-espada', '5-copa', '6-basto']];
      s.hand.dealt = hands.map((h) => [...h]) as typeof s.hand.dealt;
      s.hand.hands = hands.map((h) => [...h]) as typeof s.hand.hands;
      s = applyAction(s, 0, { type: 'envido', call: 'falta' });
      for (const style of ['calculadora', 'picara'] as AiStyle[])
        expect(chooseAction(s, 1, { style, rng: seeded(3) })).toEqual({ type: 'noQuiero' });
    }
  });

  describe('truco normal: cantar y subir (el rival no ve las cartas de la compu)', () => {
    const cfg: GameConfig = { ...DEFAULT_CONFIG, mode: 'normal', persistentDeck: true };
    /** Partida con las manos armadas; J1 (vos) es mano y la compu es J2. */
    function dealt(human: CardId[], ai: CardId[]): GameState {
      let seed = 1;
      while (actor(createGame(cfg, seed)) !== 0) seed++;
      const s = createGame(cfg, seed);
      const hands = [human, ai];
      s.hand.dealt = hands.map((h) => [...h]) as typeof s.hand.dealt;
      s.hand.hands = hands.map((h) => [...h]) as typeof s.hand.hands;
      return s;
    }
    const plays = (s: GameState, cards: [0 | 1, CardId][]) =>
      cards.reduce((t, [p, card]) => applyAction(t, p, { type: 'play', card }), s);

    it('con la mano ganada en la tercera, canta truco antes de tirar (cantar no pierde nada)', () => {
      let s = dealt(['7-oro', '4-copa', '5-basto'], ['6-copa', '3-basto', '1-espada']);
      s = plays(s, [[0, '7-oro'], [1, '6-copa'], [0, '4-copa'], [1, '3-basto']]);
      for (const style of ['calculadora', 'picara'] as AiStyle[])
        expect(chooseAction(s, 1, { style, rng: seeded(5) })).toEqual({ type: 'truco' });
    });

    it('si le cantan truco con la mano ganada, sube a retruco', () => {
      let s = dealt(['4-copa', '7-oro', '5-basto'], ['3-basto', '6-copa', '1-espada']);
      s = plays(s, [[0, '4-copa'], [1, '3-basto'], [1, '6-copa'], [0, '7-oro']]);
      s = applyAction(s, 0, { type: 'truco' });
      expect(chooseAction(s, 1, { style: 'calculadora', rng: seeded(5) })).toEqual({ type: 'truco' });
    });

    it('reporte 61f80a8: quiso el truco y en la tercera tiene un 3 (gana 7 de cada 10): sube a retruco antes de tirar', () => {
      let s = dealt(['2-copa', '5-oro', '4-espada'], ['6-basto', '10-copa', '3-basto']);
      s = applyAction(s, 0, { type: 'truco' });
      s = applyAction(s, 1, { type: 'quiero' });
      s = plays(s, [[0, '2-copa'], [1, '6-basto'], [0, '5-oro'], [1, '10-copa']]);
      for (const style of ['calculadora', 'picara'] as AiStyle[])
        expect(chooseAction(s, 1, { style, rng: seeded(5) })).toEqual({ type: 'truco' });
    });

    it('con 33 le sube al envido; con 29 no lo rechaza', () => {
      let s = dealt(['4-espada', '5-copa', '6-basto'], ['7-oro', '6-oro', '4-copa']);
      s = applyAction(s, 0, { type: 'envido', call: 'envido' });
      expect(chooseAction(s, 1, { style: 'calculadora', rng: seeded(5) })?.type).toBe('envido');
      let t = dealt(['4-espada', '5-copa', '6-basto'], ['7-copa', '2-copa', '4-basto']);
      t = applyAction(t, 0, { type: 'envido', call: 'envido' });
      expect(chooseAction(t, 1, { style: 'calculadora', rng: seeded(5) })?.type).not.toBe('noQuiero');
    });

    it('a 30, yendo 29: canta falta (vale 1 y gana la partida) en vez de querer o no querer', () => {
      const at = (scores: [number, number], ai: CardId[]) => {
        let s = dealt(['4-espada', '5-oro', '6-oro'], ai);
        s.config = { ...s.config, target: 30 };
        s.scores = scores;
        return applyAction(s, 0, { type: 'envido', call: 'envido' });
      };
      const rng = seeded(5);
      for (const scores of [[5, 29], [20, 29], [28, 29]] as [number, number][]) {
        expect(chooseAction(at(scores, ['4-copa', '5-basto', '6-espada']), 1, { style: 'calculadora', rng })).toEqual({
          type: 'envido',
          call: 'falta',
        });
        expect(chooseAction(at(scores, ['7-copa', '2-copa', '4-basto']), 1, { style: 'calculadora', rng })).toEqual({
          type: 'envido',
          call: 'falta',
        });
      }
      // Con 29 de tantos, al final de una partida casi ganada, ya no dice no quiero (los márgenes se achican).
      let t = dealt(['4-espada', '5-oro', '6-oro'], ['7-copa', '2-copa', '4-basto']);
      t.config = { ...t.config, target: 30 };
      t.scores = [27, 5];
      t = applyAction(t, 0, { type: 'envido', call: 'envido' });
      expect(chooseAction(t, 1, { style: 'calculadora', rng })?.type).not.toBe('noQuiero');
      // Lejos del final el falta vale mucho más que no querer: sin tantos, no quiero.
      expect(chooseAction(at([5, 10], ['4-copa', '5-basto', '6-espada']), 1, { style: 'calculadora', rng })).toEqual({
        type: 'noQuiero',
      });
    });
  });

  for (const [name, cfg] of CONFIGS) {
    it(`juega partidas completas sin errores: ${name}`, () => {
      for (const [i, styles] of ([
        ['calculadora', 'calculadora'],
        ['picara', 'calculadora'],
      ] as [AiStyle, AiStyle][]).entries()) {
        const { s, slowest } = selfPlay(cfg, styles, 1234 + i);
        expect(s.winner).not.toBeNull();
        // Cada decisión tiene que ser rápida para que se pueda jugar.
        expect(slowest).toBeLessThan(4000);
      }
    }, 120000);
  }
});
