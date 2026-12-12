/**
 * IA de equipos (2 contra 2 y 3 contra 3, cartas ocultas). Arma muchas manos posibles para los demás con las cartas
 * que no se vieron, les da más peso a las que coinciden con lo que cantaron y declararon, y en cada una juega el resto
 * de la mano con una forma simple de jugar (la de un jugador prolijo). Decide comparando promedios.
 * En el pica-pica cada duelo es un 1 contra 1: decide la IA de siempre.
 */
import { FULL_DECK, envidoOf, florValue, hasFlor, power, type CardId } from '../engine/cards';
import { envidoNoQuieroPoints, handWinner, trucoValue } from '../engine/game';
import {
  canAsk,
  currentDuel,
  duelPlayer,
  seats,
  senaMatches,
  senasFor,
  teamApply,
  teamAvailable,
  teamFaltaPoints,
  teamOf,
  type Seat,
  type SenaId,
  type TeamAction,
  type TeamId,
  type TeamState,
} from '../engine/team';
import type { AiStyle, BazaResult, EnvidoCall } from '../engine/types';
import { decide } from './decide';
import { matchValue, wantsEnvido } from './equity';

const WORLDS = 500;
const POWER: Record<string, number> = Object.fromEntries(FULL_DECK.map((c) => [c, power(c)]));

/** Probabilidad de que el rival quiera el truco (por nivel) cuando va a perder la mano (no lo sabe) y cuando va a ganar. */
const ACCEPT_LOSING = [0, 0.45, 0.35, 0.25];
const ACCEPT_WINNING = 0.9;

/** Tantos con los que el rival quiere un envido por tantos puntos. */
function envidoThreshold(points: number, falta: boolean): number {
  if (falta) return 31;
  if (points <= 2) return 25;
  if (points <= 3) return 27;
  if (points <= 5) return 28;
  if (points <= 7) return 29;
  return 30;
}

type Pts = [TeamId, number];

interface Opts {
  style: AiStyle;
  rng: () => number;
}

interface World {
  /** Cartas que le quedan a cada asiento (las mías, las de verdad). */
  hands: CardId[][];
  /** Las 3 cartas que le tocaron a cada uno. */
  dealt: CardId[][];
  w: number;
}

const other = (t: TeamId): TeamId => (1 - t) as TeamId;

// ---------------------------------------------------------------------------
// Qué cartas pueden tener los demás
// ---------------------------------------------------------------------------

function shuffleFirst(cards: CardId[], k: number, rng: () => number): void {
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (cards.length - i));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
}

/** Qué tan creíble es lo que le tocó a `q` según lo que cantó, quiso, declaró y (si es compañero) las señas. */
function seatWeight(s: TeamState, me: Seat, q: Seat, dealt: CardId[], rest: CardId[]): number {
  const h = s.hand;
  const e = h.envido;
  let w = 1;
  const T = envidoOf(dealt);

  if (teamOf(q) === teamOf(me)) for (const x of h.senas) if (x.seat === q && !senaMatches(x.sign, dealt)) w *= 0.05;
  // Lo que contestó un compañero cuando le preguntaron los tantos (dice la verdad, o "poco").
  if (teamOf(q) === teamOf(me))
    for (const x of h.asks ?? []) {
      const r = x.replies[q];
      if (typeof r === 'number' && r !== T) w *= 0.02;
      if (r === 'poco' && T >= 27) w *= 0.3;
    }

  if (s.config.flor) {
    const flor = hasFlor(dealt);
    if (h.florSung[q] && !flor) return 0;
    if (!h.florSung[q] && flor && h.played[q].length > 0) w *= 0.1;
  }

  const d = e.declarations[q];
  if (typeof d === 'number' && T !== d) w *= 0.15;
  if (d === 'buenas' && e.best !== null) {
    const best = e.declarations[e.best];
    if (typeof best === 'number' && T > best) w *= 0.3;
  }
  if (e.lastCaller === q && e.status !== 'none') w *= 0.4 + T / 33;

  if (rest.length > 0) {
    const strength = rest.reduce((t, c) => t + POWER[c], 0) / (rest.length * 14);
    if (h.pendingTruco?.caller === q) w *= 0.5 + strength;
  }
  return w;
}

