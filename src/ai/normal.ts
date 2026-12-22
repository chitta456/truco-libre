/**
 * IA del modo normal (cartas ocultas). No mira las cartas del rival: arma muchas manos posibles para él con las cartas
 * que todavía no se vieron, les da más peso a las que coinciden con lo que cantó y respondió, y en cada una calcula la
 * mejor forma de jugar las cartas que quedan (son pocas combinaciones). Decide comparando promedios.
 */
import { FULL_DECK, envidoOf, florValue, hasFlor, power, type CardId } from '../engine/cards';
import {
  available,
  envidoNoQuieroPoints,
  envidoQuieroPoints,
  exactResult,
  faltaPoints,
  handWinner,
  trucoValue,
} from '../engine/game';
import {
  other,
  type Action,
  type AiStyle,
  type BazaResult,
  type EnvidoCall,
  type GameState,
  type PlayerId,
} from '../engine/types';
import { matchValue, pointWeight, wantsEnvido } from './equity';

const WIN = 1000;
/** Manos posibles del rival que se evalúan por decisión. */
const WORLDS = 300;

/**
 * Cuánto quiere el rival un canto que va a perder (no ve mis cartas). Si va a ganar, quiere siempre. Truco por nivel
 * (truco, retruco, vale cuatro) y envido. Antes era 0 (el rival lo sabía todo): cantar o subir nunca convenía y la
 * compu no cantaba truco ni con la mano ganada. Medido (dic 2026, 200 partidas a 15 contra la versión anterior):
 * con 0,15 gana 145 de 200; con el modelo de umbrales de tantos de la IA de equipos para el envido perdía 63 a 137
 * (subía de más).
 */
const BLUFF_ACCEPT_TRUCO = [0, 0.15, 0.1, 0.08];
/**
 * El rival tampoco ve mis cartas: para saber si quiere un truco, mira sus cartas contra manos mías posibles (tantas
 * por mundo). Antes quería solo si en ese mundo ganaba (como si viera todo) y, si no, con BLUFF_ACCEPT_TRUCO: con un 3
 * en la tercera (gana 7 de cada 10) la compu no subía a retruco, porque el rival "sabía" cuándo no querer (reporte
 * 61f80a8, 16/12/2026: "si lo tiraba ganaba: antes le conviene cantar").
 */
const RIVAL_SAMPLES = 16;
/** Qué tan parejo decide el rival: con una diferencia de ACCEPT_SOFT puntos a favor de querer, quiere 3 de cada 4. */
const ACCEPT_SOFT = 0.35;
const BLUFF_ACCEPT_ENVIDO = 0.15;

const POWER: Record<string, number> = Object.fromEntries(FULL_DECK.map((c) => [c, power(c)]));

type Pts = [PlayerId, number];

interface World {
  /** Cartas que le quedan al rival en este mundo. */
  opp: CardId[];
  /** Las 3 cartas que le habrían tocado. */
  oppDealt: CardId[];
  /** Sus tantos (se calculan una vez por mundo: se usan en cada evaluación). */
  oppT: number;
  w: number;
}

/** Envido hipotético para evaluar: se quiere por tantos puntos, o ya está definido para alguien. */
type EnvHyp = { kind: 'current' } | { kind: 'accept'; points: number } | { kind: 'fixed'; award: Pts };

interface Opts {
  style: AiStyle;
  rng: () => number;
}

// ---------------------------------------------------------------------------
// Qué cartas puede tener el rival
// ---------------------------------------------------------------------------

