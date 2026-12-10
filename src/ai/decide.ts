/**
 * Capa de decisiones de la IA: qué cantar, qué responder, qué declarar y qué carta tirar.
 * Compara valores de la búsqueda exacta de cartas (search.ts). El estilo "pícara" agrega mentiras con algo de azar.
 */
import { FULL_DECK, type CardId } from '../engine/cards';
import {
  actor,
  applyAction,
  available,
  envidoNoQuieroPoints,
  faltaPoints,
  mazoGivesEnvido,
  trucoValue,
} from '../engine/game';
import { other, type Action, type AiStyle, type EnvidoCall, type GameState, type PlayerId } from '../engine/types';
import { decideNormal } from './normal';
import { INDEX, bestCard, findCompletion, finalValue, makeCtx, search, utility, type EnvCtx } from './search';

export interface AiOptions {
  style: AiStyle;
  rng?: () => number;
  /** Límite de nodos por búsqueda (más = juega mejor pero tarda más). */
  nodeLimit?: number;
}

/** Probabilidad de mentir del estilo pícara. */
const BLUFF = 0.3;
/**
 * Límite de nodos para las búsquedas hipotéticas con un envido por demostrar (qué pasa si declaro tal número):
 * son muchas por decisión y con el envido exacto casi no se pueden agrupar cartas.
 */
const OBLIG_LIMIT = 12000;
/** Declaraciones que evalúa el mano (de mayor a menor). */
const MANO_CANDIDATES = [33, 31, 29, 27, 25, 23, 21, 7, 0];

class Brain {
  private cache = new Map<string, number>();

  constructor(
    private s: GameState,
    private me: PlayerId,
    private opts: Required<AiOptions>,
  ) {}

  get rng() {
    return this.opts.rng;
  }

  get liar() {
    return this.opts.style === 'picara';
  }

