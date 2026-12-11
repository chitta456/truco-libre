/**
 * Búsqueda rápida de la parte de cartas de una mano.
 *
 * Como en la elección libre toda la información es pública, la IA puede calcular exactamente (minimax con poda alfa-beta)
 * qué pasa con cada carta que tire, hasta el final de la mano. No considera cantos futuros: esos los decide la capa
 * de decisiones (decide.ts) comparando valores de esta búsqueda.
 */
import { FULL_DECK, SUITS, envidoValue, power, suitOf } from '../engine/cards';
import { exactResult, handWinner } from '../engine/game';
import { other, type BazaResult, type GameState, type PlayerId } from '../engine/types';
import { matchValue } from './equity';

export const POW: readonly number[] = FULL_DECK.map(power);
const SUIT: readonly number[] = FULL_DECK.map((c) => SUITS.indexOf(suitOf(c)));
const ENV: readonly number[] = FULL_DECK.map(envidoValue);
/** 4^envido de cada carta: sirve para resumir qué valores de envido quedan en cada palo. */
const ENV_W: readonly number[] = ENV.map((v) => 4 ** v);
export const INDEX: Readonly<Record<string, number>> = Object.fromEntries(FULL_DECK.map((c, i) => [c, i]));
/** Índices de cartas ordenados de más fuerte a más débil. */
const BY_POWER_DESC: readonly number[] = FULL_DECK.map((_, i) => i).sort((a, b) => POW[b] - POW[a]);

/** Estado del envido que importa para valuar el final de la mano. */
export type EnvCtx =
  | { kind: 'none' }
  | { kind: 'fixed'; player: PlayerId; points: number }
  | { kind: 'oblig'; winner: PlayerId; declared: number; points: number };

export interface Ctx {
  avail: Uint8Array;
  played: [number[], number[]];
  bazas: BazaResult[];
  mano: PlayerId;
  turn: PlayerId;
  fichas: [number, number];
  budget: boolean;
  trucoPts: number;
  env: EnvCtx;
  scores: [number, number];
  target: number;
  exact: boolean;
  me: PlayerId;
  nodes: number;
  limit: number;
  /** Cartas que importan para el envido pendiente (no se agrupan con otras de igual fuerza). */
  relevant: Uint8Array;
}

export const WIN = 1000;

export function makeCtx(s: GameState, me: PlayerId, trucoPts: number, env: EnvCtx, limit = 60000): Ctx {
  const h = s.hand;
  const avail = new Uint8Array(40);
  for (const c of s.pool) avail[INDEX[c]] = 1;
  const ctx: Ctx = {
    avail,
    played: [h.played[0].map((c) => INDEX[c]), h.played[1].map((c) => INDEX[c])],
    bazas: [...h.bazas],
    mano: h.mano,
    turn: h.turn,
    fichas: [s.fichas[0], s.fichas[1]],
    budget: s.config.budget !== null,
    trucoPts,
    env,
    scores: [s.scores[0], s.scores[1]],
    target: s.config.target,
    exact: s.config.exact,
    me,
    nodes: 0,
    limit,
    relevant: new Uint8Array(40),
  };
  markRelevant(ctx);
  return ctx;
}

function markRelevant(_ctx: Ctx): void {
  // Con el envido exacto, qué cartas importan depende del palo: lo resuelve suitClasses en cada nodo.
}

/**
 * Con un envido por demostrar (exacto), dos cartas de igual fuerza solo son intercambiables si sus palos están
 * "igual" para el que tiene que demostrar: mismas cartas tiradas por él en ese palo y mismos valores de envido
 * disponibles. Devuelve, por palo, el primer palo equivalente.
 */
function suitClasses(ctx: Ctx, W: PlayerId): number[] {
  const hash = [0, 0, 0, 0];
  for (let c = 0; c < 40; c++) if (ctx.avail[c]) hash[SUIT[c]] += ENV_W[c];
  const mine = [0, 0, 0, 0];
  for (const c of ctx.played[W]) mine[SUIT[c]] = mine[SUIT[c]] * 9 + ENV[c] + 1;
  const key = hash.map((h, s) => h * 1000 + mine[s]);
  return key.map((k) => key.indexOf(k));
}

export function envidoOfIdx(cards: readonly number[]): number {
  let best = 0;
  for (const c of cards) if (ENV[c] > best) best = ENV[c];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      if (SUIT[cards[i]] === SUIT[cards[j]]) {
        const v = 20 + ENV[cards[i]] + ENV[cards[j]];
        if (v > best) best = v;
      }
    }
  }
  return best;
}

