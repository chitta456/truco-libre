import { describe, expect, it } from 'vitest';
import type { CardId } from '../engine/cards';
import { envidoOf } from '../engine/cards';
import {
  createTeamGame,
  pendingAsk,
  teamActor,
  teamApply,
  type Seat,
  type TeamAction,
  type TeamConfig,
  type TeamState,
} from '../engine/team';
import type { AiStyle } from '../engine/types';
import { aiSenas, decideTeam, decideTeamRaw } from './team';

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

function config(size: 2 | 3, overrides: Partial<TeamConfig> = {}): TeamConfig {
  const n = size * 2;
  return {
    size,
    flor: false,
    persistentDeck: true,
    target: 30,
    picaPica: false,
    names: Array.from({ length: n }, (_, i) => `J${i}`),
    ai: Array(n).fill('calculadora'),
    ...overrides,
  };
}

function withHands(s: TeamState, hands: CardId[][]): TeamState {
  const t = structuredClone(s);
  t.hand.dealt = hands.map((h) => [...h]);
  t.hand.hands = hands.map((h) => [...h]);
  return t;
}

/** Si la IA pregunta los tantos, le contestan los compañeros y vuelve a decidir. */
function afterAsk(s: TeamState, me: Seat, a: TeamAction | null, rng: () => number): [TeamState, TeamAction | null] {
  if (a?.type !== 'ask') return [s, a];
  s = teamApply(s, me, a);
  for (let q = 0; q < s.hand.hands.length; q++)
    if (pendingAsk(s, q)) s = teamApply(s, q, { type: 'tell', points: envidoOf(s.hand.dealt[q]) });
  return [s, decideTeamRaw(s, me, { style: 'calculadora', rng })];
}

function selfPlay(cfg: TeamConfig, seed: number) {
  const rng = seeded(seed);
  let s = createTeamGame(cfg, seed);
  let actions = 0;
  let slowest = 0;
  while (s.winner === null && actions < 3000) {
    const a = teamActor(s);
    if (a === null) {
      s = teamApply(s, 0, { type: 'nextHand' });
      continue;
    }
    if (s.hand.senas.length === 0)
      for (let q = 0; q < s.hand.hands.length; q++) for (const sign of aiSenas(s, q)) s = teamApply(s, q, { type: 'sena', sign });
    // Los compañeros contestan los tantos que les preguntan (como hace la app con la compu).
    for (let q = 0; q < s.hand.hands.length; q++)
      while (pendingAsk(s, q)) s = teamApply(s, q, { type: 'tell', points: envidoOf(s.hand.dealt[q]) });
    const style = cfg.ai[a] as AiStyle;
    const t0 = performance.now();
    const action = decideTeam(s, a, { style, rng });
    slowest = Math.max(slowest, performance.now() - t0);
    expect(action).not.toBeNull();
    s = teamApply(s, a, action!);
    actions++;
  }
  return { s, actions, slowest };
}

describe('IA de equipos: partidas enteras', () => {
  for (const [name, cfg] of [
    ['2 contra 2', config(2)],
    ['2 contra 2 con flor, pícaras contra calculadoras', config(2, { flor: true, ai: ['picara', 'calculadora', 'picara', 'calculadora'] })],
    ['3 contra 3 con pica-pica', config(3, { picaPica: true })],
    ['3 contra 3 con flor a 15', config(3, { flor: true, target: 15 })],
  ] as const) {
    // Partidas enteras: en GitHub Actions a veces pasan los 5 s por defecto (dic 2026 tardó 5,2 s y frenó el deploy).
    it(name, () => {
      const { s, slowest } = selfPlay(cfg as TeamConfig, 3);
      expect(s.winner).not.toBeNull();
      expect(slowest).toBeLessThan(3000);
    }, 60_000);
  }
});

