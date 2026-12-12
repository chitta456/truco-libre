/**
 * Truco por equipos: 2 contra 2 o 3 contra 3, con cartas repartidas (truco normal).
 * Asientos 0..n-1 alrededor de la mesa, en orden de juego; los equipos se alternan (equipo = asiento % 2), así que
 * a tu derecha siempre hay un rival. En 3 contra 3, el de enfrente es asiento + 3 (pica-pica).
 * El pica-pica se juega con el motor de 1 contra 1 (game.ts): tres duelos seguidos, cada uno con su envido y truco.
 */
import { FULL_DECK, ENVIDO_VALUES, cardName, envidoCards, envidoOf, florValue, hasFlor, isValidEnvido, power, type CardId } from './cards';
import {
  ENVIDO_NAMES,
  IllegalAction,
  TRUCO_NAMES,
  actor as duelActor,
  applyAction as duelApply,
  available as duelAvailable,
  createGame,
  envidoNoQuieroPoints,
  handWinner,
  trucoValue,
  type Available,
} from './game';
import type { Action, AiStyle, BazaResult, EnvidoCall, GameState, PlayerId, TrucoLevel } from './types';

export type Seat = number;
/** Equipo 0 (asientos pares) o 1 (impares). */
export type TeamId = PlayerId;

export interface TeamConfig {
  /** Jugadores por equipo. */
  size: 2 | 3;
  flor: boolean;
  /** Las cartas tiradas o mostradas salen del mazo hasta que no alcanzan para repartir. */
  persistentDeck: boolean;
  target: number;
  /** 3 contra 3: entre 5 y target-5 puntos se alternan manos redondas y de pica-pica. */
  picaPica: boolean;
  /** Nombre de cada asiento. */
  names: string[];
  /** Estilo de la compu en cada asiento; null = persona. */
  ai: (AiStyle | null)[];
  /** Ya no se usa (el mazo en primera es regla fija desde el 12/12/2026). */
  mazoEnvido?: boolean;
}

export interface TeamAward {
  team: TeamId;
  points: number;
  reason: string;
}

export interface TeamEnvido {
  calls: EnvidoCall[];
  lastCaller: Seat | null;
  /** Quién tiene que responder el envido cantado. */
  responder: Seat | null;
  status: 'none' | 'pending' | 'declaring' | 'accepted' | 'rejected';
  points: number;
  /** Lo que dijo cada asiento (null = no habló: su equipo ya iba ganando). */
  declarations: (number | 'buenas' | null)[];
  /** A quién le toca decir sus tantos. */
  turn: Seat | null;
  /** El que va ganando (la declaración más alta). */
  best: Seat | null;
  winner: Seat | null;
  declared: number;
}

/**
 * Lo que contesta cada uno cuando le cantan a su equipo. Contestan todos y vale lo más fuerte: subir (o "el envido
 * está primero") antes que quiero, y quiero antes que no quiero.
 */
export type TeamAnswer = { type: 'quiero' } | { type: 'noQuiero' } | { type: 'truco' } | { type: 'envido'; call: EnvidoCall };

/** Uno le pregunta a sus compañeros si tienen tantos (solo lo ve su equipo). replies: por asiento; null = no contestó. */
export interface TeamAsk {
  seat: Seat;
  replies: (number | 'poco' | null)[];
}

/** Seña entre compañeros: solo la ven los de su equipo. */
export interface Sena {
  seat: Seat;
  sign: string;
}

/** Pica-pica: duelo de dos que se tienen enfrente. seats[0] es del equipo 0 (jugador 0 del duelo). */
export interface Duel {
  seats: [Seat, Seat];
  game: GameState | null;
}

export type TeamPhase = 'play' | 'respondTruco' | 'respondEnvido' | 'declare' | 'duelOver' | 'over';

export interface TeamHand {
  number: number;
  mano: Seat;
  kind: 'redondo' | 'pica';
  turn: Seat;
  /** Quién empezó la baza que se está jugando. */
  starter: Seat;
  /** Cartas tiradas por cada asiento (una por baza). */
  played: CardId[][];
  bazas: BazaResult[];
  /** Quién ganó cada baza con su carta (null = parda). */
  bazaSeats: (Seat | null)[];
  trucoLevel: TrucoLevel;
  /** Equipo que puede subir la apuesta (el último que quiso). null = cualquiera. */
  trucoHolder: TeamId | null;
  pendingTruco: { caller: Seat; responder: Seat; level: 1 | 2 | 3 } | null;
  envido: TeamEnvido;
  phase: TeamPhase;
  winner: TeamId | null;
  endReason: 'bazas' | 'noquiero' | 'mazo' | null;
  trucoAward: TeamAward | null;
  envidoAward: TeamAward | null;
  florAward: TeamAward | null;
  scored: ('flor' | 'envido' | 'truco')[];
  dealt: CardId[][];
  hands: CardId[][];
  /** Cartas mostradas al final (envido o flor). */
  shown: CardId[][];
  florSung: boolean[];
  senas: Sena[];
  /**
   * Respuesta de cada asiento al último canto (null = todavía no contestó). Cuando le cantan a un equipo se borran las
   * de ese equipo; con un canto nuevo (no una subida) se borran todas.
   */
  answers: (TeamAnswer | null)[];
  /** El que dijo lo que valió en la última votación (de él sale el globo para los demás). */
  answerWinner: Seat | null;
  /** Preguntas de tantos entre compañeros. */
  asks: TeamAsk[];
  /** Pica-pica: los tres duelos, en orden. */
  duels: Duel[];
  duel: number;
  /** Propuesta de irse al mazo (ver TeamMazoVote). Ausente en partidas guardadas antes del 12/12/2026. */
  mazoVote?: TeamMazoVote | null;
}