function env2(a: number, b: number): number {
  return SUIT[a] === SUIT[b] ? 20 + ENV[a] + ENV[b] : Math.max(ENV[a], ENV[b]);
}

function env3(a: number, b: number, c: number): number {
  let best = Math.max(ENV[a], ENV[b], ENV[c]);
  if (SUIT[a] === SUIT[b]) best = Math.max(best, 20 + ENV[a] + ENV[b]);
  if (SUIT[a] === SUIT[c]) best = Math.max(best, 20 + ENV[a] + ENV[c]);
  if (SUIT[b] === SUIT[c]) best = Math.max(best, 20 + ENV[b] + ENV[c]);
  return best;
}

/** Tantos de lo tirado más una carta (sin crear arrays: se llama en cada hoja de la búsqueda). */
function envWith(played: readonly number[], c: number): number {
  if (played.length === 0) return ENV[c];
  if (played.length === 1) return env2(played[0], c);
  return env3(played[0], played[1], c);
}

/**
 * Busca las cartas del pozo con las que W llega exacto a D completando (hasta 3 cartas en total), pagándolas si hay fichas.
 * Devuelve la combinación más barata, o null si no llega.
 */
export function findCompletion(
  played: readonly number[],
  avail: Uint8Array,
  fichas: number,
  budget: boolean,
  D: number,
): number[] | null {
  const now = envidoOfIdx(played);
  if (now === D) return [];
  const k = 3 - played.length;
  if (k <= 0 || now > D) return null;
  const afford = (cost: number) => !budget || cost <= fichas;
  let best: number[] | null = null;
  let bestCost = Infinity;
  for (let c = 0; c < 40; c++) {
    if (!avail[c] || !afford(POW[c])) continue;
    if (POW[c] < bestCost && envWith(played, c) === D) {
      best = [c];
      bestCost = POW[c];
    }
  }
  if (best || k < 2) return best;
  for (let c = 0; c < 40; c++) {
    if (!avail[c]) continue;
    for (let d = c + 1; d < 40; d++) {
      if (!avail[d]) continue;
      const cost = POW[c] + POW[d];
      if (!afford(cost) || cost >= bestCost) continue;
      if ((played.length === 0 ? env2(c, d) : env3(played[0], c, d)) === D) {
        best = [c, d];
        bestCost = cost;
      }
    }
  }
  return best;
}

function canReach(ctx: Ctx, W: PlayerId, D: number): boolean {
  return findCompletion(ctx.played[W], ctx.avail, ctx.fichas[W], ctx.budget, D) !== null;
}

type Award = [PlayerId, number] | null;

/** Valor para ctx.me de sumar los premios (primero envido, después truco), con las reglas de fin de partida. */
export function utility(ctx: Pick<Ctx, 'scores' | 'target' | 'exact' | 'me'>, env: Award, truco: Award): number {
  const s: [number, number] = [ctx.scores[0], ctx.scores[1]];
  if (ctx.exact) {
    for (const a of [env, truco]) if (a) s[a[0]] += a[1];
    const r = exactResult(s, ctx.target);
    if (r === 'coin') return 0;
    if (r !== null) return r === ctx.me ? WIN : -WIN;
    return s[ctx.me] - s[other(ctx.me)];
  }
  for (const a of [env, truco]) {
    if (!a) continue;
    const [p, pts] = a;
    s[p] += pts;
    if (s[p] >= ctx.target) break;
  }
  return matchValue(s[ctx.me], s[other(ctx.me)], ctx.target);
}

/** Valor del final de la mano: winner gana el truco por trucoPts; mazoBy = quién se fue al mazo (si fue así). */
export function finalValue(ctx: Ctx, winner: PlayerId, trucoPts: number, mazoBy: PlayerId | null): number {
  const env = ctx.env;
  const truco: Award = [winner, trucoPts];
  if (env.kind === 'none') return utility(ctx, null, truco);
  if (env.kind === 'fixed') return utility(ctx, [env.player, env.points], truco);
  const W = env.winner;
  if (mazoBy !== null) return utility(ctx, [other(mazoBy), env.points], truco);
  const shown = envidoOfIdx(ctx.played[W]);
  if (shown === env.declared) return utility(ctx, [W, env.points], truco);
  if (shown > env.declared) return utility(ctx, [other(W), env.points], truco);
  const lose = utility(ctx, [other(W), env.points], truco);
  if (ctx.played[W].length < 3 && canReach(ctx, W, env.declared)) {
    // Completar es voluntario: el ganador elige si le conviene.
    const win = utility(ctx, [W, env.points], truco);
    return W === ctx.me ? Math.max(win, lose) : Math.min(win, lose);
  }
  return lose;
}