function makeWorlds(s: TeamState, me: Seat, rng: () => number): World[] {
  const h = s.hand;
  const n = seats(s);
  const mine = h.hands[me];
  const unknown = s.pool.filter((c) => !mine.includes(c));
  const need = Array.from({ length: n }, (_, q) => (q === me ? 0 : 3 - h.played[q].length));

  // Los compañeros que me dijeron sus tantos: sus cartas salen de las combinaciones que dan justo eso (al azar casi
  // nunca saldrían, por ejemplo un 33).
  const told = new Map<Seat, CardId[][]>();
  for (const x of h.asks ?? [])
    x.replies.forEach((r, q) => {
      if (typeof r !== 'number' || q === me || teamOf(q) !== teamOf(me) || need[q] === 0 || told.has(q)) return;
      const ok = combos(unknown, need[q]).filter((c) => envidoOf([...h.played[q], ...c]) === r);
      if (ok.length > 0) told.set(q, ok);
    });

  const sample = (weighted: boolean): World | null => {
    const deck = [...unknown];
    const fixed = new Map<Seat, CardId[]>();
    for (const [q, ok] of told) {
      const c = ok[Math.floor(rng() * ok.length)];
      if (c.some((x) => !deck.includes(x))) return null;
      for (const x of c) deck.splice(deck.indexOf(x), 1);
      fixed.set(q, c);
    }
    shuffleFirst(deck, need.reduce((a, b, q) => a + (fixed.has(q) ? 0 : b), 0), rng);
    const hands: CardId[][] = [];
    const dealt: CardId[][] = [];
    let k = 0;
    let w = 1;
    for (let q = 0; q < n; q++) {
      if (q === me) {
        hands.push([...mine]);
        dealt.push([...h.dealt[me]]);
        continue;
      }
      let rest = fixed.get(q);
      if (!rest) {
        rest = deck.slice(k, k + need[q]);
        k += need[q];
      }
      hands.push(rest);
      dealt.push([...h.played[q], ...rest]);
      if (weighted) w *= seatWeight(s, me, q, dealt[q], rest);
    }
    return w > 0 ? { hands, dealt, w } : null;
  };

  const out: World[] = [];
  for (let i = 0; i < WORLDS; i++) {
    const world = sample(true);
    if (world) out.push(world);
  }
  for (let i = 0; out.length < WORLDS / 10 && i < WORLDS * 2; i++) {
    // Si lo que dijeron no cierra con nada, se deja de lado.
    if (i === WORLDS) told.clear();
    const world = sample(false);
    if (world) out.push(world);
  }
  return out;
}

/** Todas las formas de elegir k cartas (k ≤ 3). */
function combos(cards: readonly CardId[], k: number): CardId[][] {
  const out: CardId[][] = [];
  const go = (from: number, acc: CardId[]) => {
    if (acc.length === k) {
      out.push(acc);
      return;
    }
    for (let i = from; i < cards.length; i++) go(i + 1, [...acc, cards[i]]);
  };
  go(0, []);
  return out;
}

// ---------------------------------------------------------------------------
// Simulación del resto de la mano
// ---------------------------------------------------------------------------

interface Sim {
  n: number;
  mano: Seat;
  hands: CardId[][];
  played: CardId[][];
  bazas: BazaResult[];
  starter: Seat;
  turn: Seat;
}

function simFrom(s: TeamState, world: World): Sim {
  const h = s.hand;
  return {
    n: seats(s),
    mano: h.mano,
    hands: world.hands.map((x) => [...x]),
    played: h.played.map((x) => [...x]),
    bazas: [...h.bazas],
    starter: h.starter,
    turn: h.turn,
  };
}

/** Tira una carta; devuelve el equipo que ganó la mano si se definió. */
function simPlay(st: Sim, q: Seat, card: CardId): TeamId | null {
  st.hands[q] = st.hands[q].filter((c) => c !== card);
  st.played[q].push(card);
  const next = (q + 1) % st.n;
  if (next !== st.starter) {
    st.turn = next;
    return null;
  }
  const i = st.bazas.length;
  let top = -1;
  let by: Seat | null = null;
  let teams = 0;
  for (let k = 0; k < st.n; k++) {
    const p = (st.starter + k) % st.n;
    const v = POWER[st.played[p][i]];
    if (v > top) {
      top = v;
      by = p;
      teams = 1 << teamOf(p);
    } else if (v === top) teams |= 1 << teamOf(p);
  }
  const parda = teams === 3;
  st.bazas.push(parda ? 'parda' : teamOf(by!));
  const winner = handWinner(st.bazas, teamOf(st.mano));
  if (winner !== null) return winner;
  st.starter = parda ? st.mano : by!;
  st.turn = st.starter;
  return null;
}