describe('IA de equipos: decisiones', () => {
  it('si el compañero va ganando la baza tira la más baja', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['1-espada', '4-oro', '5-copa'],
      ['4-copa', '5-copa', '6-copa'],
      ['3-oro', '7-basto', '12-copa'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = teamApply(s, 0, { type: 'play', card: '1-espada' });
    s = teamApply(s, 1, { type: 'play', card: '4-copa' });
    let a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    [s, a] = afterAsk(s, 2, a, seeded(1));
    if (a?.type === 'truco') {
      s = teamApply(teamApply(teamApply(s, 2, a), 3, { type: 'quiero' }), 1, { type: 'quiero' });
      a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    }
    expect(a).toEqual({ type: 'play', card: '7-basto' });
  });

  it('si el rival va ganando la mata con la más baja que alcanza', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['4-oro', '5-copa', '6-basto'],
      ['3-copa', '5-espada', '6-copa'],
      ['1-espada', '1-copa', '12-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = teamApply(s, 0, { type: 'play', card: '4-oro' });
    s = teamApply(s, 1, { type: 'play', card: '3-copa' });
    let a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    [s, a] = afterAsk(s, 2, a, seeded(1));
    if (a?.type === 'truco') {
      s = teamApply(teamApply(teamApply(s, 2, a), 3, { type: 'quiero' }), 1, { type: 'quiero' });
      a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    }
    expect(a).toEqual({ type: 'play', card: '1-espada' });
  });

  it('con 33 quiere el envido', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['4-oro', '5-oro', '6-basto'],
      ['7-copa', '6-copa', '1-espada'],
      ['1-basto', '1-copa', '12-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    // Canta el pie (el 2); contestan el 3 y el 1.
    s = teamApply(s, 0, { type: 'play', card: '6-basto' });
    s = teamApply(s, 1, { type: 'play', card: '1-espada' });
    s = teamApply(s, 2, { type: 'envido', call: 'envido' });
    const a = decideTeamRaw(s, 1, { style: 'calculadora', rng: seeded(1) });
    expect(a?.type === 'quiero' || a?.type === 'envido').toBe(true);
  });

  it('declara sus tantos de verdad o dice son buenas', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['4-oro', '5-oro', '6-basto'], // 29
      ['7-copa', '6-copa', '1-espada'], // 33
      ['1-basto', '1-copa', '12-basto'], // 21
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = teamApply(s, 0, { type: 'play', card: '6-basto' });
    s = teamApply(s, 1, { type: 'play', card: '1-espada' });
    s = teamApply(s, 2, { type: 'envido', call: 'envido' });
    s = teamApply(s, 3, { type: 'quiero' });
    s = teamApply(s, 1, { type: 'quiero' });
    expect(decideTeamRaw(s, 0, { style: 'calculadora', rng: seeded(1) })).toEqual({ type: 'declare', points: 29 });
    s = teamApply(s, 0, { type: 'declare', points: 29 });
    expect(decideTeamRaw(s, 1, { style: 'calculadora', rng: seeded(1) })).toEqual({ type: 'declare', points: 33 });
    s = teamApply(s, 1, { type: 'declare', points: 33 });
    expect(decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) })).toEqual({ type: 'sonBuenas' });
  });

  it('el pie pregunta los tantos antes de cantar el envido y canta si el compañero tiene', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['7-oro', '6-oro', '4-copa'], // 33
      ['4-espada', '5-espada', '6-basto'],
      ['1-basto', '12-copa', '3-espada'], // 3
      ['4-oro', '11-copa', '6-espada'],
    ]);
    s.hand.senas = [];
    s = teamApply(s, 0, { type: 'play', card: '4-copa' });
    s = teamApply(s, 1, { type: 'play', card: '6-basto' });
    expect(decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) })).toEqual({ type: 'ask' });
    s = teamApply(s, 2, { type: 'ask' });
    s = teamApply(s, 0, { type: 'tell', points: 33 });
    const a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    expect(a?.type).toBe('envido');
  });

  it('no quiere un falta envido sin tantos aunque vaya ganando (y aunque el compañero pueda tener)', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['7-oro', '6-oro', '4-copa'],
      ['4-espada', '5-copa', '6-basto'], // 6
      ['1-basto', '12-copa', '3-espada'],
      ['4-oro', '11-copa', '7-espada'], // 7
    ]);
    s.hand.senas = [];
    s.scores = [5, 25];
    s = teamApply(s, 0, { type: 'play', card: '4-copa' });
    s = teamApply(s, 1, { type: 'play', card: '6-basto' });
    s = teamApply(s, 2, { type: 'envido', call: 'falta' });
    expect(decideTeamRaw(s, 1, { style: 'calculadora', rng: seeded(1) })).toEqual({ type: 'noQuiero' });
    expect(decideTeamRaw(s, 3, { style: 'calculadora', rng: seeded(2) })).toEqual({ type: 'noQuiero' });
  });

  it('con las dos mejores cartas del equipo canta o quiere el truco', () => {
    let s = withHands(createTeamGame(config(2), 5), [
      ['1-espada', '1-basto', '7-espada'],
      ['4-copa', '5-copa', '6-copa'],
      ['3-oro', '7-basto', '12-copa'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = teamApply(s, 0, { type: 'play', card: '7-espada' });
    s = teamApply(s, 1, { type: 'truco' });
    let a = decideTeamRaw(s, 2, { style: 'calculadora', rng: seeded(1) });
    [s, a] = afterAsk(s, 2, a, seeded(1));
    expect(['quiero', 'truco', 'envido']).toContain(a?.type);
  });
});
