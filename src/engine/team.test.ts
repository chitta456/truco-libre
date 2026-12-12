import { describe, expect, it } from 'vitest';
import type { CardId } from './cards';
import { IllegalAction } from './game';
import {
  createTeamGame,
  senaMatches,
  senasFor,
  canAsk,
  mazoAsked,
  openMazoVote,
  pendingAsk,
  redactTeam,
  teamActor,
  teamActors,
  teamApply,
  teamAvailable,
  type TeamAction,
  type TeamConfig,
  type TeamState,
} from './team';

function config(size: 2 | 3, overrides: Partial<TeamConfig> = {}): TeamConfig {
  const n = size * 2;
  return {
    size,
    flor: false,
    persistentDeck: true,
    target: 30,
    picaPica: false,
    names: Array.from({ length: n }, (_, i) => `J${i}`),
    ai: Array(n).fill(null),
    ...overrides,
  };
}

function game(size: 2 | 3, overrides: Partial<TeamConfig> = {}, seed = 1): TeamState {
  return createTeamGame(config(size, overrides), seed);
}

/** Fija las cartas repartidas. */
function withHands(s: TeamState, hands: CardId[][]): TeamState {
  const t = structuredClone(s);
  t.hand.dealt = hands.map((h) => [...h]);
  t.hand.hands = hands.map((h) => [...h]);
  return t;
}

function run(s: TeamState, steps: [number, TeamAction][]): TeamState {
  return steps.reduce((acc, [p, a]) => (a.type === 'mazo' ? mazo(acc, p) : teamApply(acc, p, a)), s);
}

/** Se va al mazo el equipo de `seat`: dicen que sí todos (en el pica-pica, el del duelo solo). */
function mazo(s: TeamState, seat: number): TeamState {
  let t = teamApply(s, seat, { type: 'mazo' });
  if (s.hand.kind === 'pica') return t;
  for (let q = 0; q < s.hand.played.length; q++)
    if (q !== seat && q % 2 === seat % 2 && t.hand.phase !== 'over') t = teamApply(t, q, { type: 'mazo' });
  return t;
}

const play = (card: CardId): TeamAction => ({ type: 'play', card });

const ENVIDO_HANDS: CardId[][] = [
  ['7-oro', '12-oro', '4-basto'], // 27
  ['6-copa', '4-copa', '1-espada'], // 30
  ['7-espada', '5-espada', '1-basto'], // 32
  ['5-basto', '2-basto', '3-oro'], // 27
];

