import { describe, expect, it } from 'vitest';
import { actor, applyAction, available, createGame, type Action, type GameState } from '../engine';
import { STEPS, basics, rivalAction, type HandScript } from './lessons';

/** Todo lo que el guion te deja hacer en este momento. */
function options(s: GameState, script: HandScript): Action[] {
  const g = script.guide(s);
  const av = (g.restrict ?? basics(s))(available(s, 0));
  const out: Action[] = av.playableCards.map((card) => ({ type: 'play', card }));
  if (av.truco) out.push({ type: 'truco' });
  for (const call of av.envido) out.push({ type: 'envido', call });
  if (av.quiero) out.push({ type: 'quiero' }, { type: 'noQuiero' });
  for (const points of av.declareOptions) out.push({ type: 'declare', points });
  if (av.sonBuenas) out.push({ type: 'sonBuenas' });
  return out;
}

function setup(script: HandScript): GameState {
  const s = createGame({ mode: 'normal', flor: false, playerNames: ['Vos', 'Compu'], ai: null, budget: null, persistentDeck: false, target: 15, exact: false });
  const d = script.deals[0];
  if (d.mano !== undefined) s.hand.mano = s.hand.turn = d.mano;
  s.hand.dealt = [[...d.you], [...d.rival]];
  s.hand.hands = [[...d.you], [...d.rival]];
  return s;
}

/** Recorre todos los caminos posibles de la lección: nunca te quedás sin opciones y siempre se llega al final. */
function explore(script: HandScript, s: GameState, path: string[], ends: { n: number }) {
  const h = s.hand;
  if (h.phase === 'over') {
    expect(script.end(s).length).toBeGreaterThan(10);
    if (h.number >= script.deals.length) {
      ends.n++;
      return;
    }
    const next = applyAction(s, h.mano, { type: 'nextHand' });
    const d = script.deals[next.hand.number - 1];
    next.hand.dealt = [[...d.you], [...d.rival]];
    next.hand.hands = [[...d.you], [...d.rival]];
    return explore(script, next, [...path, 'next'], ends);
  }
  const a = actor(s);
  if (a === 1) {
    const r = rivalAction(s, script.rival);
    expect(r, path.join(' > ')).not.toBeNull();
    return explore(script, applyAction(s, 1, r!), [...path, `compu:${r!.type}`], ends);
  }
  expect(script.guide(s).text.length).toBeGreaterThan(10);
  const opts = options(s, script);
  expect(opts.length, `sin opciones en: ${path.join(' > ')}`).toBeGreaterThan(0);
  const hint = script.guide(s).hint;
  if (hint) expect(opts.some((o) => JSON.stringify(o) === JSON.stringify(hint)), `sugerencia no permitida: ${path.join(' > ')}`).toBe(true);
  for (const o of opts) explore(script, applyAction(s, 0, o), [...path, JSON.stringify(o)], ends);
}

describe('lecciones', () => {
  for (const [id, steps] of Object.entries(STEPS))
    for (const step of steps)
      if (step.kind === 'hand')
        it(`${id}: todos los caminos terminan`, () => {
          const ends = { n: 0 };
          explore(step.script, setup(step.script), [], ends);
          expect(ends.n).toBeGreaterThan(0);
        });

  it('las preguntas tienen la respuesta entre las opciones', async () => {
    const { envidoOf } = await import('../engine');
    for (const steps of Object.values(STEPS))
      for (const step of steps) if (step.kind === 'count') expect(step.options).toContain(envidoOf(step.cards));
  });
});