  /** Valor de seguir jugando cartas con la mano a cierto nivel de truco y cierto estado del envido. */
  play(level: number, env: EnvCtx): number {
    const key = `p${level}:${JSON.stringify(env)}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    const limit = env.kind === 'oblig' ? Math.min(this.opts.nodeLimit, OBLIG_LIMIT) : this.opts.nodeLimit;
    const v = search(makeCtx(this.s, this.me, trucoValue(level as 0 | 1 | 2 | 3), env, limit));
    this.cache.set(key, v);
    return v;
  }

  /** Valor de terminar la mano ahora. */
  end(winner: PlayerId, pts: number, env: EnvCtx, mazoBy: PlayerId | null): number {
    // Mazo en primera sin envido: 1 más para el otro.
    const total = mazoBy !== null && mazoGivesEnvido(this.s) ? pts + 1 : pts;
    return finalValue(makeCtx(this.s, this.me, total, env, 0), winner, total, mazoBy);
  }

  /** Valor de un truco cantado por `caller` al nivel `level`, con respuestas óptimas de los dos. */
  trucoCall(level: number, caller: PlayerId, env: EnvCtx): number {
    const responder = other(caller);
    const opts = [this.play(level, env), this.end(caller, level, env, null)];
    if (!this.s.config.exact) opts.push(this.end(caller, level, env, responder));
    if (level < 3) opts.push(this.trucoCall(level + 1, responder, env));
    return responder === this.me ? Math.max(...opts) : Math.min(...opts);
  }

  /** Valor del envido querido por `points`, antes de declarar (el mano elige, el pie responde). */
  envidoAccepted(level: number, points: number): number {
    return this.bestManoDeclaration(level, points).value;
  }

  bestManoDeclaration(level: number, points: number): { declared: number; value: number } {
    const mano = this.s.hand.mano;
    let best = { declared: MANO_CANDIDATES[0], value: mano === this.me ? -Infinity : Infinity };
    for (const D of MANO_CANDIDATES) {
      const v = this.pieResponse(level, points, D).value;
      if (mano === this.me ? v > best.value : v < best.value) best = { declared: D, value: v };
    }
    return best;
  }

  /** Mejor respuesta del pie a una declaración D del mano: son buenas o declarar el siguiente número. */
  pieResponse(level: number, points: number, D: number): { outbid: number | null; value: number } {
    const mano = this.s.hand.mano;
    const pie = other(mano);
    const buenas = this.play(level, { kind: 'oblig', winner: mano, declared: D, points });
    const next = nextEnvido(D);
    if (next === null) return { outbid: null, value: buenas };
    const outbid = this.play(level, { kind: 'oblig', winner: pie, declared: next, points });
    const pieWantsMax = pie === this.me;
    const takeOutbid = pieWantsMax ? outbid > buenas : outbid < buenas;
    return takeOutbid ? { outbid: next, value: outbid } : { outbid: null, value: buenas };
  }

  /** Valor de cantar este envido: el rival elige entre querer y no querer. */
  envidoCall(level: number, calls: EnvidoCall[]): number {
    const caller = this.me;
    const accepted = this.envidoAccepted(level, envidoPoints(this.s, calls));
    const rejected = this.play(level, { kind: 'fixed', player: caller, points: envidoNoQuieroPoints(calls) });
    return Math.min(accepted, rejected);
  }
}

function nextEnvido(D: number): number | null {
  if (D < 7) return D + 1;
  if (D === 7) return 20;
  if (D < 33) return D + 1;
  return null;
}

function envidoPoints(s: GameState, calls: readonly EnvidoCall[]): number {
  if (calls.includes('falta')) return faltaPoints(s);
  return calls.reduce((t, c) => t + (c === 'envido' ? 2 : 3), 0);
}

function currentEnv(s: GameState): EnvCtx {
  const e = s.hand.envido;
  if (e.status === 'rejected' && s.hand.envidoAward) {
    return { kind: 'fixed', player: s.hand.envidoAward.player, points: s.hand.envidoAward.points };
  }
  if (e.status === 'accepted' && e.winner !== null) {
    return { kind: 'oblig', winner: e.winner, declared: e.declared, points: e.points };
  }
  return { kind: 'none' };
}

/** Mejor canto de envido para abrir, o null si no conviene. */
function openingEnvido(b: Brain, s: GameState, me: PlayerId, level: number): EnvidoCall | null {
  const calls = available(s, me).envido;
  if (calls.length === 0) return null;
  const base = b.play(level, { kind: 'none' });
  let best: { call: EnvidoCall; value: number } | null = null;
  for (const c of calls) {
    const v = b.envidoCall(level, [c]);
    if (!best || v > best.value) best = { call: c, value: v };
  }
  if (best && best.value > base + 0.5) return best.call;
  // Pícara: a veces canta envido aunque no le convenga del todo.
  if (best && b.liar && b.rng() < BLUFF / 2 && calls.includes('envido') && best.value > base - 2) return 'envido';
  return null;
}

export function chooseAction(s: GameState, me: PlayerId, options: AiOptions): Action | null {
  if (actor(s) !== me) return null;
  const opts: Required<AiOptions> = { rng: Math.random, nodeLimit: 60000, ...options };
  if (s.config.mode === 'normal') return decideNormal(s, me, opts);
  const b = new Brain(s, me, opts);
  const h = s.hand;
  const env = currentEnv(s);
  const av = available(s, me);

  switch (h.phase) {
    case 'play': {
      const level = h.trucoLevel;
      const env0 = openingEnvido(b, s, me, level);
      if (env0) return { type: 'envido', call: env0 };

      const ctx = makeCtx(s, me, trucoValue(level), env, opts.nodeLimit);
      const card = bestCard(ctx);
      const mazo = av.mazo ? b.end(other(me), trucoValue(level), env, me) : -Infinity;
      const stay = Math.max(card.value, mazo);

      if (av.truco) {
        const call = b.trucoCall(level + 1, me, env);
        const ifQuiero = b.play(level + 1, env);
        if (call > stay || (call >= stay && ifQuiero > stay)) return { type: 'truco' };
        // Pícara: canta truco yendo perdida, a ver si el otro no quiere.
        if (b.liar && stay < 0 && b.rng() < BLUFF) return { type: 'truco' };
      }
      if (mazo > card.value) return { type: 'mazo' };
      return { type: 'play', card: FULL_DECK[card.card] };
    }

    case 'respondTruco': {
      const { level, caller } = h.pendingTruco!;
      // El envido está primero.
      const env0 = openingEnvido(b, s, me, h.trucoLevel);
      if (env0) return { type: 'envido', call: env0 };

      const quiero = b.play(level, env);
      const noQuiero = b.end(caller, level, env, null);
      const mazo = av.mazo ? b.end(caller, level, env, me) : -Infinity;
      const raise = av.truco ? b.trucoCall(level + 1, me, env) : -Infinity;
      const best = Math.max(quiero, noQuiero, mazo, raise);
      if (av.truco && raise >= best && quiero > noQuiero) return { type: 'truco' };
      if (b.liar && av.truco && best === noQuiero && b.rng() < BLUFF / 2) return { type: 'truco' };
      if (quiero >= best) return { type: 'quiero' };
      if (raise >= best) return { type: 'truco' };
      if (mazo > noQuiero) return { type: 'mazo' };
      return { type: 'noQuiero' };
    }

    case 'respondEnvido': {
      const e = h.envido;
      const caller = e.lastCaller!;
      const level = h.trucoLevel;
      const quiero = b.envidoAccepted(level, envidoPoints(s, e.calls));
      const noQuiero = b.play(level, { kind: 'fixed', player: caller, points: envidoNoQuieroPoints(e.calls) });
      let best: { action: Action; value: number } = { action: { type: 'quiero' }, value: quiero };
      if (noQuiero > best.value) best = { action: { type: 'noQuiero' }, value: noQuiero };
      for (const r of av.envido) {
        const v = b.envidoCall(level, [...e.calls, r]);
        if (v > best.value + 0.5) best = { action: { type: 'envido', call: r }, value: v };
      }
      // Pícara: a veces quiere sin tener (después puede declarar de más). Un falta envido no: no hay nada que ganar.
      if (b.liar && best.action.type === 'noQuiero' && !e.calls.includes('falta') && b.rng() < BLUFF / 2)
        return { type: 'quiero' };
      return best.action;
    }

    case 'declare': {
      const e = h.envido;
      const level = h.trucoLevel;
      if (me === h.mano) {
        const { declared } = b.bestManoDeclaration(level, e.points);
        // Pícara: a veces declara más de lo que puede asegurar.
        if (b.liar && declared < 33 && b.rng() < BLUFF) {
          const higher = MANO_CANDIDATES.filter((d) => d > declared && d >= 27);
          if (higher.length) return { type: 'declare', points: higher[Math.floor(b.rng() * higher.length)] };
        }
        return { type: 'declare', points: declared };
      }
      const D = e.declarations[h.mano] as number;
      const r = b.pieResponse(level, e.points, D);
      if (r.outbid !== null) return { type: 'declare', points: r.outbid };
      if (b.liar && av.declareOptions.length > 0 && b.rng() < BLUFF / 2) {
        return { type: 'declare', points: av.declareOptions[0] };
      }
      return { type: 'sonBuenas' };
    }

    case 'complete': {
      const e = h.envido;
      const truco = h.trucoAward ? ([h.trucoAward.player, h.trucoAward.points] as [PlayerId, number]) : null;
      const base = { scores: s.scores, target: s.config.target, exact: s.config.exact, me };
      const win = utility(base, [me, e.points], truco);
      const lose = utility(base, [other(me), e.points], truco);
      if (win <= lose) return { type: 'noLlego' };
      const avail = new Uint8Array(40);
      for (const c of s.pool) avail[INDEX[c]] = 1;
      const played = [...h.played[me], ...e.completion].map((c) => INDEX[c]);
      const combo = findCompletion(played, avail, s.fichas[me], s.config.budget !== null, e.declared);
      if (!combo || combo.length === 0) return { type: 'noLlego' };
      return { type: 'complete', card: FULL_DECK[combo[0]] };
    }

    case 'over':
      return null;
  }
}

/** Primera acción válida: red de seguridad si la IA falla. */
export function fallbackAction(s: GameState, me: PlayerId): Action | null {
  const av = available(s, me);
  const candidates: Action[] = [];
  if (av.quiero) candidates.push({ type: 'quiero' });
  if (av.sonBuenas) candidates.push({ type: 'sonBuenas' });
  if (av.declareOptions.length) candidates.push({ type: 'declare', points: av.declareOptions[0] });
  if (av.noLlego) candidates.push({ type: 'noLlego' });
  const cheapest = [...av.playableCards].sort((a, b) => INDEX[a] - INDEX[b])[0] as CardId | undefined;
  if (cheapest) candidates.push({ type: 'play', card: cheapest });
  if (av.mazo) candidates.push({ type: 'mazo' });
  for (const a of candidates) {
    try {
      applyAction(s, me, a);
      return a;
    } catch {
      // probar la siguiente
    }
  }
  return null;
}

/** Decide y verifica que la acción sea válida; si no, usa la red de seguridad. */
export function decide(s: GameState, me: PlayerId, options: AiOptions): Action | null {
  try {
    const a = chooseAction(s, me, options);
    if (a) {
      applyAction(s, me, a);
      return a;
    }
  } catch (err) {
    console.error('IA: error al decidir', err);
  }
  return fallbackAction(s, me);
}