/** Cartas que p puede tirar, una por cada grupo equivalente, de más fuerte a más débil. */
export function genMoves(ctx: Ctx, p: PlayerId): number[] {
  const f = ctx.fichas[p];
  const remainingAfter = 3 - ctx.played[p].length - 1;
  let affordable: number[] = [];
  let minCost = Infinity;
  for (const c of BY_POWER_DESC) {
    if (!ctx.avail[c]) continue;
    if (POW[c] < minCost) minCost = POW[c];
    if (!ctx.budget || f - POW[c] >= remainingAfter) affordable.push(c);
  }
  if (affordable.length === 0) {
    affordable = BY_POWER_DESC.filter((c) => ctx.avail[c] && POW[c] === minCost);
  }
  const seen = new Set<number>();
  const moves: number[] = [];
  const cls = ctx.env.kind === 'oblig' ? suitClasses(ctx, ctx.env.winner) : null;
  for (const c of affordable) {
    const key = cls ? POW[c] * 4 + cls[SUIT[c]] : ctx.relevant[c] ? 100 + c : POW[c];
    if (seen.has(key)) continue;
    seen.add(key);
    moves.push(c);
  }
  return moves;
}

function heuristic(ctx: Ctx): number {
  let mine = 0;
  let theirs = 0;
  for (const r of ctx.bazas) {
    if (r === ctx.me) mine++;
    else if (r !== 'parda') theirs++;
  }
  return (mine - theirs) * 0.5 * ctx.trucoPts;
}

function tryMove(ctx: Ctx, p: PlayerId, c: number, alpha: number, beta: number): number {
  const prevF = ctx.fichas[p];
  const prevTurn = ctx.turn;
  ctx.avail[c] = 0;
  ctx.played[p].push(c);
  if (ctx.budget) ctx.fichas[p] = Math.max(0, prevF - POW[c]);
  const q = other(p);
  let v: number;
  if (ctx.played[q].length < ctx.played[p].length) {
    ctx.turn = q;
    v = search(ctx, alpha, beta);
  } else {
    const i = ctx.bazas.length;
    const a = POW[ctx.played[0][i]];
    const b = POW[ctx.played[1][i]];
    const r: BazaResult = a > b ? 0 : b > a ? 1 : 'parda';
    ctx.bazas.push(r);
    const w = handWinner(ctx.bazas, ctx.mano);
    if (w !== null) {
      v = finalValue(ctx, w, ctx.trucoPts, null);
    } else {
      ctx.turn = r === 'parda' ? ctx.mano : r;
      v = search(ctx, alpha, beta);
    }
    ctx.bazas.pop();
  }
  ctx.turn = prevTurn;
  ctx.fichas[p] = prevF;
  ctx.played[p].pop();
  ctx.avail[c] = 1;
  return v;
}

/** Minimax con poda alfa-beta. Valor desde el punto de vista de ctx.me. */
export function search(ctx: Ctx, alpha = -Infinity, beta = Infinity): number {
  ctx.nodes++;
  if (ctx.nodes > ctx.limit) return heuristic(ctx);
  const p = ctx.turn;
  const moves = genMoves(ctx, p);
  if (moves.length === 0) return heuristic(ctx);
  const maximizing = p === ctx.me;
  let best = maximizing ? -Infinity : Infinity;
  for (const c of moves) {
    const v = tryMove(ctx, p, c, alpha, beta);
    if (maximizing) {
      if (v > best) best = v;
      if (v > alpha) alpha = v;
    } else {
      if (v < best) best = v;
      if (v < beta) beta = v;
    }
    if (alpha >= beta) break;
  }
  return best;
}

/** Mejor carta para ctx.me (que tiene que ser quien tira). Entre jugadas de igual valor elige la más barata. */
export function bestCard(ctx: Ctx): { card: number; value: number } {
  const p = ctx.turn;
  const moves = genMoves(ctx, p).reverse(); // de más barata a más cara
  let best = moves[0];
  let bestV = -Infinity;
  let alpha = -Infinity;
  for (const c of moves) {
    const v = tryMove(ctx, p, c, alpha, Infinity);
    if (v > bestV) {
      bestV = v;
      best = c;
    }
    if (v > alpha) alpha = v;
  }
  return { card: best, value: bestV };
}