/** La forma simple de jugar: si gana mi equipo, la más baja; si no, la más baja que gane; si no gano, la más baja. */
function simChoice(st: Sim, q: Seat): CardId {
  const hand = [...st.hands[q]].sort((a, b) => POWER[a] - POWER[b]);
  const i = st.bazas.length;
  const myTeam = teamOf(q);
  // Si perder esta baza es perder la mano, hay que jugarse.
  const critical = handWinner([...st.bazas, other(myTeam)], teamOf(st.mano)) === other(myTeam);
  let top = -1;
  let teams = 0;
  for (let k = 0; k < st.n; k++) {
    const p = (st.starter + k) % st.n;
    if (p === q) break;
    const v = POWER[st.played[p][i]];
    if (v > top) {
      top = v;
      teams = 1 << teamOf(p);
    } else if (v === top) teams |= 1 << teamOf(p);
  }
  if (top < 0) return critical ? hand[hand.length - 1] : hand[0];
  if (teams === 1 << myTeam) return hand[0];
  const beat = hand.find((c) => POWER[c] > top);
  if (beat) return beat;
  if (critical) {
    const tie = hand.find((c) => POWER[c] === top);
    if (tie) return tie;
  }
  return hand[0];
}

function rollout(st: Sim): TeamId {
  for (;;) {
    const q = st.turn;
    if (st.hands[q].length === 0) return teamOf(st.mano);
    const w = simPlay(st, q, simChoice(st, q));
    if (w !== null) return w;
  }
}

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------

/** Equipo con el mejor envido en un mundo (empate: el más cerca del mano). */
function envidoWinner(s: TeamState, world: World, skip: ((q: Seat) => boolean) | null = null): TeamId {
  const n = seats(s);
  let best = -1;
  let team: TeamId = teamOf(s.hand.mano);
  for (let k = 0; k < n; k++) {
    const q = (s.hand.mano + k) % n;
    if (skip?.(q)) continue;
    const T = envidoOf(world.dealt[q]);
    if (T > best) {
      best = T;
      team = teamOf(q);
    }
  }
  return team;
}

/** Mejores tantos de un equipo en un mundo. */
function teamEnvido(s: TeamState, world: World, t: TeamId): number {
  let best = 0;
  for (let q = 0; q < seats(s); q++) if (teamOf(q) === t) best = Math.max(best, envidoOf(world.dealt[q]));
  return best;
}

/**
 * Al contestar un envido vota cada uno y con que uno quiera alcanza: si un compañero tiene tantos, que quiera él. Mi
 * voto cuenta cuando los demás no quieren, así que no cuento con los tantos de los compañeros que no me los dijeron.
 */
function unknownPartners(s: TeamState, me: Seat): (q: Seat) => boolean {
  const known = new Set<Seat>([me]);
  for (const x of s.hand.asks ?? []) x.replies.forEach((r, q) => r !== null && known.add(q));
  return (q) => teamOf(q) === teamOf(me) && !known.has(q);
}

/** Flor y envido ya definidos en este mundo. */
function fixedAwards(s: TeamState, world: World): Pts[] {
  const h = s.hand;
  const e = h.envido;
  const out: Pts[] = [];
  const sung = h.florSung.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (sung.length > 0) {
    const teams = new Set(sung.map(teamOf));
    if (teams.size === 1) out.push([teamOf(sung[0]), 3 * sung.length]);
    else {
      const best = [...sung].sort(
        (a, b) =>
          florValue(world.dealt[b]) - florValue(world.dealt[a]) ||
          ((a - h.mano + seats(s)) % seats(s)) - ((b - h.mano + seats(s)) % seats(s)),
      )[0];
      out.push([teamOf(best), 6]);
    }
  }
  if (e.status === 'accepted' && e.winner !== null) {
    const ok = envidoOf(world.dealt[e.winner]) === e.declared;
    out.push([ok ? teamOf(e.winner) : other(teamOf(e.winner)), e.points]);
  } else if (e.status === 'rejected' && h.envidoAward) {
    out.push([h.envidoAward.team, h.envidoAward.points]);
  } else if (e.status === 'declaring') {
    out.push([envidoWinner(s, world), e.points]);
  }
  return out;
}

