import { describe, expect, it } from 'vitest';
import {
  actor,
  applyAction,
  available,
  createGame,
  createTeamGame,
  envidoOf,
  teamActor,
  teamApply,
  teamAvailable,
  type Action,
  type Available,
  type GameConfig,
  type GameState,
  type TeamState,
} from './engine';
import {
  ACHIEVEMENTS,
  CHALLENGES,
  EMPTY_PROGRESS,
  applyFacts,
  dailyFor,
  gameFacts,
  loadProgress,
  sanitizeFacts,
  saveProgress,
  teamFacts,
  type Facts,
  type HandFacts,
  type MatchFacts,
} from './rewards';
import { initStorage, memoryBackend } from './storage';

const CONFIG: GameConfig = {
  mode: 'normal',
  flor: false,
  playerNames: ['Vos', 'Compu'],
  ai: { player: 1, style: 'calculadora' },
  budget: null,
  persistentDeck: false,
  target: 15,
  exact: false,
};

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function randomAction(av: Available, rnd: () => number): Action {
  const options: Action[] = [];
  for (const card of av.playableCards) options.push({ type: 'play', card }, { type: 'play', card });
  if (av.truco !== null && rnd() < 0.3) options.push({ type: 'truco' });
  for (const call of av.envido) if (rnd() < 0.3) options.push({ type: 'envido', call });
  if (av.quiero) options.push({ type: 'quiero' });
  if (av.noQuiero) options.push({ type: 'noQuiero' });
  if (av.declareOptions.length) options.push({ type: 'declare', points: av.declareOptions[0] });
  if (av.sonBuenas) options.push({ type: 'sonBuenas' });
  if (av.flor) options.push({ type: 'flor' });
  if (av.mazo && rnd() < 0.05) options.push({ type: 'mazo' });
  return options[Math.floor(rnd() * options.length)];
}

const hand = (over: Partial<HandFacts> = {}): HandFacts => ({
  type: 'hand',
  key: `h${Math.random()}`,
  envidoWon: false,
  envidoQuerido: false,
  envidoCalls: [],
  tantos: null,
  envidoMine: false,
  trucoLevel: 0,
  trucoWon: false,
  noQuiero: false,
  ...over,
});

const match = (over: Partial<MatchFacts> = {}): MatchFacts => ({
  type: 'match',
  key: `m${Math.random()}`,
  won: true,
  target: 15,
  exact: false,
  size: 1,
  rival: 'calculadora',
  mine: 15,
  theirs: 9,
  ...over,
});

const total = (gains: { coins: number }[]) => gains.reduce((a, g) => a + g.coins, 0);