/**
 * Irse al mazo en equipos es una votación (pedido del usuario, 12/12/2026): cualquiera lo propone y el equipo se va
 * solo si dicen que sí todos. Un "seguimos" la cancela; si alguien no contesta, se cae al terminar la baza. Es privada
 * del equipo (redactTeam). En el pica-pica cada duelo es de a uno: ahí el mazo es individual, como en 1 contra 1.
 */
export interface TeamMazoVote {
  team: TeamId;
  /** El que lo propuso. */
  by: Seat;
  /** Por asiento: true = se va; null = todavía no dijo (los del otro equipo, siempre null). */
  votes: (boolean | null)[];
  /** Baza en la que se propuso (cantidad de bazas terminadas): cuando termina, la propuesta se cae. */
  baza: number;
  /** El que dijo "seguimos" (la propuesta quedó cancelada). */
  no: Seat | null;
}

export interface TeamState {
  team: true;
  config: TeamConfig;
  scores: [number, number];
  /** El mazo: las cartas que todavía no se vieron. */
  pool: CardId[];
  seed: number;
  hand: TeamHand;
  winner: TeamId | null;
  log: string[];
}

export type TeamAction =
  | Action
  | { type: 'sena'; sign: string }
  /** Preguntarles a los compañeros si tienen tantos. */
  | { type: 'ask' }
  /** Contestar la pregunta: tus tantos de verdad, o null = "poco". */
  | { type: 'tell'; points: number | null }
  /** Votar que no a la propuesta de irse al mazo ("seguimos"). El sí es { type: 'mazo' }. */
  | { type: 'mazoNo' };

/**
 * Señas (gestos) entre compañeros. En la pantalla solo se ve el gesto: qué quiere decir cada una hay que saberlo
 * (están en las reglas). Cambian según la zona: esta es una lista común.
 */
export const SENAS = [
  'cejas',
  'guiño',
  'boca-izq',
  'boca-der',
  'labio',
  'beso',
  'cabeza',
  'cachetes',
  'boca-abierta',
  'ojos-cerrados',
] as const;
export type SenaId = (typeof SENAS)[number];

/** El gesto, escrito. */
export const SENA_TEXT: Record<SenaId, string> = {
  cejas: 'Levanta las cejas',
  guiño: 'Guiña un ojo',
  'boca-izq': 'Tuerce la boca a la izquierda',
  'boca-der': 'Tuerce la boca a la derecha',
  labio: 'Se muerde el labio',
  beso: 'Tira un beso',
  cabeza: 'Inclina la cabeza',
  cachetes: 'Infla los cachetes',
  'boca-abierta': 'Abre la boca',
  'ojos-cerrados': 'Cierra los ojos',
};

/** Qué quiere decir cada seña (para las reglas y para la compu). */
export const SENA_MEANING: Record<SenaId, string> = {
  cejas: 'ancho de espada',
  guiño: 'ancho de basto',
  'boca-izq': 'siete de espada',
  'boca-der': 'siete de oro',
  labio: 'un tres',
  beso: 'un dos',
  cabeza: 'ancho falso (de oro o de copa)',
  cachetes: 'flor',
  'boca-abierta': 'envido de 27 o más',
  'ojos-cerrados': 'nada (ninguna carta buena)',
};

/** ¿Estas cartas coinciden con la seña? */
export function senaMatches(sign: string, cards: readonly CardId[]): boolean {
  const has = (c: CardId) => cards.includes(c);
  const rank = (r: string) => cards.some((c) => c.startsWith(`${r}-`));
  switch (sign as SenaId) {
    case 'cejas':
      return has('1-espada');
    case 'guiño':
      return has('1-basto');
    case 'boca-izq':
      return has('7-espada');
    case 'boca-der':
      return has('7-oro');
    case 'labio':
      return rank('3');
    case 'beso':
      return rank('2');
    case 'cabeza':
      return has('1-oro') || has('1-copa');
    case 'cachetes':
      return hasFlor(cards);
    case 'boca-abierta':
      return envidoOf(cards) >= 27;
    case 'ojos-cerrados':
      return cards.every((c) => power(c) < 9);
    default:
      return true;
  }
}

/** Las señas que haría alguien con estas cartas (las más importantes primero). */
export function senasFor(cards: readonly CardId[], flor: boolean): SenaId[] {
  const out: SenaId[] = [];
  if (flor && hasFlor(cards)) out.push('cachetes');
  const byPower = [...cards].sort((a, b) => power(b) - power(a));
  for (const c of byPower) {
    const sign = (['cejas', 'guiño', 'boca-izq', 'boca-der', 'labio', 'beso', 'cabeza'] as SenaId[]).find(
      (x) => senaMatches(x, [c]),
    );
    if (sign && !out.includes(sign)) out.push(sign);
  }
  if (!out.includes('cachetes') && envidoOf(cards) >= 27) out.push('boca-abierta');
  if (out.length === 0 || (out.length === 1 && out[0] === 'boca-abierta')) out.push('ojos-cerrados');
  return out.slice(0, 3);
}

export function isTeamState(s: unknown): s is TeamState {
  return typeof s === 'object' && s !== null && (s as { team?: unknown }).team === true;
}

export const seats = (s: TeamState): number => s.config.size * 2;
export const teamOf = (seat: Seat): TeamId => (seat % 2) as TeamId;
export const nextSeat = (s: TeamState, seat: Seat): Seat => (seat + 1) % seats(s);

export function seatName(s: TeamState, seat: Seat): string {
  return s.config.names[seat];
}