function pick(cards: readonly CardId[], k: number, rng: () => number): CardId[] {
  const a = [...cards];
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

/** Qué tan creíble es este mundo según lo que el rival cantó, quiso y declaró. */
function weight(s: GameState, me: PlayerId, oppDealt: CardId[], rest: CardId[], T: number): number {
  const h = s.hand;
  const e = h.envido;
  const opp = other(me);
  let w = 1;

  if (s.config.flor && h.florSung) {
    const flor = hasFlor(oppDealt);
    if (h.florSung[opp] && !flor) return 0;
    if (!h.florSung[opp] && flor && h.played[opp].length > 0) w *= 0.1; // la tenía y no la cantó: raro
  }

  const d = e.declarations[opp];
  if (typeof d === 'number' && T !== d) w *= 0.15; // mintió (y va a perder el envido)
  if (d === 'buenas') {
    const mine = e.declarations[me];
    if (typeof mine === 'number' && T > mine) w *= 0.3;
  }
  if (e.status === 'declaring' || e.status === 'accepted') w *= 0.4 + T / 33; // quiso o cantó el envido
  else if (e.status === 'pending' && e.lastCaller === opp) w *= 0.4 + T / 33;
  else if (e.status === 'rejected' && h.envidoAward?.player === me) w *= 1.4 - T / 33; // no quiso

  if (rest.length > 0) {
    const strength = rest.reduce((t, c) => t + POWER[c], 0) / (rest.length * 14);
    if (h.pendingTruco?.caller === opp) w *= 0.5 + strength;
    // Truco querido: o quiso el mío (trucoHolder = el que dijo quiero) o lo cantó él y lo quise yo. Antes solo se miraba
    // el primer caso, y después de querer el truco del rival la compu lo creía con cartas al azar: con el 3 se guardaba
    // el 3 y tiraba el 4 contra un 2 (reporte 15/12/2026, "pudiendo matar mi dos… se guardó el 3").
    if (h.trucoLevel > 0) w *= 0.5 + strength;
  }
  return w;
}

function worlds(s: GameState, me: PlayerId, rng: () => number): World[] {
  const h = s.hand;
  const opp = other(me);
  const mine = h.hands![me];
  const unknown = s.pool.filter((c) => !mine.includes(c));
  const k = 3 - h.played[opp].length;
  const out: World[] = [];
  for (let i = 0; i < WORLDS; i++) {
    const rest = pick(unknown, k, rng);
    const oppDealt = [...h.played[opp], ...rest];
    const oppT = envidoOf(oppDealt);
    const w = weight(s, me, oppDealt, rest, oppT);
    if (w > 0) out.push({ opp: rest, oppDealt, oppT, w });
  }
  if (out.length === 0) {
    for (let i = 0; i < WORLDS; i++) {
      const rest = pick(unknown, k, rng);
      const oppDealt = [...h.played[opp], ...rest];
      out.push({ opp: rest, oppDealt, oppT: envidoOf(oppDealt), w: 1 });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------

/** Valor para `me` de sumar estos puntos (mismas reglas que el motor: a 6 exacto se suma todo junto). */
function outcome(s: GameState, me: PlayerId, awards: readonly Pts[]): number {
  const sc = [s.scores[0], s.scores[1]];
  const { target, exact } = s.config;
  if (exact) {
    for (const [p, pts] of awards) sc[p] += pts;
    const r = exactResult(sc, target);
    if (r === 'coin') return 0;
    if (r !== null) return r === me ? WIN : -WIN;
    return sc[me] - sc[other(me)];
  }
  for (const [p, pts] of awards) {
    sc[p] += pts;
    if (sc[p] >= target) break;
  }
  return matchValue(sc[me], sc[other(me)], target);
}

/** Puntos de flor y envido de este mundo (el truco se suma aparte). */
function preAwards(s: GameState, me: PlayerId, world: World, env: EnvHyp): Pts[] {
  const h = s.hand;
  const e = h.envido;
  const opp = other(me);
  const myDealt = h.dealt![me];
  const out: Pts[] = [];

  const sung = h.florSung ?? [false, false];
  if (sung[me] && sung[opp]) {
    const a = florValue(myDealt);
    const b = florValue(world.oppDealt);
    out.push([a > b ? me : b > a ? opp : h.mano, 6]);
  } else if (sung[me]) out.push([me, 3]);
  else if (sung[opp]) out.push([opp, 3]);

  const myT = envidoOf(myDealt);
  const oppT = world.oppT;
  if (env.kind === 'fixed') out.push(env.award);
  else if (env.kind === 'accept') {
    const winner = myT > oppT ? me : oppT > myT ? opp : h.mano;
    out.push([winner, env.points]);
  } else if (e.status === 'accepted') {
    const w = e.winner!;
    const real = w === me ? myT : oppT;
    out.push([real === e.declared ? w : other(w), e.points]);
  } else if (e.status === 'rejected' && h.envidoAward) {
    out.push([h.envidoAward.player, h.envidoAward.points]);
  }
  return out;
}

export interface PlayState {
  hands: [CardId[], CardId[]];
  played: [CardId[], CardId[]];
  bazas: BazaResult[];
  turn: PlayerId;
  mano: PlayerId;
}

/** Valor de la mano para `me` según quién la gane: [si la gana 0, si la gana 1]. */
export type Leaf = readonly [number, number];

function leafValues(s: GameState, me: PlayerId, pre: readonly Pts[], pts: number): Leaf {
  return [outcome(s, me, [...pre, [0, pts]]), outcome(s, me, [...pre, [1, pts]])];
}

/**
 * Mejor juego de cartas de los dos (como si se vieran) hasta el final de la mano. La mano vale solo dos cosas (la gana
 * uno o el otro): apenas el que juega consigue la mejor para él, sus otras cartas no pueden dar más y no se miran. Da
 * lo mismo que mirarlas todas, con mucho menos trabajo (22/12/2026: en un celular de gama baja la compu tardaba).
 */
export function search(st: PlayState, me: PlayerId, leaf: Leaf): number {
  const done = handWinner(st.bazas, st.mano);
  if (done !== null) return leaf[done];
  const p = st.turn;
  const hand = st.hands[p];
  if (hand.length === 0) return leaf[st.mano];
  const mine = p === me;
  const goal = mine ? Math.max(leaf[0], leaf[1]) : Math.min(leaf[0], leaf[1]);
  let best = mine ? -Infinity : Infinity;
  // Cartas de igual valor juegan igual: una sola por valor (POWER va de 1 a 14).
  let seen = 0;
  for (let i = 0; i < hand.length; i++) {
    const bit = 1 << POWER[hand[i]];
    if (seen & bit) continue;
    seen |= bit;
    const v = afterPlay(st, me, p, i, leaf);
    if (mine ? v > best : v < best) best = v;
    if (best === goal) break;
  }
  return best;
}

function afterPlay(st: PlayState, me: PlayerId, p: PlayerId, i: number, leaf: Leaf): number {
  const hand = st.hands[p];
  const c = hand[i];
  const prevTurn = st.turn;
  hand.splice(i, 1);
  st.played[p].push(c);
  const q = other(p);
  let pushed = false;
  if (st.played[q].length < st.played[p].length) st.turn = q;
  else {
    const j = st.bazas.length;
    const a = POWER[st.played[0][j]];
    const b = POWER[st.played[1][j]];
    const r: BazaResult = a > b ? 0 : b > a ? 1 : 'parda';
    st.bazas.push(r);
    pushed = true;
    st.turn = r === 'parda' ? st.mano : r;
  }
  const v = search(st, me, leaf);
  if (pushed) st.bazas.pop();
  st.turn = prevTurn;
  st.played[p].pop();
  hand.splice(i, 0, c);
  return v;
}

function playState(s: GameState, me: PlayerId, world: World): PlayState {
  const h = s.hand;
  const hands: [CardId[], CardId[]] = me === 0 ? [[...h.hands![0]], [...world.opp]] : [[...world.opp], [...h.hands![1]]];
  return { hands, played: [[...h.played[0]], [...h.played[1]]], bazas: [...h.bazas], turn: h.turn, mano: h.mano };
}

class Evaluator {
  constructor(
    private s: GameState,
    private me: PlayerId,
    private ws: World[],
    private rng: () => number = Math.random,
  ) {}

  private avg(f: (w: World) => number): number {
    let t = 0;
    let n = 0;
    for (const w of this.ws) {
      t += w.w * f(w);
      n += w.w;
    }
    return t / n;
  }

  /** Valor de seguir jugando la mano a este nivel de truco, en un mundo. */
  playIn(w: World, level: number, env: EnvHyp = { kind: 'current' }): number {
    const pre = preAwards(this.s, this.me, w, env);
    const pts = trucoValue(level as 0 | 1 | 2 | 3);
    return search(playState(this.s, this.me, w), this.me, leafValues(this.s, this.me, pre, pts));
  }

  /** Valor de que la mano termine ya (no quiero), en un mundo. */
  endIn(w: World, truco: Pts, env: EnvHyp = { kind: 'current' }): number {
    return outcome(this.s, this.me, [...preAwards(this.s, this.me, w, env), truco]);
  }

  play(level: number, env: EnvHyp = { kind: 'current' }): number {
    return this.avg((w) => this.playIn(w, level, env));
  }

  end(truco: Pts): number {
    return this.avg((w) => this.endIn(w, truco));
  }

  /** Cantar truco (o subir) a `level`: el rival quiere si le conviene y, si no, a veces igual (no ve mis cartas). */
  trucoCall(level: number): number {
    return this.avg((w) => {
      const yes = this.playIn(w, level);
      const no = this.endIn(w, [this.me, level]);
      const a = Math.max(BLUFF_ACCEPT_TRUCO[level], this.rivalAccepts(w, level, no));
      return a * yes + (1 - a) * no;
    });
  }

  /**
   * Con qué probabilidad el rival de este mundo quiere un truco a `level`: con sus cartas, contra manos mías que no ve
   * (más fuertes, porque estoy cantando), compara querer con no querer.
   */
  private rivalAccepts(w: World, level: number, no: number): number {
    const h = this.s.hand;
    const mine = h.hands![this.me];
    if (mine.length === 0) return 1;
    const seen = new Set([...w.oppDealt, ...h.played[this.me]]);
    const hidden = this.s.pool.filter((c) => !seen.has(c));
    const pts = trucoValue(level as 0 | 1 | 2 | 3);
    const pre = preAwards(this.s, this.me, w, { kind: 'current' });
    const leaf = leafValues(this.s, this.me, pre, pts);
    let t = 0;
    let n = 0;
    for (let i = 0; i < RIVAL_SAMPLES; i++) {
      const guess = pick(hidden, mine.length, this.rng);
      const wt = 0.5 + guess.reduce((x, c) => x + POWER[c], 0) / (guess.length * 14);
      const st = playState(this.s, this.me, w);
      st.hands[this.me] = guess;
      t += wt * search(st, this.me, leaf);
      n += wt;
    }
    const scale = ACCEPT_SOFT * (this.s.config.exact ? 1 : weightOf(this.s, this.me)) / Math.log(3);
    return 1 / (1 + Math.exp((t / n - no) / scale));
  }

  /** Cantar un envido (o subirlo): el rival quiere si le conviene y, si no, a veces igual. */
  envidoCall(level: number, calls: EnvidoCall[]): number {
    const points = calls.includes('falta') ? faltaPoints(this.s) : calls.reduce((t, c) => t + (c === 'envido' ? 2 : 3), 0);
    const nq = envidoNoQuieroPoints(calls);
    return this.avg((w) => {
      const yes = this.playIn(w, level, { kind: 'accept', points });
      const no = this.playIn(w, level, { kind: 'fixed', award: [this.me, nq] });
      const a = yes < no ? 1 : BLUFF_ACCEPT_ENVIDO;
      return a * yes + (1 - a) * no;
    });
  }

  /** Mejor carta para tirar (entre las de igual valor, la más baja). */
  bestCard(level: number): { card: CardId; value: number } {
    const h = this.s.hand;
    const mine = [...h.hands![this.me]].sort((a, b) => POWER[a] - POWER[b]);
    let best = { card: mine[0], value: -Infinity };
    const seen = new Set<number>();
    for (const card of mine) {
      if (seen.has(POWER[card])) continue;
      seen.add(POWER[card]);
      const value = this.avg((w) => {
        const st = playState(this.s, this.me, w);
        const pre = preAwards(this.s, this.me, w, { kind: 'current' });
        const pts = trucoValue(level as 0 | 1 | 2 | 3);
        const i = st.hands[this.me].indexOf(card);
        return afterPlay(st, this.me, this.me, i, leafValues(this.s, this.me, pre, pts));
      });
      if (value > best.value + 1e-9) best = { card, value };
    }
    return best;
  }
}

// ---------------------------------------------------------------------------
// Decisiones
// ---------------------------------------------------------------------------

/** Para achicar los márgenes cuando la partida está casi definida (ver pointWeight). A 6 exacto no se usa matchValue. */
function weightOf(s: GameState, me: PlayerId): number {
  return s.config.exact ? 1 : pointWeight(s.scores[me], s.scores[other(me)], s.config.target);
}

function openingEnvido(s: GameState, me: PlayerId, ev: Evaluator, level: number, o: Opts): EnvidoCall | null {
  const calls = available(s, me).envido;
  if (calls.length === 0) return null;
  const base = ev.play(level);
  let best: { call: EnvidoCall; value: number } | null = null;
  for (const c of calls) {
    const v = ev.envidoCall(level, [c]);
    if (!best || v > best.value) best = { call: c, value: v };
  }
  if (best && best.value > base + 0.3 * weightOf(s, me)) return best.call;
  // Pícara: a veces canta envido sin tener, a ver si el otro no quiere.
  if (o.style === 'picara' && calls.includes('envido') && o.rng() < 0.12) return 'envido';
  return null;
}

export function decideNormal(s: GameState, me: PlayerId, o: Opts): Action | null {
  const h = s.hand;
  const e = h.envido;
  const av = available(s, me);
  if (av.flor) return { type: 'flor' };

  // Los tantos se declaran siempre de verdad: con el envido exacto, mentir es perder el envido.
  if (h.phase === 'declare') {
    const T = envidoOf(h.dealt![me]);
    if (me === h.mano) return { type: 'declare', points: T };
    return av.declareOptions.includes(T) ? { type: 'declare', points: T } : { type: 'sonBuenas' };
  }

  const ev = new Evaluator(s, me, worlds(s, me, o.rng), o.rng);
  const liar = o.style === 'picara';

  switch (h.phase) {
    case 'play': {
      const level = h.trucoLevel;
      const env0 = openingEnvido(s, me, ev, level, o);
      if (env0) return { type: 'envido', call: env0 };
      const card = ev.bestCard(level);
      if (av.truco) {
        const call = ev.trucoCall(av.truco);
        if (call > card.value + 0.05 * weightOf(s, me)) return { type: 'truco' };
        // Pícara: canta truco yendo perdida, a ver si el otro no quiere.
        if (liar && card.value < 0 && o.rng() < 0.2) return { type: 'truco' };
      }
      return { type: 'play', card: card.card };
    }

    case 'respondTruco': {
      const env0 = openingEnvido(s, me, ev, h.trucoLevel, o);
      if (env0) return { type: 'envido', call: env0 };
      const { level, caller } = h.pendingTruco!;
      const quiero = ev.play(level);
      const nq = ev.end([caller, level]);
      const raise = av.truco ? ev.trucoCall(av.truco) : -Infinity;
      if (av.truco && raise > Math.max(quiero, nq)) return { type: 'truco' };
      if (liar && av.truco && quiero > nq && o.rng() < 0.15) return { type: 'truco' };
      return quiero >= nq ? { type: 'quiero' } : { type: 'noQuiero' };
    }

    case 'respondEnvido': {
      const level = h.trucoLevel;
      const points = envidoQuieroPoints(s);
      const quiero = ev.play(level, { kind: 'accept', points });
      const noQuiero = ev.play(level, { kind: 'fixed', award: [e.lastCaller!, envidoNoQuieroPoints(e.calls)] });
      const wt = weightOf(s, me);
      let best: Action = wantsEnvido(quiero, noQuiero, s.config.target, wt) ? { type: 'quiero' } : { type: 'noQuiero' };
      let bestV = Math.max(quiero, noQuiero);
      for (const c of av.envido) {
        const v = ev.envidoCall(level, [...e.calls, c]);
        if (v > bestV + 0.3 * wt) {
          best = { type: 'envido', call: c };
          bestV = v;
        }
      }
      // Si el falta envido cuesta lo mismo o menos que no querer (alguien está a un paso de ganar), nunca es peor que
      // no querer: perderlo da lo mismo o menos y ganarlo suma. Si además ganarlo me da la partida (voy 29 a 30), es lo
      // mejor de todo. Reporte dic 2026.
      if (av.envido.includes('falta') && faltaPoints(s) <= envidoNoQuieroPoints(e.calls)) {
        const wins = s.scores[me] + faltaPoints(s) >= s.config.target;
        if (wins || best.type === 'noQuiero') return { type: 'envido', call: 'falta' };
      }
      return best;
    }

    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Para los consejos: qué tan buena es tu mano
// ---------------------------------------------------------------------------

/** En qué parte de las manos posibles del rival ganás las bazas (jugando bien los dos), de 0 a 1. */
export function trucoChance(s: GameState, me: PlayerId, rng: () => number): number {
  let t = 0;
  let n = 0;
  for (const w of worlds(s, me, rng)) {
    t += w.w * search(playState(s, me, w), me, me === 0 ? [1, 0] : [0, 1]);
    n += w.w;
  }
  return t / n;
}

/** En qué parte de las manos posibles del rival le ganás el envido (empate: gana el mano), de 0 a 1. */
export function envidoChance(s: GameState, me: PlayerId, rng: () => number): number {
  const mine = envidoOf(s.hand.dealt![me]);
  let t = 0;
  let n = 0;
  for (const w of worlds(s, me, rng)) {
    const theirs = w.oppT;
    t += w.w * (mine > theirs || (mine === theirs && s.hand.mano === me) ? 1 : 0);
    n += w.w;
  }
  return t / n;
}