describe('premios: lo que pasó en la partida', () => {
  it('1 contra 1: una vez por mano, la partida al final, nada para dos en el mismo celular ni en la partida guiada', () => {
    const rnd = rng(3);
    let s: GameState = createGame(CONFIG, 11);
    const facts: Facts[] = [];
    for (let steps = 0; s.winner === null; steps++) {
      if (steps > 3000) throw new Error('No termina');
      const a = actor(s);
      const next = a === null ? applyAction(s, 0, { type: 'nextHand' }) : applyAction(s, a, randomAction(available(s, a), rnd));
      facts.push(...gameFacts(s, next, 0, false));
      expect(gameFacts(s, next, null, false)).toEqual([]);
      // La partida guiada de Aprender (la que tiene deshacer) no paga nada.
      const guided = (g: GameState): GameState => ({ ...g, config: { ...g.config, guided: true } });
      expect(gameFacts(guided(s), guided(next), 0, false)).toEqual([]);
      // Volver a mirar el mismo estado no suma de nuevo.
      expect(gameFacts(next, next, 0, false)).toEqual([]);
      s = next;
    }
    const hands = facts.filter((f) => f.type === 'hand');
    const matches = facts.filter((f) => f.type === 'match');
    expect(hands).toHaveLength(s.hand.number);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({ won: s.winner === 0, rival: 'calculadora', mine: s.scores[0], theirs: s.scores[1] });
    expect(new Set(facts.map((f) => f.key)).size).toBe(facts.length);
  });

  it('equipos con pica-pica: las manos redondas y la partida', () => {
    const rnd = rng(5);
    const names = ['Vos', 'A', 'B', 'C', 'D', 'E'];
    let s: TeamState = createTeamGame(
      { size: 3, flor: false, persistentDeck: false, target: 30, picaPica: true, names, ai: [null, 'picara', 'picara', 'picara', 'picara', 'picara'] },
      4,
    );
    const facts: Facts[] = [];
    let redondas = 0;
    for (let steps = 0; s.winner === null; steps++) {
      if (steps > 8000) throw new Error('No termina');
      const a = teamActor(s);
      const next = a === null ? teamApply(s, 0, { type: 'nextHand' }) : teamApply(s, a, randomAction(teamAvailable(s, a), rnd));
      if (next.hand.phase === 'over' && s.hand.phase !== 'over' && next.hand.kind === 'redondo') redondas++;
      facts.push(...teamFacts(s, next, 0, false));
      s = next;
    }
    expect(facts.filter((f) => f.type === 'hand')).toHaveLength(redondas);
    expect(facts.filter((f) => f.type === 'match')).toEqual([expect.objectContaining({ size: 3, rival: 'picara', won: s.winner === 0 })]);
  });

  it('envido querido ganado: tus tantos de verdad y los cantos', () => {
    const s = createGame(CONFIG, 21);
    const next = structuredClone(s);
    next.hand.phase = 'over';
    next.hand.winner = 0;
    next.hand.trucoLevel = 3;
    next.hand.envido = { ...next.hand.envido, calls: ['envido', 'falta'], status: 'accepted', lastCaller: 1, winner: 0 };
    next.hand.envidoAward = { player: 0, points: 15, reason: 'falta envido' };
    const [f] = gameFacts(s, next, 0, false) as HandFacts[];
    expect(f).toMatchObject({ envidoWon: true, envidoQuerido: true, envidoMine: false, trucoLevel: 3, trucoWon: true });
    expect(f.tantos).toBe(envidoOf(next.hand.dealt![0]));
    // El rival lo ve al revés.
    expect(gameFacts(s, next, 1, false)[0]).toMatchObject({ envidoWon: false, trucoWon: false });
  });
});