class Evaluator {
  readonly team: TeamId;
  /** Por mundo: qué equipo gana la mano jugando la carta elegida (o desde acá, si no me toca tirar). */
  private results: TeamId[] = [];
  private fixed: Pts[][];
  /** Compañeros cuyos tantos no se cuentan (ver unknownPartners). */
  skip: ((q: Seat) => boolean) | null = null;

  constructor(
    private s: TeamState,
    private me: Seat,
    readonly ws: World[],
  ) {
    this.team = teamOf(me);
    this.fixed = ws.map((w) => fixedAwards(s, w));
  }

  /** Valor de sumar estos puntos (si alguien llega a los puntos de la partida, gana). */
  outcome(awards: readonly Pts[]): number {
    const sc = [...this.s.scores];
    for (const [t, pts] of awards) {
      sc[t] += pts;
      if (sc[t] >= this.s.config.target) break;
    }
    return matchValue(sc[this.team], sc[other(this.team)], this.s.config.target);
  }

  avg(f: (w: World, i: number) => number): number {
    let t = 0;
    let n = 0;
    this.ws.forEach((w, i) => {
      t += w.w * f(w, i);
      n += w.w;
    });
    return t / n;
  }

  /** Probabilidad de ganar la mano tirando esta carta. */
  cardWin(card: CardId): number {
    return this.avg((w) => {
      const st = simFrom(this.s, w);
      const r = simPlay(st, this.me, card);
      return (r ?? rollout(st)) === this.team ? 1 : 0;
    });
  }

  /** Elige la carta y deja calculado quién gana la mano en cada mundo. */
  bestCard(): CardId {
    const mine = [...this.s.hand.hands[this.me]].sort((a, b) => POWER[a] - POWER[b]);
    let best = { card: mine[0], p: -1 };
    const seen = new Set<number>();
    for (const card of mine) {
      if (seen.has(POWER[card])) continue;
      seen.add(POWER[card]);
      const p = this.cardWin(card);
      // Entre cartas que dan casi lo mismo, la más baja (las altas se guardan).
      if (p > best.p + 0.03) best = { card, p };
    }
    this.settle(best.card);
    return best.card;
  }

  /** Calcula quién gana en cada mundo (tirando `card` si me toca). */
  settle(card: CardId | null = null): void {
    this.results = this.ws.map((w) => {
      const st = simFrom(this.s, w);
      if (card) {
        const r = simPlay(st, this.me, card);
        if (r !== null) return r;
      }
      return rollout(st);
    });
  }

  private winner(i: number): TeamId {
    if (this.results.length === 0) this.settle();
    return this.results[i];
  }

  /** Seguir jugando con el truco a este nivel (0 = sin truco), con un envido extra opcional. */
  play(level: number, extra: Pts | null = null): number {
    const pts = trucoValue(level as 0 | 1 | 2 | 3);
    return this.avg((_, i) => this.outcome([...this.fixed[i], ...(extra ? [extra] : []), [this.winner(i), pts]]));
  }

  /** La mano termina ya: el truco se lo lleva `truco`. */
  end(truco: Pts): number {
    return this.avg((_, i) => this.outcome([...this.fixed[i], truco]));
  }

  /** Cantar truco a `level`: el rival quiere seguro si va a ganar; si va a perder, a veces. */
  trucoCall(level: number): number {
    const accepted = trucoValue(level as 0 | 1 | 2 | 3);
    return this.avg((_, i) => {
      const win = this.winner(i) === this.team;
      const a = win ? ACCEPT_LOSING[level] : ACCEPT_WINNING;
      const yes = this.outcome([...this.fixed[i], [this.winner(i), accepted]]);
      const no = this.outcome([...this.fixed[i], [this.team, level]]);
      return a * yes + (1 - a) * no;
    });
  }