/** "Ana y Beto" / "Ana, Beto y Caro". */
export function teamName(s: TeamState, t: TeamId): string {
  const names = s.config.names.filter((_, i) => teamOf(i) === t);
  return names.length === 2 ? names.join(' y ') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

function log(s: TeamState, msg: string): void {
  s.log.push(msg);
}

function fail(msg: string): never {
  throw new IllegalAction(msg);
}

function random(s: TeamState): number {
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function newEnvido(n: number): TeamEnvido {
  return {
    calls: [],
    lastCaller: null,
    responder: null,
    status: 'none',
    points: 0,
    declarations: Array(n).fill(null),
    turn: null,
    best: null,
    winner: null,
    declared: 0,
  };
}

function newHand(s: TeamState, number: number, mano: Seat, kind: 'redondo' | 'pica'): TeamHand {
  const n = seats(s);
  const empty = () => Array.from({ length: n }, () => [] as CardId[]);
  return {
    number,
    mano,
    kind,
    turn: mano,
    starter: mano,
    played: empty(),
    bazas: [],
    bazaSeats: [],
    trucoLevel: 0,
    trucoHolder: null,
    pendingTruco: null,
    envido: newEnvido(n),
    phase: 'play',
    winner: null,
    endReason: null,
    trucoAward: null,
    envidoAward: null,
    florAward: null,
    scored: [],
    dealt: empty(),
    hands: empty(),
    shown: empty(),
    florSung: Array(n).fill(false),
    senas: [],
    answers: Array(n).fill(null),
    answerWinner: null,
    asks: [],
    duels: [],
    duel: 0,
    mazoVote: null,
  };
}

function deal(s: TeamState): void {
  const n = seats(s);
  const deck = [...s.pool];
  for (let i = 0; i < 3 * n; i++) {
    const j = i + Math.floor(random(s) * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const h = s.hand;
  for (let k = 0; k < n; k++) {
    const seat = (h.mano + k) % n;
    h.dealt[seat] = deck.slice(3 * k, 3 * k + 3);
    h.hands[seat] = [...h.dealt[seat]];
  }
  if (h.kind === 'pica') {
    // Duelos con el de enfrente, empezando por el del mano.
    const pairs: [Seat, Seat][] = [0, 1, 2].map((i) => {
      const a = (h.mano + i) % n;
      const b = (a + 3) % n;
      return teamOf(a) === 0 ? [a, b] : [b, a];
    });
    h.duels = pairs.map((p) => ({ seats: p, game: null }));
    h.duel = 0;
    startDuel(s);
  }
}

export function createTeamGame(config: TeamConfig, seed = Math.floor(Math.random() * 2 ** 31)): TeamState {
  const s: TeamState = {
    team: true,
    config: structuredClone(config),
    scores: [0, 0],
    pool: [...FULL_DECK],
    seed,
    hand: null as unknown as TeamHand,
    winner: null,
    log: [],
  };
  s.hand = newHand(s, 1, 0, 'redondo');
  log(s, `Mano 1 · es mano ${seatName(s, 0)}`);
  deal(s);
  return s;
}

// ---------------------------------------------------------------------------
// Pica-pica: duelos con el motor de 1 contra 1
// ---------------------------------------------------------------------------

/** Distancia desde el mano (0 = el mano). */
function fromMano(s: TeamState, seat: Seat): number {
  return (seat - s.hand.mano + seats(s)) % seats(s);
}

/** Los "pies": el último y el anteúltimo en tirar en la mano (uno de cada equipo). Son los únicos que cantan envido. */
export function isPie(s: TeamState, seat: Seat): boolean {
  return fromMano(s, seat) >= seats(s) - 2;
}

function startDuel(s: TeamState): void {
  const h = s.hand;
  const d = h.duels[h.duel];
  const g = createGame({
    mode: 'normal',
    flor: s.config.flor,
    persistentDeck: false,
    target: s.config.target,
    exact: false,
    budget: null,
    ai: null,
    playerNames: [seatName(s, d.seats[0]), seatName(s, d.seats[1])],
  });
  const mano: PlayerId = fromMano(s, d.seats[0]) < fromMano(s, d.seats[1]) ? 0 : 1;
  g.scores = [...s.scores];
  g.pool = [...s.pool];
  g.hand.mano = mano;
  g.hand.turn = mano;
  g.hand.dealt = [[...h.dealt[d.seats[0]]], [...h.dealt[d.seats[1]]]];
  g.hand.hands = [[...h.dealt[d.seats[0]]], [...h.dealt[d.seats[1]]]];
  g.log = [];
  d.game = g;
  h.phase = 'play';
  log(s, `Pica-pica ${h.duel + 1} de 3: ${seatName(s, d.seats[0])} contra ${seatName(s, d.seats[1])}`);
}

/** El duelo terminó: se pasan los puntos y las cartas vistas al juego de equipos. */
function finishDuel(s: TeamState): void {
  const h = s.hand;
  const g = h.duels[h.duel].game!;
  s.scores = [g.scores[0], g.scores[1]];
  s.pool = [...g.pool];
  if (g.winner !== null) {
    s.winner = g.winner;
    h.phase = 'over';
    log(s, `¡Ganan ${teamName(s, g.winner)}!`);
    return;
  }
  h.phase = h.duel < h.duels.length - 1 ? 'duelOver' : 'over';
}

/** En un duelo: el jugador (0 o 1) que corresponde a ese asiento, o null si no juega este duelo. */
export function duelPlayer(s: TeamState, seat: Seat): PlayerId | null {
  const d = s.hand.duels[s.hand.duel];
  if (!d) return null;
  return d.seats[0] === seat ? 0 : d.seats[1] === seat ? 1 : null;
}

export function currentDuel(s: TeamState): Duel | null {
  return s.hand.kind === 'pica' ? s.hand.duels[s.hand.duel] ?? null : null;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

/** Respuestas de la mano (las partidas guardadas antes de que existieran no las tienen). */
function answersOf(s: TeamState): (TeamAnswer | null)[] {
  return s.hand.answers ?? Array(seats(s)).fill(null);
}

/** Los del equipo al que le cantaron, empezando por el primero que tiene que contestar. */
function answerOrder(s: TeamState, first: Seat): Seat[] {
  return Array.from({ length: s.config.size }, (_, k) => (first + 2 * k) % seats(s));
}

/** Primer asiento que contesta el canto pendiente (null = no hay canto pendiente). */
function firstAnswerer(s: TeamState): Seat | null {
  const h = s.hand;
  if (s.winner !== null || h.kind !== 'redondo') return null;
  if (h.phase === 'respondTruco') return h.pendingTruco!.responder;
  if (h.phase === 'respondEnvido') return h.envido.responder;
  return null;
}

/** Los que todavía tienen que contestar el canto pendiente. */
function pendingAnswers(s: TeamState): Seat[] {
  const first = firstAnswerer(s);
  if (first === null) return [];
  const a = answersOf(s);
  return answerOrder(s, first).filter((q) => a[q] === null);
}

/** Todos los que pueden actuar ahora: cuando le cantan a un equipo, todos los que todavía no contestaron. */
export function teamActors(s: TeamState): Seat[] {
  if (firstAnswerer(s) !== null) return pendingAnswers(s);
  const a = teamActor(s);
  return a === null ? [] : [a];
}

/** El que actúa ahora (si contesta un equipo, el primero que falta). */
export function teamActor(s: TeamState): Seat | null {
  const h = s.hand;
  if (s.winner !== null) return null;
  if (h.kind === 'pica') {
    if (h.phase === 'duelOver' || h.phase === 'over') return null;
    const d = h.duels[h.duel];
    const a = d.game ? duelActor(d.game) : null;
    return a === null ? null : d.seats[a];
  }
  switch (h.phase) {
    case 'play':
      return h.turn;
    case 'respondTruco':
    case 'respondEnvido':
      return pendingAnswers(s)[0] ?? null;
    case 'declare':
      return h.envido.turn;
    default:
      return null;
  }
}

export function teamFaltaPoints(s: TeamState): number {
  return s.config.target - Math.max(s.scores[0], s.scores[1]);
}

function envidoQuieroPoints(s: TeamState): number {
  const calls = s.hand.envido.calls;
  if (calls.includes('falta')) return teamFaltaPoints(s);
  return calls.reduce((t, c) => t + (c === 'envido' ? 2 : c === 'real' ? 3 : 0), 0);
}

function nextTrucoCall(s: TeamState, p: Seat): 1 | 2 | 3 | null {
  const h = s.hand;
  if (h.phase === 'play' && h.turn === p && h.trucoLevel < 3 && (h.trucoHolder === null || h.trucoHolder === teamOf(p)))
    return (h.trucoLevel + 1) as 1 | 2 | 3;
  if (h.phase === 'respondTruco' && pendingAnswers(s).includes(p) && h.pendingTruco!.level < 3)
    return (h.pendingTruco!.level + 1) as 2 | 3;
  return null;
}

function envidoRaiseAllowed(calls: readonly EnvidoCall[], call: EnvidoCall): boolean {
  if (calls.includes('falta')) return false;
  if (call === 'falta') return true;
  if (call === 'real') return !calls.includes('real');
  return !calls.includes('real') && calls.filter((c) => c === 'envido').length < 2;
}

function canCallEnvido(s: TeamState, p: Seat, call: EnvidoCall): boolean {
  const h = s.hand;
  const e = h.envido;
  if (h.florSung.some(Boolean)) return false;
  if (h.phase === 'respondEnvido') return pendingAnswers(s).includes(p) && envidoRaiseAllowed(e.calls, call);
  const opening =
    (h.phase === 'play' && h.turn === p) ||
    // "El envido está primero": responder un truco con envido.
    (h.phase === 'respondTruco' && pendingAnswers(s).includes(p) && h.pendingTruco!.level === 1);
  return (
    opening && isPie(s, p) && e.status === 'none' && h.bazas.length === 0 && h.played[p].length === 0 && h.trucoLevel === 0
  );
}

function canSingFlor(s: TeamState, p: Seat): boolean {
  const h = s.hand;
  if (!s.config.flor || h.florSung[p] || !hasFlor(h.dealt[p]) || h.played[p].length > 0 || h.bazas.length > 0) return false;
  if (!(h.envido.status === 'none' || h.envido.status === 'pending')) return false;
  if (!teamActors(s).includes(p)) return false;
  return h.phase === 'play' || h.phase === 'respondEnvido' || (h.phase === 'respondTruco' && h.trucoLevel === 0);
}

/** Se puede preguntar tantos mientras el envido se puede cantar o está cantado (una vez por mano cada uno). */
export function canAsk(s: TeamState, p: Seat): boolean {
  const h = s.hand;
  if (s.winner !== null || h.kind !== 'redondo' || h.phase === 'over') return false;
  if (h.bazas.length > 0 || h.florSung.some(Boolean)) return false;
  if (!(h.envido.status === 'none' || h.envido.status === 'pending')) return false;
  return !(h.asks ?? []).some((a) => a.seat === p);
}

/** La pregunta de un compañero que todavía no contestaste. */
export function pendingAsk(s: TeamState, p: Seat): TeamAsk | null {
  const h = s.hand;
  if (h.phase === 'over' || s.winner !== null) return null;
  return (h.asks ?? []).find((a) => a.seat !== p && teamOf(a.seat) === teamOf(p) && a.replies[p] === null) ?? null;
}

/** La declaración más alta hasta ahora (null = nadie dijo nada). */
function bestValue(s: TeamState): number | null {
  const b = s.hand.envido.best;
  return b === null ? null : (s.hand.envido.declarations[b] as number);
}

function declareOptions(s: TeamState, p: Seat): number[] {
  const h = s.hand;
  if (h.phase !== 'declare' || h.envido.turn !== p) return [];
  const best = bestValue(s);
  return best === null ? [...ENVIDO_VALUES] : ENVIDO_VALUES.filter((n) => n > best);
}

const NONE: Available = {
  playableCards: [],
  truco: null,
  envido: [],
  quiero: false,
  noQuiero: false,
  declareOptions: [],
  sonBuenas: false,
  completableCards: [],
  noLlego: false,
  mazo: false,
  flor: false,
  nextHand: false,
};

/** La propuesta de mazo abierta del equipo de `seat` (null si no hay, la cancelaron o ya terminó esa baza). */
export function openMazoVote(s: TeamState, seat: Seat): TeamMazoVote | null {
  const v = s.hand.mazoVote;
  if (!v || v.team !== teamOf(seat) || v.no !== null || v.baza !== s.hand.bazas.length) return null;
  return v;
}

/** Puede proponer irse al mazo, o sumarse a la propuesta de un compañero. */
export function canMazo(s: TeamState, seat: Seat): boolean {
  const h = s.hand;
  if (s.winner !== null || h.kind === 'pica' || h.phase !== 'play') return false;
  return openMazoVote(s, seat)?.votes[seat] !== true;
}

/** Un compañero propuso irse al mazo y `seat` todavía no dijo nada. */
export function mazoAsked(s: TeamState, seat: Seat): TeamMazoVote | null {
  const v = openMazoVote(s, seat);
  return v && v.votes[seat] === null && s.hand.phase === 'play' ? v : null;
}

/** Lo que puede hacer ese asiento ahora (misma forma que en 1 contra 1, para reusar botones e IA). */
export function teamAvailable(s: TeamState, p: Seat): Available {
  const h = s.hand;
  const next = (h.phase === 'over' || h.phase === 'duelOver') && s.winner === null;
  if (s.winner !== null) return NONE;
  if (h.kind === 'pica') {
    const d = h.duels[h.duel];
    const q = duelPlayer(s, p);
    if (h.phase === 'duelOver' || h.phase === 'over' || q === null || !d.game) return { ...NONE, nextHand: next };
    return { ...duelAvailable(d.game, q), nextHand: false };
  }
  const isActor = teamActors(s).includes(p);
  const responding = isActor && (h.phase === 'respondTruco' || h.phase === 'respondEnvido');
  return {
    ...NONE,
    playableCards: h.phase === 'play' && h.turn === p ? [...h.hands[p]] : [],
    truco: nextTrucoCall(s, p),
    envido: (['envido', 'real', 'falta'] as const).filter((c) => canCallEnvido(s, p, c)),
    quiero: responding,
    noQuiero: responding,
    declareOptions: declareOptions(s, p),
    sonBuenas: isActor && h.phase === 'declare' && h.envido.best !== null,
    // Proponer (o votar) irse al mazo: cualquiera del equipo, en su turno o no. Al contestar un truco, "no quiero" ya
    // es lo mismo que irse al mazo.
    mazo: canMazo(s, p),
    flor: canSingFlor(s, p),
    nextHand: next,
  };
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

/** Le cantan a un equipo: contestan todos de nuevo. */
function openAnswers(s: TeamState, t: TeamId): void {
  for (let q = 0; q < seats(s); q++) if (teamOf(q) === t) s.hand.answers[q] = null;
}

/** Después del envido (o de la flor) se vuelve a jugar, o a contestar el truco que había quedado pendiente. */
function backFromEnvido(s: TeamState): void {
  const h = s.hand;
  h.phase = h.pendingTruco ? 'respondTruco' : 'play';
  if (h.pendingTruco) openAnswers(s, teamOf(h.pendingTruco.responder));
}

/** Truco (o subida). fromAnswer: lo eligió el equipo al contestar (ya quedó anotado quién lo dijo). */
function callTruco(s: TeamState, p: Seat, fromAnswer: boolean): void {
  const h = s.hand;
  let level: 1 | 2 | 3;
  if (h.phase === 'respondTruco') {
    // Subir la apuesta acepta la anterior; contesta el equipo del que había cantado.
    const prev = h.pendingTruco!.caller;
    level = (h.pendingTruco!.level + 1) as 2 | 3;
    h.trucoLevel = h.pendingTruco!.level;
    h.pendingTruco = { caller: p, responder: prev, level };
  } else {
    level = (h.trucoLevel + 1) as 1 | 2 | 3;
    h.pendingTruco = { caller: p, responder: nextSeat(s, p), level };
  }
  h.phase = 'respondTruco';
  if (fromAnswer) openAnswers(s, teamOf(h.pendingTruco.responder));
  else h.answers.fill(null);
  if (!fromAnswer) log(s, `${seatName(s, p)} canta ${TRUCO_NAMES[level]}`);
}

function callEnvido(s: TeamState, p: Seat, call: EnvidoCall, fromAnswer: boolean): void {
  const h = s.hand;
  const e = h.envido;
  // Contesta el equipo del que había cantado (si es una subida o si se contestó un truco con envido), si no el de al lado.
  e.responder =
    h.phase === 'respondEnvido' ? e.lastCaller : h.phase === 'respondTruco' ? h.pendingTruco!.caller : nextSeat(s, p);
  e.calls.push(call);
  e.lastCaller = p;
  e.status = 'pending';
  h.phase = 'respondEnvido';
  if (fromAnswer) openAnswers(s, teamOf(e.responder!));
  else h.answers.fill(null);
  if (!fromAnswer) log(s, `${seatName(s, p)} canta ${ENVIDO_NAMES[call]}`);
}

const ANSWER_RANK = (a: TeamAnswer): number =>
  a.type === 'envido' ? 10 + ['envido', 'real', 'falta'].indexOf(a.call) : a.type === 'truco' ? 5 : a.type === 'quiero' ? 1 : 0;

/** Contesta uno del equipo al que le cantaron; cuando contestaron todos, vale lo más fuerte. */
function answer(s: TeamState, p: Seat, action: Extract<TeamAction, { type: 'quiero' | 'noQuiero' | 'truco' | 'envido' }>): void {
  const h = s.hand;
  const e = h.envido;
  let a: TeamAnswer;
  if (action.type === 'truco') {
    if (nextTrucoCall(s, p) === null) fail('No podés cantar truco ahora');
    a = { type: 'truco' };
  } else if (action.type === 'envido') {
    if (!canCallEnvido(s, p, action.call)) fail('No podés cantar eso ahora');
    a = { type: 'envido', call: action.call };
  } else {
    a = { type: action.type };
  }
  const order = answerOrder(s, firstAnswerer(s)!);
  // Es una votación privada del equipo: no queda en el historial (que ven todos).
  h.answers[p] = a;
  if (pendingAnswers(s).length > 0) return;

  // Contestaron todos: vale lo más fuerte (si empatan, el primero en contestar según el orden de la mesa).
  let w = order[0];
  for (const q of order) if (ANSWER_RANK(h.answers[q]!) > ANSWER_RANK(h.answers[w]!)) w = q;
  const win = h.answers[w]!;
  const truco = h.phase === 'respondTruco';
  const name = seatName(s, w);
  h.answerWinner = w;
  switch (win.type) {
    case 'truco':
      log(s, `${name} canta ${TRUCO_NAMES[h.pendingTruco!.level + 1]}`);
      callTruco(s, w, true);
      break;
    case 'envido':
      log(s, `${name} canta ${ENVIDO_NAMES[win.call]}`);
      callEnvido(s, w, win.call, true);
      break;
    case 'quiero':
      if (truco) {
        h.trucoLevel = h.pendingTruco!.level;
        h.trucoHolder = teamOf(w);
        h.pendingTruco = null;
        h.phase = 'play';
        log(s, `${name}: quiero (${TRUCO_NAMES[h.trucoLevel]})`);
      } else {
        e.points = envidoQuieroPoints(s);
        e.status = 'declaring';
        e.turn = h.mano;
        h.phase = 'declare';
        log(s, `${name}: quiero (envido por ${e.points})`);
      }
      break;
    case 'noQuiero':
      if (truco) {
        const { caller, level } = h.pendingTruco!;
        log(s, `${name}: no quiero`);
        endHand(s, teamOf(caller), 'noquiero', level);
      } else {
        e.status = 'rejected';
        h.envidoAward = { team: teamOf(e.lastCaller!), points: envidoNoQuieroPoints(e.calls), reason: 'envido no querido' };
        log(s, `${name}: no quiero (envido)`);
        backFromEnvido(s);
      }
      break;
  }
}

export function teamApply(state: TeamState, p: Seat, action: TeamAction): TeamState {
  const s = structuredClone(state);
  const h = s.hand;
  const e = h.envido;
  const name = seatName(s, p);

  if (action.type === 'nextHand') {
    if (s.winner !== null) fail('La partida terminó');
    if (h.phase === 'duelOver') {
      h.duel++;
      startDuel(s);
      return s;
    }
    if (h.phase !== 'over') fail('La mano no terminó');
    startNextHand(s);
    return s;
  }
  if (s.winner !== null) fail('La partida terminó');

  h.asks ??= [];
  if (action.type === 'ask') {
    if (!canAsk(s, p)) fail('No podés preguntar ahora');
    h.asks.push({ seat: p, replies: Array(seats(s)).fill(null) });
    return s;
  }
  if (action.type === 'tell') {
    const q = pendingAsk(s, p);
    if (!q) fail('Nadie te preguntó');
    if (action.points !== null && action.points !== envidoOf(h.dealt[p])) fail('A tu compañero decile tus tantos de verdad');
    q.replies[p] = action.points ?? 'poco';
    return s;
  }

  if (action.type === 'sena') {
    if (!(SENAS as readonly string[]).includes(action.sign)) fail('Seña desconocida');
    if (h.kind === 'pica') fail('En el pica-pica no hay señas');
    if (h.phase === 'over') fail('La mano terminó');
    if (h.senas.filter((x) => x.seat === p).length >= 6) fail('Ya hiciste muchas señas');
    h.senas.push({ seat: p, sign: action.sign });
    return s;
  }

  if (h.kind !== 'pica' && (action.type === 'mazo' || action.type === 'mazoNo')) {
    voteMazo(s, p, action.type === 'mazo');
    return s;
  }

  if (!teamActors(s).includes(p)) fail('No es tu turno');

  if (h.kind === 'pica') {
    const d = h.duels[h.duel];
    const q = duelPlayer(s, p)!;
    const before = d.game!.log.length;
    if (action.type === 'mazoNo') fail('En el pica-pica el mazo es de a uno');
    d.game = duelApply(d.game!, q, action);
    for (const line of d.game.log.slice(before)) log(s, line);
    if (d.game.hand.phase === 'over') finishDuel(s);
    return s;
  }

  h.answers ??= Array(seats(s)).fill(null);
  if (
    (h.phase === 'respondTruco' || h.phase === 'respondEnvido') &&
    (action.type === 'quiero' || action.type === 'noQuiero' || action.type === 'truco' || action.type === 'envido')
  ) {
    answer(s, p, action);
    return s;
  }

  switch (action.type) {
    case 'play': {
      if (h.phase !== 'play' || h.turn !== p || !h.hands[p].includes(action.card)) fail('No podés tirar esa carta');
      playCard(s, p, action.card);
      break;
    }

    case 'truco': {
      if (nextTrucoCall(s, p) === null) fail('No podés cantar truco ahora');
      callTruco(s, p, false);
      break;
    }

    case 'envido': {
      if (!canCallEnvido(s, p, action.call)) fail('No podés cantar eso ahora');
      callEnvido(s, p, action.call, false);
      break;
    }

    case 'quiero':
      fail('No hay nada que querer');
      break;

    case 'noQuiero':
      fail('No hay nada que rechazar');
      break;

    case 'declare': {
      if (!declareOptions(s, p).includes(action.points) || !isValidEnvido(action.points)) fail('Número inválido');
      e.declarations[p] = action.points;
      e.best = p;
      log(s, `${name}: ${action.points}`);
      advanceDeclare(s);
      break;
    }

    case 'sonBuenas': {
      if (h.phase !== 'declare' || e.turn !== p || e.best === null) fail('No podés decir son buenas ahora');
      e.declarations[p] = 'buenas';
      log(s, `${name}: son buenas`);
      advanceDeclare(s);
      break;
    }

    case 'flor': {
      if (!canSingFlor(s, p)) fail('No podés cantar flor');
      h.florSung[p] = true;
      log(s, `${name} canta flor`);
      if (e.status === 'pending') log(s, 'Se cae el envido');
      h.envido = newEnvido(seats(s));
      backFromEnvido(s);
      break;
    }

    default:
      fail('Eso no se puede en equipos');
  }
  return s;
}

/** Votar el mazo: sí (propone o se suma) o "seguimos" (la cancela). Si dicen que sí todos, se va el equipo entero. */
function voteMazo(s: TeamState, p: Seat, yes: boolean): void {
  const h = s.hand;
  if (s.winner !== null || h.phase !== 'play') fail('No te podés ir al mazo ahora');
  const t = teamOf(p);
  let v = openMazoVote(s, p);
  if (!yes) {
    if (!v || v.votes[p] !== null) fail('No hay nada que votar');
    v.no = p;
    return;
  }
  if (v?.votes[p] === true) fail('Ya dijiste que te vas al mazo');
  if (!v) {
    v = { team: t, by: p, votes: Array(seats(s)).fill(null), baza: h.bazas.length, no: null };
    h.mazoVote = v;
  }
  v.votes[p] = true;
  const team = Array.from({ length: seats(s) }, (_, q) => q).filter((q) => teamOf(q) === t);
  if (!team.every((q) => v.votes[q] === true)) return;
  h.mazoVote = null;
  log(s, `${team.map((q) => seatName(s, q)).join(' y ')} se van al mazo`);
  endHand(s, (1 - t) as TeamId, 'mazo', trucoValue(h.trucoLevel));
}

/** Siguiente en decir los tantos: se saltean los de un equipo que ya va ganando; se da una sola vuelta. */
function advanceDeclare(s: TeamState): void {
  const h = s.hand;
  const e = h.envido;
  const n = seats(s);
  const bestTeam = teamOf(e.best!);
  for (let q = (e.turn! + 1) % n; q !== h.mano; q = (q + 1) % n) {
    if (e.declarations[q] === null && teamOf(q) !== bestTeam) {
      e.turn = q;
      return;
    }
  }
  e.turn = null;
  e.winner = e.best;
  e.declared = e.declarations[e.best!] as number;
  e.status = 'accepted';
  backFromEnvido(s);
  log(s, `${seatName(s, e.winner!)} gana el envido si al final muestra ${e.declared}`);
}

function playCard(s: TeamState, p: Seat, card: CardId): void {
  const h = s.hand;
  const n = seats(s);
  s.pool = s.pool.filter((c) => c !== card);
  h.hands[p] = h.hands[p].filter((c) => c !== card);
  h.played[p].push(card);
  log(s, `${seatName(s, p)} tira el ${cardName(card)}`);

  const i = h.bazas.length;
  const next = nextSeat(s, p);
  if (next !== h.starter) {
    h.turn = next;
    return;
  }
  // Tiraron todos: la gana la carta más alta; si las más altas son de los dos equipos, es parda.
  const order = Array.from({ length: n }, (_, k) => (h.starter + k) % n);
  const top = Math.max(...order.map((q) => power(h.played[q][i])));
  const tops = order.filter((q) => power(h.played[q][i]) === top);
  const teams = new Set(tops.map(teamOf));
  const result: BazaResult = teams.size === 1 ? teamOf(tops[0]) : 'parda';
  const by = result === 'parda' ? null : tops[0];
  h.bazas.push(result);
  h.bazaSeats.push(by);
  log(s, `Baza ${i + 1}: ${by === null ? 'parda' : `la gana ${seatName(s, by)}`}`);

  const winner = handWinner(h.bazas, teamOf(h.mano));
  if (winner !== null) {
    endHand(s, winner, 'bazas', trucoValue(h.trucoLevel));
    return;
  }
  // Empieza la siguiente el que ganó la baza; si fue parda, el mano.
  h.starter = by ?? h.mano;
  h.turn = h.starter;
}

function reveal(s: TeamState, p: Seat, cards: readonly CardId[]): void {
  const h = s.hand;
  const fresh = cards.filter((c) => !h.played[p].includes(c) && !h.shown[p].includes(c));
  if (fresh.length === 0) return;
  h.shown[p].push(...fresh);
  s.pool = s.pool.filter((c) => !fresh.includes(c));
  log(s, `${seatName(s, p)} muestra ${fresh.map((c) => `el ${cardName(c)}`).join(' y ')}`);
}

function endHand(s: TeamState, winner: TeamId, reason: 'bazas' | 'noquiero' | 'mazo', points: number): void {
  const h = s.hand;
  h.winner = winner;
  h.endReason = reason;
  h.pendingTruco = null;
  const why = reason === 'bazas' ? 'mano' : reason === 'noquiero' ? 'truco no querido' : 'se fueron al mazo';
  h.trucoAward = { team: winner, points, reason: why };
  resolveFlor(s);
  resolveEnvido(s);
  // Mazo en primera sin envido (cuando todavía se podía cantar: sin truco querido): el envido vale 1 para el otro.
  const mazoEnvido =
    reason === 'mazo' &&
    h.bazas.length === 0 &&
    h.trucoLevel === 0 &&
    h.envido.status === 'none' &&
    !h.florSung.some(Boolean);
  if (mazoEnvido) h.envidoAward = { team: winner, points: 1, reason: 'envido (se fueron al mazo en primera)' };
  finalizeHand(s);
}

/** Si cantó flor un solo equipo: 3 por cada flor. Si cantaron los dos: la flor más alta se lleva 6. */
function resolveFlor(s: TeamState): void {
  const h = s.hand;
  const sung = h.florSung.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (sung.length === 0) return;
  for (const p of sung) reveal(s, p, h.dealt[p]);
  const teams = new Set(sung.map(teamOf));
  if (teams.size === 1) {
    const t = teamOf(sung[0]);
    h.florAward = { team: t, points: 3 * sung.length, reason: sung.length > 1 ? `${sung.length} flores` : 'flor' };
    return;
  }
  // Empate: gana la más cerca del mano.
  const best = [...sung].sort((a, b) => florValue(h.dealt[b]) - florValue(h.dealt[a]) || fromMano(s, a) - fromMano(s, b))[0];
  h.florAward = { team: teamOf(best), points: 6, reason: `flor contra flor (${seatName(s, best)}, ${florValue(h.dealt[best])})` };
}

/** El que ganó el envido muestra sus cartas: tienen que dar exactamente lo que dijo. */
function resolveEnvido(s: TeamState): void {
  const h = s.hand;
  const e = h.envido;
  if (e.status !== 'accepted') return;
  const w = e.winner!;
  const real = envidoOf(h.dealt[w]);
  if (real === e.declared) {
    reveal(s, w, envidoCards(h.dealt[w]));
    h.envidoAward = { team: teamOf(w), points: e.points, reason: `envido (${seatName(s, w)} mostró ${real})` };
  } else {
    log(s, `${seatName(s, w)} no puede mostrar ${e.declared}`);
    h.envidoAward = {
      team: (1 - teamOf(w)) as TeamId,
      points: e.points,
      reason: `envido (${seatName(s, w)} no tenía ${e.declared})`,
    };
  }
}

function finalizeHand(s: TeamState): void {
  const h = s.hand;
  h.phase = 'over';
  const awards: ['flor' | 'envido' | 'truco', TeamAward | null][] = [
    ['flor', h.florAward],
    ['envido', h.envidoAward],
    ['truco', h.trucoAward],
  ];
  for (const [kind, a] of awards) {
    if (!a) continue;
    s.scores[a.team] += a.points;
    h.scored.push(kind);
    log(s, `${teamName(s, a.team)} suman ${a.points} (${a.reason})`);
    if (s.scores[a.team] >= s.config.target) {
      s.winner = a.team;
      log(s, `¡Ganan ${teamName(s, a.team)}!`);
      return;
    }
  }
}

/** 3 contra 3 con pica-pica: entre 5 y target-5 puntos se alterna una mano redonda y una de pica-pica. */
export function nextKind(s: TeamState): 'redondo' | 'pica' {
  const { size, picaPica, target } = s.config;
  const top = Math.max(...s.scores);
  if (size !== 3 || !picaPica || top < 5 || top >= target - 5) return 'redondo';
  return s.hand.kind === 'redondo' ? 'pica' : 'redondo';
}

function startNextHand(s: TeamState): void {
  const n = seats(s);
  const mano = (s.hand.mano + 1) % n;
  const number = s.hand.number + 1;
  const kind = nextKind(s);
  if (!s.config.persistentDeck) {
    s.pool = [...FULL_DECK];
  } else if (s.pool.length < 3 * n) {
    s.pool = [...FULL_DECK];
    log(s, `Quedaban menos de ${3 * n} cartas: se rearma el mazo`);
  }
  s.hand = newHand(s, number, mano, kind);
  log(s, `Mano ${number}${kind === 'pica' ? ' (pica-pica)' : ''} · es mano ${seatName(s, mano)}`);
  deal(s);
}

/** Lo que puede ver `viewer` (en red): sin las cartas de los otros ni la semilla; las señas, solo las de su equipo. */
export function redactTeam(s: TeamState, viewer: Seat): TeamState {
  const t = structuredClone(s);
  t.seed = 0;
  const h = t.hand;
  for (let q = 0; q < seats(t); q++) {
    if (q === viewer) continue;
    h.hands[q] = [];
    h.dealt[q] = [];
  }
  h.senas = h.senas.filter((x) => teamOf(x.seat) === teamOf(viewer));
  // Lo que vota cada uno y las preguntas de tantos quedan dentro del equipo.
  h.answers = (h.answers ?? []).map((a, q) => (teamOf(q) === teamOf(viewer) ? a : null));
  h.asks = (h.asks ?? []).filter((a) => teamOf(a.seat) === teamOf(viewer));
  if (h.mazoVote && h.mazoVote.team !== teamOf(viewer)) h.mazoVote = null;
  for (const d of h.duels) {
    if (!d.game) continue;
    for (const i of [0, 1] as const) {
      if (d.seats[i] === viewer) continue;
      if (d.game.hand.hands) d.game.hand.hands[i] = [];
      if (d.game.hand.dealt) d.game.hand.dealt[i] = [];
    }
    d.game.seed = 0;
  }
  return t;
}