describe('premios: monedas, desafíos y logros', () => {
  const DAY = '2026-12-11';

  it('partidas: más por ganar a 30 que a 15; perder terminándola algo; contada una sola vez', () => {
    const key = 'mx';
    const won = applyFacts(EMPTY_PROGRESS, [match({ key, target: 30 })], DAY, 0);
    const matchGain = won.gains.find((g) => g.text === 'Ganaste la partida')!;
    expect(matchGain.coins).toBe(35);
    expect(applyFacts(EMPTY_PROGRESS, [match({ target: 15 })], DAY, 0).gains[0].coins).toBe(20);
    expect(applyFacts(EMPTY_PROGRESS, [match({ won: false })], DAY, 0).gains[0].coins).toBe(5);
    expect(total(applyFacts(won.progress, [match({ key, target: 30 })], DAY, 0).gains)).toBe(0);
  });

  it('la primera victoria también cobra el logro', () => {
    const r = applyFacts(EMPTY_PROGRESS, [match()], DAY, 0);
    expect(r.gains.map((g) => g.text)).toContain('Logro: Primera victoria');
    expect(r.progress.claimed).toContain('win1');
    expect(applyFacts(r.progress, [match()], DAY, 0).gains.map((g) => g.text)).not.toContain('Logro: Primera victoria');
  });

  it('los desafíos del día: uno de cada dificultad, iguales todo el día', () => {
    const d = dailyFor(DAY);
    expect(d.map((c) => c.tier)).toEqual([0, 1, 2]);
    expect(dailyFor(DAY)).toEqual(d);
    const days = new Set(Array.from({ length: 30 }, (_, i) => dailyFor(`2027-01-${String(i + 1).padStart(2, '0')}`).map((c) => c.id).join()));
    expect(days.size).toBeGreaterThan(10);
  });

  it('un desafío se paga una vez al completarlo, y al otro día empieza de cero', () => {
    const easy = dailyFor(DAY)[0];
    // Hechos que cumplen cualquiera de los fáciles.
    const all = () => [
      hand({ envidoWon: true, trucoLevel: 1, trucoWon: true, noQuiero: true }),
      match({ won: false }),
    ];
    let p = EMPTY_PROGRESS;
    let paid = 0;
    for (let i = 0; i < easy.goal + 3; i++) {
      const r = applyFacts(p, all(), DAY, 0);
      paid += r.gains.filter((g) => g.text === `Desafío: ${easy.text}`).length;
      p = r.progress;
    }
    expect(paid).toBe(1);
    expect(p.daily.paid).toContain(easy.id);
    expect(p.stats.dailies).toBeGreaterThanOrEqual(1);
    const tomorrow = applyFacts(p, [], '2026-12-12', 0).progress;
    expect(tomorrow.daily).toEqual({ date: '2026-12-12', done: {}, paid: [] });
  });

  it('cada desafío lo cumple algo que puede pasar', () => {
    const samples: Facts[] = [
      hand({ envidoWon: true, envidoQuerido: true, envidoCalls: ['real', 'falta'], tantos: 5, trucoLevel: 3, trucoWon: true }),
      hand({ envidoWon: true, envidoMine: true, tantos: 4, noQuiero: true, trucoWon: true }),
      match({ target: 30, size: 2, rival: 'picara', theirs: 3 }),
    ];
    for (const c of CHALLENGES) expect(samples.some((f) => c.count(f) > 0), c.id).toBe(true);
  });

  it('logros por estadística y por lecciones', () => {
    let p = EMPTY_PROGRESS;
    for (let i = 0; i < 5; i++) p = applyFacts(p, [hand({ envidoWon: true, envidoQuerido: true, envidoCalls: ['falta'], tantos: 33 })], DAY, 0).progress;
    expect(p.claimed).toEqual(expect.arrayContaining(['falta5', 'e33']));
    expect(p.claimed).not.toContain('e7');
    const r = applyFacts(p, [], DAY, 5);
    expect(r.gains).toEqual([{ coins: ACHIEVEMENTS.find((a) => a.id === 'lecciones')!.reward, text: 'Logro: Alumno aplicado', source: 'achievement' }]);
  });

  it('lo que manda un cliente se revisa: tipos, rangos y partidas imposibles', () => {
    const ok = hand({ key: 'h1', envidoWon: true, envidoCalls: ['falta'], tantos: 30, trucoLevel: 2 });
    const facts = sanitizeFacts([
      ok,
      { ...ok, key: 'h2', tantos: 40 },
      { ...ok, key: 'h3', envidoCalls: ['flor'] },
      { ...ok, key: '' },
      match({ key: 'm1' }),
      match({ key: 'm2', mine: 3 }),
      match({ key: 'm3', won: false, theirs: 15, mine: 2 }),
      match({ key: 'm4', rival: 'trucho' as never }),
      'basura',
      null,
    ]);
    expect(facts.map((f) => f.key)).toEqual(['h1', 'm1', 'm3']);
    expect(sanitizeFacts('no')).toEqual([]);
  });

  it('se guarda y lo roto se limpia', async () => {
    await initStorage(memoryBackend({ 'truco-libre/version': '2', 'truco-libre/v1/progress': JSON.stringify({ stats: 3, claimed: ['win1', 2] }) }));
    expect(loadProgress()).toEqual({ ...EMPTY_PROGRESS, claimed: ['win1'] });
    const p = applyFacts(EMPTY_PROGRESS, [match()], DAY, 0).progress;
    saveProgress(p);
    expect(loadProgress()).toEqual(p);
  });
});