  /**
   * Cantar (o subir) el envido: el rival quiere si tiene tantos acordes a lo que está en juego. Si es una subida, el
   * rival ya había cantado (tiene tantos y ya arriesga lo cantado): quiere con 3 menos.
   */
  envidoCall(level: number, calls: EnvidoCall[]): number {
    const falta = calls.includes('falta');
    const points = envidoPoints(this.s, calls);
    const threshold = envidoThreshold(points, falta) - (calls.length > 1 ? 3 : 0);
    const nq = envidoNoQuieroPoints(calls);
    const pts = trucoValue(level as 0 | 1 | 2 | 3);
    return this.avg((w, i) => {
      const truco: Pts = [this.winner(i), pts];
      if (teamEnvido(this.s, w, other(this.team)) < threshold) return this.outcome([...this.fixed[i], [this.team, nq], truco]);
      return this.outcome([...this.fixed[i], [envidoWinner(this.s, w, this.skip), points], truco]);
    });
  }

  /** Querer el envido cantado. */
  envidoAccept(level: number, points: number): number {
    const pts = trucoValue(level as 0 | 1 | 2 | 3);
    return this.avg((w, i) =>
      this.outcome([...this.fixed[i], [envidoWinner(this.s, w, this.skip), points], [this.winner(i), pts]]),
    );
  }
}

// ---------------------------------------------------------------------------
// Decisiones
// ---------------------------------------------------------------------------

function envidoPoints(s: TeamState, calls: readonly EnvidoCall[]): number {
  if (calls.includes('falta')) return teamFaltaPoints(s);
  return calls.reduce((t, c) => t + (c === 'envido' ? 2 : 3), 0);
}

/**
 * Antes de cantar el envido, el pie les pregunta los tantos a los compañeros (si no se los dijeron ya). Con 31 o más
 * no hace falta: canta igual.
 */
function shouldAsk(s: TeamState, me: Seat): boolean {
  if (teamAvailable(s, me).envido.length === 0 || !canAsk(s, me)) return false;
  if (envidoOf(s.hand.dealt[me]) >= 31) return false;
  const unknown = unknownPartners(s, me);
  return Array.from({ length: seats(s) }, (_, q) => q).some((q) => q !== me && unknown(q));
}

function openingEnvido(s: TeamState, me: Seat, ev: Evaluator, level: number, o: Opts): EnvidoCall | null {
  const calls = teamAvailable(s, me).envido;
  if (calls.length === 0) return null;
  const base = ev.play(level);
  let best: { call: EnvidoCall; value: number } | null = null;
  for (const c of calls) {
    const v = ev.envidoCall(level, [c]);
    if (!best || v > best.value) best = { call: c, value: v };
  }
  if (best && best.value > base + 0.5) return best.call;
  if (o.style === 'picara' && calls.includes('envido') && o.rng() < 0.1) return 'envido';
  return null;
}