describe('equipos: reparto y turnos', () => {
  it('2 contra 2: reparte 3 cartas distintas a cada uno y se juega en orden', () => {
    const s = game(2);
    expect(s.hand.dealt).toHaveLength(4);
    expect(new Set(s.hand.dealt.flat()).size).toBe(12);
    expect(teamActor(s)).toBe(0);
    expect(teamAvailable(s, 1).playableCards).toEqual([]);
    expect(() => teamApply(s, 1, play(s.hand.hands[1][0]))).toThrow(IllegalAction);
    const t = teamApply(s, 0, play(s.hand.hands[0][0]));
    expect(teamActor(t)).toBe(1);
  });

  it('3 contra 3: seis asientos con 18 cartas', () => {
    const s = game(3);
    expect(s.hand.dealt).toHaveLength(6);
    expect(new Set(s.hand.dealt.flat()).size).toBe(18);
  });

  it('la baza la gana la carta más alta y empieza la siguiente el que la ganó', () => {
    let s = withHands(game(2), [
      ['4-oro', '5-oro', '6-oro'],
      ['3-copa', '4-copa', '5-copa'],
      ['4-basto', '5-basto', '6-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = run(s, [
      [0, play('4-oro')],
      [1, play('3-copa')],
      [2, play('4-basto')],
      [3, play('4-espada')],
    ]);
    expect(s.hand.bazas).toEqual([1]);
    expect(s.hand.bazaSeats).toEqual([1]);
    expect(teamActor(s)).toBe(1);
  });

  it('si las más altas son de los dos equipos es parda y empieza el mano', () => {
    let s = withHands(game(2), [
      ['3-espada', '5-oro', '6-oro'],
      ['3-copa', '4-copa', '5-copa'],
      ['4-oro', '5-basto', '6-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = run(s, [
      [0, play('3-espada')],
      [1, play('3-copa')],
      [2, play('4-oro')],
      [3, play('4-espada')],
    ]);
    expect(s.hand.bazas).toEqual(['parda']);
    expect(teamActor(s)).toBe(0);
  });

  it('si las más altas son de compañeros gana ese equipo', () => {
    let s = withHands(game(2), [
      ['3-espada', '5-oro', '6-oro'],
      ['4-copa', '5-copa', '6-copa'],
      ['3-oro', '5-basto', '6-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = run(s, [
      [0, play('3-espada')],
      [1, play('4-copa')],
      [2, play('3-oro')],
      [3, play('4-espada')],
    ]);
    expect(s.hand.bazas).toEqual([0]);
    expect(teamActor(s)).toBe(0);
  });

  it('el equipo que gana dos bazas gana la mano y cambia el mano', () => {
    let s = withHands(game(2), [
      ['1-espada', '1-basto', '4-oro'],
      ['4-copa', '5-copa', '6-copa'],
      ['4-basto', '5-basto', '6-basto'],
      ['4-espada', '5-espada', '6-espada'],
    ]);
    s = run(s, [
      [0, play('1-espada')],
      [1, play('4-copa')],
      [2, play('4-basto')],
      [3, play('4-espada')],
      [0, play('1-basto')],
      [1, play('5-copa')],
      [2, play('5-basto')],
      [3, play('5-espada')],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.scores).toEqual([1, 0]);
    s = teamApply(s, 2, { type: 'nextHand' });
    expect(s.hand.mano).toBe(1);
    expect(teamActor(s)).toBe(1);
  });
});

describe('equipos: truco', () => {
  it('contesta todo el equipo y vale lo más fuerte; si sube, contesta el equipo que había cantado', () => {
    let s = game(2);
    s = teamApply(s, 0, { type: 'truco' });
    expect(teamActors(s)).toEqual([1, 3]);
    expect(teamAvailable(s, 3).truco).toBe(2);
    expect(teamAvailable(s, 2).quiero).toBe(false);
    // Al contestar no hay mazo: "no quiero" es lo mismo y no deja afuera a los compañeros.
    expect(teamAvailable(s, 1).mazo).toBe(false);
    // Contestan en cualquier orden: el 3 no quiere y el 1 sube. Vale el retruco.
    s = teamApply(s, 3, { type: 'noQuiero' });
    expect(s.hand.phase).toBe('respondTruco');
    expect(teamActors(s)).toEqual([1]);
    expect(() => teamApply(s, 3, { type: 'quiero' })).toThrow();
    s = teamApply(s, 1, { type: 'truco' });
    expect(s.hand.trucoLevel).toBe(1);
    expect(s.hand.pendingTruco).toMatchObject({ caller: 1, level: 2 });
    expect(teamActors(s)).toEqual([0, 2]);
    s = run(s, [
      [2, { type: 'noQuiero' }],
      [0, { type: 'quiero' }],
    ]);
    expect(s.hand.trucoLevel).toBe(2);
    expect(s.hand.trucoHolder).toBe(0);
    expect(teamAvailable(s, 0).truco).toBe(3);
  });

  it('con que uno quiera, se quiere', () => {
    let s = game(3);
    s = run(s, [
      [0, { type: 'truco' }],
      [1, { type: 'noQuiero' }],
      [5, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('respondTruco');
    s = teamApply(s, 3, { type: 'quiero' });
    expect(s.hand.phase).toBe('play');
    expect(s.hand.trucoLevel).toBe(1);
    expect(s.hand.trucoHolder).toBe(1);
  });

  it('el equipo que quiso puede subir en el turno de cualquiera de los dos', () => {
    let s = game(2);
    s = run(s, [
      [0, { type: 'truco' }],
      [1, { type: 'quiero' }],
      [3, { type: 'noQuiero' }],
    ]);
    expect(teamAvailable(s, 0).truco).toBeNull();
    s = teamApply(s, 0, play(s.hand.hands[0][0]));
    expect(teamAvailable(s, 1).truco).toBe(2);
    s = teamApply(s, 1, play(s.hand.hands[1][0]));
    expect(teamAvailable(s, 2).truco).toBeNull();
  });

  it('no quiero de todos: el equipo que cantó suma', () => {
    let s = game(2);
    s = run(s, [
      [0, { type: 'truco' }],
      [1, { type: 'noQuiero' }],
      [3, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.scores).toEqual([1, 0]);
  });

  it('al mazo: lo propone uno y se va el equipo entero solo si dicen que sí todos', () => {
    let s = game(2);
    s = teamApply(s, 0, play(s.hand.hands[0][0]));
    // Lo propone J3 aunque no es su turno: la mano sigue.
    s = teamApply(s, 3, { type: 'mazo' });
    expect(s.hand.phase).toBe('play');
    expect(mazoAsked(s, 1)).toMatchObject({ by: 3 });
    expect(teamAvailable(s, 3).mazo).toBe(false);
    s = teamApply(s, 1, { type: 'mazo' });
    expect(s.hand.winner).toBe(0);
    expect(s.scores).toEqual([2, 0]);
  });

  it('al mazo: un "seguimos" cancela la propuesta y se puede volver a proponer', () => {
    let s = game(3);
    s = teamApply(s, 1, { type: 'mazo' });
    s = teamApply(s, 3, { type: 'mazo' });
    s = teamApply(s, 5, { type: 'mazoNo' });
    expect(s.hand.phase).toBe('play');
    expect(openMazoVote(s, 1)).toBeNull();
    expect(mazoAsked(s, 3)).toBeNull();
    expect(() => teamApply(s, 5, { type: 'mazoNo' })).toThrow(IllegalAction);
    s = teamApply(s, 3, { type: 'mazo' });
    expect(openMazoVote(s, 1)).toMatchObject({ by: 3 });
  });

  it('al mazo: la propuesta se cae cuando termina la baza', () => {
    let s = game(2);
    s = teamApply(s, 1, { type: 'mazo' });
    for (let q = 0; q < 4; q++) {
      const a = teamActor(s)!;
      s = teamApply(s, a, play(s.hand.hands[a][0]));
    }
    expect(openMazoVote(s, 3)).toBeNull();
    // El sí de J3 ahora es una propuesta nueva: J1 tiene que volver a decir.
    s = teamApply(s, 3, { type: 'mazo' });
    expect(s.hand.phase).toBe('play');
    expect(mazoAsked(s, 1)).toMatchObject({ by: 3 });
  });

  it('al mazo: la propuesta solo la ve el equipo', () => {
    let s = game(2);
    s = teamApply(s, 1, { type: 'mazo' });
    expect(redactTeam(s, 3).hand.mazoVote).toMatchObject({ by: 1 });
    expect(redactTeam(s, 0).hand.mazoVote).toBeNull();
    expect(redactTeam(s, 2).hand.mazoVote).toBeNull();
  });

  it('el mazo en primera es fijo: una opción vieja en false no lo apaga', () => {
    let s = game(2, { mazoEnvido: false });
    s = run(s, [[1, { type: 'mazo' }]]);
    expect(s.scores).toEqual([2, 0]);
  });

  it('mazo en primera sin envido: el otro equipo suma 2 (1 por el envido)', () => {
    let s = game(2);
    s = run(s, [
      [0, play(s.hand.hands[0][0])],
      [1, { type: 'mazo' }],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ team: 0, points: 1 });
    expect(s.scores).toEqual([2, 0]);
    expect(s.log).toContain('J1 y J3 se van al mazo');
  });

  it('mazo después de la primera baza: solo lo del truco', () => {
    let s = game(2);
    for (let q = 0; q < 4; q++) {
      const a = teamActor(s)!;
      s = teamApply(s, a, play(s.hand.hands[a][0]));
    }
    expect(s.hand.bazas).toHaveLength(1);
    s = mazo(s, teamActor(s)!);
    expect(s.hand.envidoAward).toBeNull();
    expect(s.scores[0] + s.scores[1]).toBe(1);
  });
});

describe('equipos: envido', () => {
  it('se dicen los tantos en ronda y hablan solo los del equipo que va perdiendo', () => {
    let s = withHands(game(2), ENVIDO_HANDS);
    s = run(s, [
      [0, play('4-basto')],
      [1, play('4-copa')],
      [2, { type: 'envido', call: 'envido' }],
      [3, { type: 'quiero' }],
      [1, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('declare');
    expect(teamActor(s)).toBe(0);
    expect(teamAvailable(s, 0).sonBuenas).toBe(false);
    s = teamApply(s, 0, { type: 'declare', points: 27 });
    expect(teamActor(s)).toBe(1);
    s = teamApply(s, 1, { type: 'declare', points: 30 });
    expect(teamActor(s)).toBe(2);
    expect(teamAvailable(s, 2).declareOptions).toEqual([31, 32, 33]);
    s = teamApply(s, 2, { type: 'declare', points: 32 });
    expect(teamActor(s)).toBe(3);
    s = teamApply(s, 3, { type: 'sonBuenas' });
    expect(s.hand.phase).toBe('play');
    expect(s.hand.envido.winner).toBe(2);
    expect(teamActor(s)).toBe(2);

    s = run(s, [
      [2, play('7-espada')],
      [3, play('3-oro')],
      [2, play('1-basto')],
      [3, play('5-basto')],
      [0, play('12-oro')],
      [1, play('1-espada')],
      [1, play('6-copa')],
      [2, play('5-espada')],
      [3, play('2-basto')],
      [0, play('7-oro')],
    ]);
    expect(s.hand.phase).toBe('over');
    expect(s.hand.envidoAward).toMatchObject({ team: 0, points: 2 });
    expect(s.hand.trucoAward).toMatchObject({ team: 0, points: 1 });
    expect(s.scores).toEqual([3, 0]);
  });

  it('el envido lo cantan solo los pies (el último y el anteúltimo)', () => {
    let s = game(2);
    expect(teamAvailable(s, 0).envido).toEqual([]);
    s = teamApply(s, 0, play(s.hand.hands[0][0]));
    expect(teamAvailable(s, 1).envido).toEqual([]);
    s = teamApply(s, 1, play(s.hand.hands[1][0]));
    expect(teamAvailable(s, 2).envido).toContain('envido');
    s = teamApply(s, 2, play(s.hand.hands[2][0]));
    expect(teamAvailable(s, 3).envido).toContain('envido');
    // En 3 contra 3, los pies son los dos últimos desde el mano.
    let t = game(3);
    for (const q of [0, 1, 2, 3]) {
      expect(teamAvailable(t, q).envido).toEqual([]);
      t = teamApply(t, q, play(t.hand.hands[q][0]));
    }
    expect(teamAvailable(t, 4).envido).toContain('envido');
  });
  it('si el que va ganando ya es de tu equipo no hablás', () => {
    let s = withHands(game(2), ENVIDO_HANDS);
    s = run(s, [
      [0, play('4-basto')],
      [1, play('4-copa')],
      [2, { type: 'envido', call: 'envido' }],
      [3, { type: 'quiero' }],
      [1, { type: 'noQuiero' }],
      [0, { type: 'declare', points: 27 }],
      [1, { type: 'sonBuenas' }],
    ]);
    // El 2 es compañero del que va ganando: le toca al 3.
    expect(teamActor(s)).toBe(3);
    s = teamApply(s, 3, { type: 'sonBuenas' });
    expect(s.hand.envido.winner).toBe(0);
  });
  it('si el que gana mintió, al mostrar pierde el envido', () => {
    let s = withHands(game(2), ENVIDO_HANDS);
    s = run(s, [
      [0, play('4-basto')],
      [1, play('4-copa')],
      [2, { type: 'envido', call: 'envido' }],
      [3, { type: 'quiero' }],
      [1, { type: 'quiero' }],
      [0, { type: 'declare', points: 33 }],
      [1, { type: 'sonBuenas' }],
      [3, { type: 'sonBuenas' }],
      [2, { type: 'mazo' }],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ team: 1, points: 2 });
    expect(s.scores).toEqual([0, 3]);
  });
  it('el envido está primero: contestar un truco con envido (solo el pie)', () => {
    let s = withHands(game(2), ENVIDO_HANDS);
    s = teamApply(s, 0, { type: 'truco' });
    // El 1 no es pie: no puede contestar con envido; el 3 sí.
    expect(teamAvailable(s, 1).envido).toEqual([]);
    expect(teamAvailable(s, 3).envido).toContain('envido');
    s = run(s, [
      [1, { type: 'quiero' }],
      [3, { type: 'envido', call: 'envido' }],
    ]);
    // Vale el envido (está primero): lo contesta el equipo del que cantó truco.
    expect(teamActors(s)).toEqual([0, 2]);
    s = run(s, [
      [0, { type: 'quiero' }],
      [2, { type: 'noQuiero' }],
      [0, { type: 'declare', points: 27 }],
      [1, { type: 'declare', points: 30 }],
      [2, { type: 'declare', points: 32 }],
      [3, { type: 'sonBuenas' }],
    ]);
    // Después del envido el truco se contesta de nuevo: el quiero del 1 ya no vale.
    expect(s.hand.phase).toBe('respondTruco');
    expect(teamActors(s)).toEqual([1, 3]);
  });
  it('subir el envido lo contesta el equipo del que lo había cantado', () => {
    let s = game(2);
    s = run(s, [
      [0, play(s.hand.hands[0][0])],
      [1, play(s.hand.hands[1][0])],
      [2, { type: 'envido', call: 'envido' }],
      [3, { type: 'envido', call: 'real' }],
      [1, { type: 'noQuiero' }],
    ]);
    expect(s.hand.envido.lastCaller).toBe(3);
    expect(teamActors(s)).toEqual([2, 0]);
    s = run(s, [
      [0, { type: 'noQuiero' }],
      [2, { type: 'noQuiero' }],
    ]);
    expect(s.hand.envidoAward).toMatchObject({ team: 1, points: 2 });
  });
  it('uno quiere, otro no quiere y otro sube: vale la subida', () => {
    let s = game(3);
    for (const q of [0, 1, 2, 3]) s = teamApply(s, q, play(s.hand.hands[q][0]));
    s = run(s, [
      [4, { type: 'envido', call: 'envido' }],
      [5, { type: 'quiero' }],
      [1, { type: 'noQuiero' }],
    ]);
    expect(s.hand.phase).toBe('respondEnvido');
    s = teamApply(s, 3, { type: 'envido', call: 'real' });
    expect(s.hand.envido.calls).toEqual(['envido', 'real']);
    expect(s.hand.envido.lastCaller).toBe(3);
    expect(teamActors(s)).toEqual([4, 0, 2]);
    // Si dos suben distinto, vale la más alta.
    s = run(s, [
      [4, { type: 'quiero' }],
      [0, { type: 'envido', call: 'falta' }],
      [2, { type: 'noQuiero' }],
    ]);
    expect(s.hand.envido.calls).toEqual(['envido', 'real', 'falta']);
    expect(teamActors(s)).toEqual([3, 5, 1]);
  });

  it('la votación es privada: el historial y los rivales ven solo el resultado', () => {
    let s = game(2);
    s = teamApply(s, 0, { type: 'truco' });
    const before = s.log.length;
    s = teamApply(s, 1, { type: 'noQuiero' });
    expect(s.log.length).toBe(before);
    // El rival (0) no ve lo que votó el 1; su compañero (3) sí.
    expect(redactTeam(s, 0).hand.answers[1]).toBeNull();
    expect(redactTeam(s, 3).hand.answers[1]).toEqual({ type: 'noQuiero' });
    s = teamApply(s, 3, { type: 'quiero' });
    expect(s.hand.answerWinner).toBe(3);
    expect(s.log[s.log.length - 1]).toContain(s.config.names[3]);
  });

  it('preguntar tantos a los compañeros: contestan en privado, la verdad o "poco"', () => {
    let s = withHands(game(3), [
      ['7-oro', '12-oro', '4-basto'], // 27
      ['6-copa', '4-copa', '1-espada'],
      ['7-espada', '5-espada', '1-basto'], // 32
      ['5-basto', '2-basto', '3-oro'],
      ['1-copa', '10-basto', '2-oro'], // 2
      ['4-espada', '5-oro', '6-basto'],
    ]);
    s = teamApply(s, 0, { type: 'ask' });
    expect(() => teamApply(s, 0, { type: 'ask' })).toThrow();
    expect(pendingAsk(s, 2)?.seat).toBe(0);
    expect(pendingAsk(s, 1)).toBeNull();
    expect(() => teamApply(s, 2, { type: 'tell', points: 33 })).toThrow();
    s = teamApply(s, 2, { type: 'tell', points: 32 });
    s = teamApply(s, 4, { type: 'tell', points: null });
    expect(s.hand.asks[0].replies).toEqual([null, null, 32, null, 'poco', null]);
    expect(pendingAsk(s, 2)).toBeNull();
    // Los rivales no ven la pregunta.
    expect(redactTeam(s, 1).hand.asks).toEqual([]);
    expect(redactTeam(s, 4).hand.asks).toHaveLength(1);
    // Pasada la primera baza ya no se pregunta.
    for (let q = 0; q < 6; q++) s = teamApply(s, teamActor(s)!, play(s.hand.hands[teamActor(s)!][0]));
    expect(canAsk(s, 1)).toBe(false);
  });
  it('se canta en la primera baza, antes de tirar', () => {
    let s = game(2);
    s = teamApply(s, 0, play(s.hand.hands[0][0]));
    s = teamApply(s, 1, play(s.hand.hands[1][0]));
    s = teamApply(s, 2, play(s.hand.hands[2][0]));
    expect(teamAvailable(s, 3).envido).toContain('envido');
    expect(teamAvailable(s, 2).envido).toEqual([]);
    s = teamApply(s, 3, play(s.hand.hands[3][0]));
    expect(teamAvailable(s, teamActor(s)!).envido).toEqual([]);
  });
});

describe('equipos: flor', () => {
  const FLORES: CardId[][] = [
    ['1-oro', '2-oro', '3-oro'], // 26
    ['4-copa', '5-copa', '6-copa'],
    ['4-basto', '5-basto', '6-basto'], // 35
    ['4-espada', '5-espada', '6-espada'],
  ];

  it('dos flores del mismo equipo: 3 por cada una', () => {
    let s = withHands(game(2, { flor: true }), [FLORES[0], ['4-copa', '5-copa', '6-oro'], FLORES[2], ['4-espada', '5-espada', '6-copa']]);
    s = run(s, [
      [0, { type: 'flor' }],
      [0, play('1-oro')],
      [1, play('4-copa')],
      [2, { type: 'flor' }],
      [2, play('4-basto')],
      [3, { type: 'mazo' }],
    ]);
    expect(s.hand.florAward).toMatchObject({ team: 0, points: 6 });
    expect(s.scores).toEqual([7, 0]);
  });

  it('flor contra flor: la más alta se lleva 6', () => {
    let s = withHands(game(2, { flor: true }), FLORES);
    s = run(s, [
      [0, { type: 'flor' }],
      [0, play('1-oro')],
      [1, { type: 'flor' }],
      [1, play('4-copa')],
      [2, play('4-basto')],
      [3, { type: 'flor' }],
      [3, { type: 'mazo' }],
    ]);
    // 4-5-6 de copa y de espada valen 35, más que 26: gana la del 1 (más cerca del mano).
    expect(s.hand.florAward).toMatchObject({ team: 1, points: 6 });
  });

  it('la flor tapa el envido', () => {
    let s = withHands(game(2, { flor: true }), FLORES);
    s = run(s, [
      [0, play('1-oro')],
      [1, play('4-copa')],
      [2, { type: 'envido', call: 'envido' }],
    ]);
    expect(teamAvailable(s, 3).flor).toBe(true);
    s = teamApply(s, 3, { type: 'flor' });
    expect(s.hand.envido.status).toBe('none');
    expect(teamActor(s)).toBe(2);
    expect(teamAvailable(s, 2).envido).toEqual([]);
  });
});

describe('equipos: mazo que se gasta', () => {
  it('con menos cartas que las que hacen falta se rearma', () => {
    let s = game(2);
    s = mazo(s, 0);
    s = { ...s, pool: s.pool.slice(0, 11) };
    s = teamApply(s, 0, { type: 'nextHand' });
    expect(s.pool).toHaveLength(40);
    expect(s.log.some((l) => l.includes('se rearma'))).toBe(true);
  });

  it('salen las cartas tiradas', () => {
    let s = game(2);
    const card = s.hand.hands[0][0];
    s = run(s, [
      [0, play(card)],
      [1, { type: 'mazo' }],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.pool).toHaveLength(39);
    expect(s.pool).not.toContain(card);
  });
});

describe('equipos: pica-pica', () => {
  function toPica(): TeamState {
    let s = game(3, { picaPica: true });
    s.scores = [10, 8];
    s = mazo(s, 0);
    return teamApply(s, 0, { type: 'nextHand' });
  }

  it('en 3 contra 3 se alterna con manos redondas entre 5 y 25 puntos', () => {
    const s = toPica();
    expect(s.hand.kind).toBe('pica');
    expect(s.hand.mano).toBe(1);
    expect(s.hand.duels.map((d) => d.seats)).toEqual([
      [4, 1],
      [2, 5],
      [0, 3],
    ]);
  });

  it('cada uno juega con el de enfrente, uno por vez, y los puntos van al equipo', () => {
    let s = toPica();
    const d = s.hand.duels[0];
    expect(d.game!.hand.dealt).toEqual([s.hand.dealt[4], s.hand.dealt[1]]);
    expect(teamActor(s)).toBe(1);
    expect(teamAvailable(s, 2).playableCards).toEqual([]);
    s = mazo(s, 1);
    expect(s.hand.phase).toBe('duelOver');
    // Mazo en primera: 2 (1 por el envido), también en el duelo.
    expect(s.scores).toEqual([12, 10]);
    expect(teamAvailable(s, 3).nextHand).toBe(true);
    s = teamApply(s, 0, { type: 'nextHand' });
    expect(s.hand.duel).toBe(1);
    expect(teamActor(s)).toBe(2);
    s = mazo(s, 2);
    s = teamApply(s, 0, { type: 'nextHand' });
    expect(teamActor(s)).toBe(3);
    s = mazo(s, 3);
    expect(s.hand.phase).toBe('over');
    expect(s.scores).toEqual([14, 12]);
    s = teamApply(s, 0, { type: 'nextHand' });
    expect(s.hand.kind).toBe('redondo');
    expect(s.hand.mano).toBe(2);
  });

  it('sin pica-pica o fuera del rango, todas redondas', () => {
    let s = game(3);
    s.scores = [10, 8];
    s = run(s, [
      [0, { type: 'mazo' }],
      [0, { type: 'nextHand' }],
    ]);
    expect(s.hand.kind).toBe('redondo');
    let t = game(3, { picaPica: true });
    t.scores = [3, 1];
    t = run(t, [
      [0, { type: 'mazo' }],
      [0, { type: 'nextHand' }],
    ]);
    expect(t.hand.kind).toBe('redondo');
  });
});

describe('equipos: señas y red', () => {
  it('las señas las ven solo los compañeros', () => {
    let s = game(2);
    s = teamApply(s, 2, { type: 'sena', sign: 'guiño' });
    expect(redactTeam(s, 0).hand.senas).toEqual([{ seat: 2, sign: 'guiño' }]);
    expect(redactTeam(s, 1).hand.senas).toEqual([]);
    expect(() => teamApply(s, 2, { type: 'sena', sign: 'bostezo' })).toThrow(IllegalAction);
  });

  it('cada uno ve solo sus cartas', () => {
    const s = game(2);
    const r = redactTeam(s, 1);
    expect(r.hand.hands[1]).toEqual(s.hand.hands[1]);
    expect(r.hand.hands[3]).toEqual([]);
    expect(r.hand.dealt[0]).toEqual([]);
    expect(r.seed).toBe(0);
  });
});

describe('equipos: qué quiere decir cada seña', () => {
  it('las señas de las cartas buenas, de la más fuerte a la más débil', () => {
    expect(senasFor(['3-oro', '1-espada', '12-copa'], false)).toEqual(['cejas', 'labio']);
    expect(senasFor(['7-oro', '2-basto', '1-copa'], false)).toEqual(['boca-der', 'beso', 'cabeza']);
  });

  it('flor, envido alto y nada', () => {
    expect(senasFor(['1-oro', '2-oro', '3-oro'], true)[0]).toBe('cachetes');
    expect(senasFor(['6-copa', '7-copa', '4-basto'], false)).toEqual(['boca-abierta', 'ojos-cerrados']);
    expect(senasFor(['4-oro', '5-copa', '12-basto'], false)).toEqual(['ojos-cerrados']);
  });

  it('senaMatches', () => {
    expect(senaMatches('guiño', ['1-basto', '4-oro', '5-oro'])).toBe(true);
    expect(senaMatches('guiño', ['1-espada', '4-oro', '5-oro'])).toBe(false);
    expect(senaMatches('ojos-cerrados', ['2-oro', '4-oro', '5-oro'])).toBe(false);
  });

  it('en el pica-pica no hay señas', () => {
    let s = game(3, { picaPica: true });
    s.scores = [10, 8];
    s = run(s, [
      [0, { type: 'mazo' }],
      [0, { type: 'nextHand' }],
    ]);
    expect(() => teamApply(s, 0, { type: 'sena', sign: 'guiño' })).toThrow(IllegalAction);
  });
});

/** Partidas enteras con jugadas al azar: no se traban y alguien gana. */
describe('equipos: partidas al azar', () => {
  function randomAction(s: TeamState, p: number, rnd: () => number): TeamAction {
    const av = teamAvailable(s, p);
    const options: TeamAction[] = [];
    for (const card of av.playableCards) options.push({ type: 'play', card }, { type: 'play', card });
    if (av.truco !== null && rnd() < 0.3) options.push({ type: 'truco' });
    for (const call of av.envido) if (rnd() < 0.3) options.push({ type: 'envido', call });
    if (av.quiero) options.push({ type: 'quiero' });
    if (av.noQuiero) options.push({ type: 'noQuiero' });
    for (const points of av.declareOptions) if (rnd() < 0.2) options.push({ type: 'declare', points });
    if (av.declareOptions.length) options.push({ type: 'declare', points: av.declareOptions[0] });
    if (av.sonBuenas) options.push({ type: 'sonBuenas' });
    if (av.flor) options.push({ type: 'flor' });
    if (av.mazo && rnd() < 0.05) options.push({ type: 'mazo' });
    if (options.length === 0) throw new Error(`Sin jugadas para ${p} en ${s.hand.phase}`);
    return options[Math.floor(rnd() * options.length)];
  }

  for (const [size, picaPica, flor] of [
    [2, false, false],
    [2, false, true],
    [3, true, false],
    [3, true, true],
  ] as const) {
    it(`${size} contra ${size}${picaPica ? ' con pica-pica' : ''}${flor ? ' con flor' : ''}`, () => {
      let seed = 7;
      const rnd = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      for (let g = 0; g < 15; g++) {
        let s = game(size, { picaPica, flor }, g + 1);
        let sawPica = false;
        for (let steps = 0; s.winner === null; steps++) {
          if (steps > 5000) throw new Error('No termina');
          if (s.hand.kind === 'pica') sawPica = true;
          const a = teamActor(s);
          if (a === null) {
            expect(teamAvailable(s, 0).nextHand).toBe(true);
            s = teamApply(s, 0, { type: 'nextHand' });
            continue;
          }
          s = teamApply(s, a, randomAction(s, a, rnd));
        }
        expect(Math.max(...s.scores)).toBeGreaterThanOrEqual(30);
        if (picaPica && g === 0) expect(sawPica).toBe(true);
      }
    });
  }
});