export function decideTeamRaw(s: TeamState, me: Seat, o: Opts): TeamAction | null {
  const h = s.hand;
  if (h.kind === 'pica') {
    const d = currentDuel(s);
    const q = duelPlayer(s, me);
    if (!d?.game || q === null) return null;
    return decide(d.game, q, { style: o.style, rng: o.rng });
  }

  const av = teamAvailable(s, me);
  if (av.flor) return { type: 'flor' };
  if ((h.phase === 'play' || h.phase === 'respondTruco') && shouldAsk(s, me)) return { type: 'ask' };

  // Los tantos se dicen de verdad: con el envido exacto, mentir es perderlo.
  if (h.phase === 'declare') {
    const T = envidoOf(h.dealt[me]);
    return av.declareOptions.includes(T) ? { type: 'declare', points: T } : { type: 'sonBuenas' };
  }

  const ev = new Evaluator(s, me, makeWorlds(s, me, o.rng));
  const liar = o.style === 'picara';
  const e = h.envido;

  switch (h.phase) {
    case 'play': {
      const level = h.trucoLevel;
      const card = ev.bestCard();
      const env0 = openingEnvido(s, me, ev, level, o);
      if (env0) return { type: 'envido', call: env0 };
      if (av.truco) {
        const stay = ev.play(level);
        const call = ev.trucoCall(av.truco);
        if (call > stay + 0.05) return { type: 'truco' };
        if (liar && stay < 0 && o.rng() < 0.15) return { type: 'truco' };
      }
      return { type: 'play', card };
    }

    case 'respondTruco': {
      ev.settle();
      const env0 = openingEnvido(s, me, ev, h.trucoLevel, o);
      if (env0) return { type: 'envido', call: env0 };
      const { level, caller } = h.pendingTruco!;
      const quiero = ev.play(level);
      const nq = ev.end([teamOf(caller), level]);
      const raise = av.truco ? ev.trucoCall(av.truco) : -Infinity;
      if (av.truco && raise > Math.max(quiero, nq) + 0.05) return { type: 'truco' };
      if (liar && av.truco && quiero > nq && o.rng() < 0.15) return { type: 'truco' };
      return quiero >= nq ? { type: 'quiero' } : { type: 'noQuiero' };
    }

    case 'respondEnvido': {
      ev.settle();
      ev.skip = unknownPartners(s, me);
      const level = h.trucoLevel;
      const quiero = ev.envidoAccept(level, envidoPoints(s, e.calls));
      const noQuiero = ev.play(level, [teamOf(e.lastCaller!), envidoNoQuieroPoints(e.calls)]);
      let best: TeamAction = wantsEnvido(quiero, noQuiero, s.config.target) ? { type: 'quiero' } : { type: 'noQuiero' };
      let bestV = Math.max(quiero, noQuiero);
      for (const c of av.envido) {
        const v = ev.envidoCall(level, [...e.calls, c]);
        if (v > bestV + 0.3) {
          best = { type: 'envido', call: c };
          bestV = v;
        }
      }
      return best;
    }

    default:
      return null;
  }
}

/**
 * Un compañero propuso irse al mazo: la compu dice que sí solo si seguir no le conviene más (la mano está perdida y no
 * hay nada que cuidar). En la primera baza sin envido el mazo regala 1 más, así que casi siempre dice "seguimos".
 */
export function aiMazoVote(s: TeamState, me: Seat, rng: () => number = Math.random): boolean {
  const h = s.hand;
  const ev = new Evaluator(s, me, makeWorlds(s, me, rng));
  ev.settle();
  const level = h.trucoLevel;
  const primera = h.bazas.length === 0 && level === 0 && h.envido.status === 'none' && !h.florSung.some(Boolean);
  const leave = ev.end([other(ev.team), trucoValue(level) + (primera ? 1 : 0)]);
  return leave >= ev.play(level) - 0.05;
}

/** Señas que hace la compu al empezar la mano (a sus compañeros). */
export function aiSenas(s: TeamState, q: Seat): SenaId[] {
  if (s.hand.kind === 'pica' || s.hand.phase === 'over') return [];
  return senasFor(s.hand.dealt[q], s.config.flor);
}

/** Primera acción válida: red de seguridad si la IA falla. */
export function teamFallback(s: TeamState, me: Seat): TeamAction | null {
  const av = teamAvailable(s, me);
  const candidates: TeamAction[] = [];
  if (av.quiero) candidates.push({ type: 'quiero' });
  if (av.sonBuenas) candidates.push({ type: 'sonBuenas' });
  if (av.declareOptions.length) candidates.push({ type: 'declare', points: av.declareOptions[0] });
  const low = [...av.playableCards].sort((a, b) => POWER[a] - POWER[b])[0];
  if (low) candidates.push({ type: 'play', card: low });
  if (av.mazo) candidates.push({ type: 'mazo' });
  for (const a of candidates) {
    try {
      teamApply(s, me, a);
      return a;
    } catch {
      // probar la siguiente
    }
  }
  return null;
}

/** Decide y verifica que la acción sea válida; si no, usa la red de seguridad. */
export function decideTeam(s: TeamState, me: Seat, options: { style: AiStyle; rng?: () => number }): TeamAction | null {
  const o: Opts = { rng: Math.random, ...options };
  try {
    const a = decideTeamRaw(s, me, o);
    if (a) {
      teamApply(s, me, a);
      return a;
    }
  } catch (err) {
    console.error('IA de equipos: error al decidir', err);
  }
  return teamFallback(s, me);
}
