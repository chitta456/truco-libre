import {
  FULL_DECK,
  ENVIDO_VALUES,
  cardName,
  cost,
  envidoCards,
  envidoOf,
  florValue,
  hasFlor,
  isValidEnvido,
  power,
  type CardId,
} from './cards';
import {
  other,
  type Action,
  type Award,
  type BazaResult,
  type BudgetConfig,
  type EnvidoCall,
  type GameConfig,
  type GameState,
  type HandPhase,
  type HandState,
  type PlayerId,
  type TrucoLevel,
} from './types';

export class IllegalAction extends Error {}

export const DEFAULT_BUDGET: BudgetConfig = { mode: 'fixed', perHand: 30, start: 30, recharge: 20, cap: 50 };

export const DEFAULT_CONFIG: GameConfig = {
  playerNames: ['Jugador 1', 'Jugador 2'],
  budget: null,
  persistentDeck: false,
  target: 15,
  exact: false,
};

export const TRUCO_NAMES = ['', 'truco', 'retruco', 'vale cuatro'] as const;
export const ENVIDO_NAMES: Record<EnvidoCall, string> = { envido: 'envido', real: 'real envido', falta: 'falta envido' };

/** Lo que vale la mano con un nivel de truco aceptado. */
export function trucoValue(level: TrucoLevel): number {
  return level + 1;
}

// ---------------------------------------------------------------------------
// Creación
// ---------------------------------------------------------------------------

function newHand(number: number, mano: PlayerId): HandState {
  return {
    number,
    mano,
    turn: mano,
    played: [[], []],
    bazas: [],
    trucoLevel: 0,
    trucoHolder: null,
    pendingTruco: null,
    envido: {
      calls: [],
      lastCaller: null,
      status: 'none',
      points: 0,
      declarations: [null, null],
      winner: null,
      declared: 0,
      completion: [],
    },
    phase: 'play',
    winner: null,
    endReason: null,
    trucoAward: null,
    envidoAward: null,
    scored: [],
  };
}

function initialFichas(config: GameConfig): [number, number] {
  const b = config.budget;
  if (!b) return [0, 0];
  const n = b.mode === 'fixed' ? b.perHand : b.start;
  return [n, n];
}

export function createGame(config: GameConfig, seed = Math.floor(Math.random() * 2 ** 31)): GameState {
  const s: GameState = {
    config: structuredClone(config),
    scores: [0, 0],
    pool: [...FULL_DECK],
    fichas: initialFichas(config),
    hand: newHand(1, 0),
    winner: null,
    log: [],
    seed,
  };
  log(s, `Mano 1 · es mano ${nameOf(s, 0)}`);
  if (isNormal(s)) deal(s);
  return s;
}

export function isNormal(s: GameState): boolean {
  return s.config.mode === 'normal';
}

/** Número al azar entre 0 y 1 a partir de s.seed (mulberry32): el reparto es reproducible. */
function random(s: GameState): number {
  let t = (s.seed = ((s.seed ?? 1) + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Modo normal: reparte 3 cartas a cada uno del mazo (las que todavía no se mostraron). */
function deal(s: GameState): void {
  const deck = [...s.pool];
  for (let i = 0; i < 6; i++) {
    const j = i + Math.floor(random(s) * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const h = s.hand;
  const mano = h.mano;
  const first = deck.slice(0, 3);
  const second = deck.slice(3, 6);
  h.dealt = mano === 0 ? [first, second] : [second, first];
  h.hands = [[...h.dealt[0]], [...h.dealt[1]]];
  h.shown = [[], []];
  h.florSung = [false, false];
  h.florAward = null;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export function nameOf(s: GameState, p: PlayerId): string {
  return s.config.playerNames[p];
}

/** Quién tiene que actuar ahora. */
export function actor(s: GameState): PlayerId | null {
  const h = s.hand;
  if (s.winner !== null) return null;
  switch (h.phase) {
    case 'play':
      return h.turn;
    case 'respondTruco':
      return other(h.pendingTruco!.caller);
    case 'respondEnvido':
      return other(h.envido.lastCaller!);
    case 'declare':
      return h.envido.declarations[h.mano] === null ? h.mano : other(h.mano);
    case 'complete':
      return h.envido.winner;
    case 'over':
      return null;
  }
}

/** Ganador de la mano según las bazas jugadas (null = todavía no se definió). */
export function handWinner(bazas: readonly BazaResult[], mano: PlayerId): PlayerId | null {
  if (bazas.length < 2) return null;
  const [r1, r2, r3] = bazas;
  if (bazas.length === 2) {
    if (r1 === 'parda') return r2 === 'parda' ? null : r2;
    if (r2 === r1 || r2 === 'parda') return r1;
    return null;
  }
  if (r3 === undefined) return null;
  if (r1 === 'parda' && r2 === 'parda') return r3 === 'parda' ? mano : r3;
  // La 1ª y la 2ª las ganó cada uno: define la 3ª; si es parda, gana el que ganó la 1ª.
  return r3 === 'parda' ? (r1 as PlayerId) : r3;
}

/** Variante A: ¿puede pagar esta carta al tirarla? Hay que guardar 1 ficha por cada carta que falte tirar. */
export function canAffordPlay(s: GameState, p: PlayerId, card: CardId): boolean {
  if (!s.config.budget) return true;
  const f = s.fichas[p];
  const remainingAfter = 3 - s.hand.played[p].length - 1;
  if (f - cost(card) >= remainingAfter) return true;
  // Si no le alcanza para ninguna, puede tirar la más barata disponible.
  if (s.pool.some((id) => f - cost(id) >= remainingAfter)) return false;
  const minCost = Math.min(...s.pool.map(cost));
  return cost(card) === minCost;
}

export function canAffordCompletion(s: GameState, p: PlayerId, card: CardId): boolean {
  return !s.config.budget || s.fichas[p] >= cost(card);
}

/** Al completar no se puede usar una carta que te haga pasar de lo que declaraste (tiene que dar exacto). */
function completionFits(s: GameState, p: PlayerId, card: CardId): boolean {
  const h = s.hand;
  return envidoOf([...h.played[p], ...h.envido.completion, card]) <= h.envido.declared;
}

export function canPlay(s: GameState, p: PlayerId, card: CardId): boolean {
  const h = s.hand;
  if (s.winner !== null || h.phase !== 'play' || h.turn !== p) return false;
  if (isNormal(s)) return h.hands![p].includes(card);
  return s.pool.includes(card) && canAffordPlay(s, p, card);
}

/** Modo normal con flor: p puede cantar flor (la tiene, no tiró todavía y no se resolvió el envido). */
export function canSingFlor(s: GameState, p: PlayerId): boolean {
  const h = s.hand;
  if (!isNormal(s) || !s.config.flor || s.winner !== null || !h.dealt || !h.florSung) return false;
  if (h.florSung[p] || !hasFlor(h.dealt[p]) || h.played[p].length > 0 || h.bazas.length > 0) return false;
  if (!(h.envido.status === 'none' || h.envido.status === 'pending')) return false;
  if (actor(s) !== p) return false;
  return h.phase === 'play' || h.phase === 'respondEnvido' || (h.phase === 'respondTruco' && h.trucoLevel === 0);
}

/** Siguiente canto de truco que puede hacer p (1 truco, 2 retruco, 3 vale cuatro), o null. */
export function nextTrucoCall(s: GameState, p: PlayerId): 1 | 2 | 3 | null {
  const h = s.hand;
  if (s.winner !== null) return null;
  if (h.phase === 'play' && h.turn === p && h.trucoLevel < 3 && (h.trucoHolder === null || h.trucoHolder === p)) {
    return (h.trucoLevel + 1) as 1 | 2 | 3;
  }
  if (h.phase === 'respondTruco' && actor(s) === p && h.pendingTruco!.level < 3) {
    return (h.pendingTruco!.level + 1) as 2 | 3;
  }
  return null;
}

function envidoRaiseAllowed(calls: readonly EnvidoCall[], call: EnvidoCall): boolean {
  if (calls.includes('falta')) return false;
  if (call === 'falta') return true;
  if (call === 'real') return !calls.includes('real');
  return !calls.includes('real') && calls.filter((c) => c === 'envido').length < 2;
}

export function canCallEnvido(s: GameState, p: PlayerId, call: EnvidoCall): boolean {
  const h = s.hand;
  const e = h.envido;
  if (s.winner !== null) return false;
  if (call === 'falta' && s.config.exact) return false;
  if (h.florSung && (h.florSung[0] || h.florSung[1])) return false;
  if (h.phase === 'respondEnvido') return actor(s) === p && envidoRaiseAllowed(e.calls, call);
  const opening =
    (h.phase === 'play' && h.turn === p) ||
    // "El envido está primero": responder un truco con envido.
    (h.phase === 'respondTruco' && actor(s) === p && h.pendingTruco!.level === 1);
  return opening && e.status === 'none' && h.bazas.length === 0 && h.played[p].length === 0 && h.trucoLevel === 0;
}

function envidoCallPoints(c: EnvidoCall): number {
  return c === 'envido' ? 2 : c === 'real' ? 3 : 0;
}

export function faltaPoints(s: GameState): number {
  return s.config.target - Math.max(s.scores[0], s.scores[1]);
}

/** Puntos en juego si se quiere el envido cantado hasta ahora. */
export function envidoQuieroPoints(s: GameState): number {
  const calls = s.hand.envido.calls;
  if (calls.includes('falta')) return faltaPoints(s);
  return calls.reduce((t, c) => t + envidoCallPoints(c), 0);
}

/** Puntos que gana el que cantó si le dicen no quiero. */
export function envidoNoQuieroPoints(calls: readonly EnvidoCall[]): number {
  const prev = calls.slice(0, -1).reduce((t, c) => t + envidoCallPoints(c), 0);
  return Math.max(1, prev);
}

/** Opciones válidas de declaración para p en este momento. */
export function declareOptions(s: GameState, p: PlayerId): number[] {
  const h = s.hand;
  if (h.phase !== 'declare' || actor(s) !== p) return [];
  if (p === h.mano) return [...ENVIDO_VALUES];
  const manoDecl = h.envido.declarations[h.mano] as number;
  return ENVIDO_VALUES.filter((n) => n > manoDecl);
}

/** Tantos actuales de p con las cartas que tiró (y las completadas, si es el ganador del envido). */
export function currentTantos(s: GameState, p: PlayerId): number {
  const h = s.hand;
  const extra = h.envido.winner === p ? h.envido.completion : [];
  return envidoOf([...h.played[p], ...extra]);
}

export interface Available {
  playableCards: CardId[];
  truco: 1 | 2 | 3 | null;
  envido: EnvidoCall[];
  quiero: boolean;
  noQuiero: boolean;
  declareOptions: number[];
  sonBuenas: boolean;
  completableCards: CardId[];
  noLlego: boolean;
  mazo: boolean;
  flor: boolean;
  nextHand: boolean;
}

export function available(s: GameState, p: PlayerId): Available {
  const h = s.hand;
  const isActor = actor(s) === p;
  const responding = isActor && (h.phase === 'respondTruco' || h.phase === 'respondEnvido');
  return {
    playableCards: (isNormal(s) ? h.hands![p] : s.pool).filter((c) => canPlay(s, p, c)),
    truco: nextTrucoCall(s, p),
    envido: (['envido', 'real', 'falta'] as const).filter((c) => canCallEnvido(s, p, c)),
    quiero: responding,
    noQuiero: responding,
    declareOptions: declareOptions(s, p),
    sonBuenas: isActor && h.phase === 'declare' && p !== h.mano,
    completableCards:
      isActor && h.phase === 'complete'
        ? s.pool.filter((c) => canAffordCompletion(s, p, c) && completionFits(s, p, c))
        : [],
    noLlego: isActor && h.phase === 'complete',
    mazo: isActor && !s.config.exact && (h.phase === 'play' || h.phase === 'respondTruco'),
    flor: canSingFlor(s, p),
    nextHand: h.phase === 'over' && s.winner === null,
  };
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

function log(s: GameState, msg: string): void {
  s.log.push(msg);
}

function fail(msg: string): never {
  throw new IllegalAction(msg);
}

function returnPhase(h: HandState): HandPhase {
  return h.pendingTruco ? 'respondTruco' : 'play';
}

/** Aplica una acción del jugador p y devuelve el nuevo estado (no modifica el original). */
export function applyAction(state: GameState, p: PlayerId, action: Action): GameState {
  const s = structuredClone(state);
  const h = s.hand;
  const e = h.envido;
  const name = nameOf(s, p);

  if (action.type === 'nextHand') {
    if (h.phase !== 'over' || s.winner !== null) fail('La mano no terminó');
    startNextHand(s);
    return s;
  }
  if (s.winner !== null) fail('La partida terminó');
  if (actor(s) !== p) fail('No es tu turno');

  switch (action.type) {
    case 'play': {
      if (!canPlay(s, p, action.card)) fail('No podés tirar esa carta');
      playCard(s, p, action.card);
      break;
    }

    case 'truco': {
      const level = nextTrucoCall(s, p);
      if (level === null) fail('No podés cantar truco ahora');
      // Subir la apuesta al responder implica aceptar la anterior.
      if (h.phase === 'respondTruco') h.trucoLevel = h.pendingTruco!.level;
      h.pendingTruco = { caller: p, level };
      h.phase = 'respondTruco';
      log(s, `${name} canta ${TRUCO_NAMES[level]}`);
      break;
    }

    case 'envido': {
      if (!canCallEnvido(s, p, action.call)) fail('No podés cantar eso ahora');
      e.calls.push(action.call);
      e.lastCaller = p;
      e.status = 'pending';
      h.phase = 'respondEnvido';
      log(s, `${name} canta ${ENVIDO_NAMES[action.call]}`);
      break;
    }

    case 'quiero': {
      if (h.phase === 'respondTruco') {
        h.trucoLevel = h.pendingTruco!.level;
        h.trucoHolder = p;
        h.pendingTruco = null;
        h.phase = 'play';
        log(s, `${name}: quiero (${TRUCO_NAMES[h.trucoLevel]})`);
      } else if (h.phase === 'respondEnvido') {
        e.points = envidoQuieroPoints(s);
        e.status = 'declaring';
        h.phase = 'declare';
        log(s, `${name}: quiero (envido por ${e.points})`);
      } else fail('No hay nada que querer');
      break;
    }

    case 'noQuiero': {
      if (h.phase === 'respondTruco') {
        const { caller, level } = h.pendingTruco!;
        log(s, `${name}: no quiero`);
        endHand(s, caller, 'noquiero', level);
      } else if (h.phase === 'respondEnvido') {
        const pts = envidoNoQuieroPoints(e.calls);
        e.status = 'rejected';
        h.envidoAward = { player: e.lastCaller!, points: pts, reason: 'envido no querido' };
        h.phase = returnPhase(h);
        log(s, `${name}: no quiero (envido)`);
      } else fail('No hay nada que rechazar');
      break;
    }

    case 'declare': {
      if (!declareOptions(s, p).includes(action.points) || !isValidEnvido(action.points)) fail('Número inválido');
      e.declarations[p] = action.points;
      log(s, `${name}: tengo ${action.points}`);
      if (p !== h.mano) {
        e.winner = p;
        e.declared = action.points;
        e.status = 'accepted';
        h.phase = returnPhase(h);
        log(s, `${name} gana el envido si al final demuestra ${action.points}`);
      }
      break;
    }

    case 'sonBuenas': {
      if (h.phase !== 'declare' || p === h.mano) fail('No podés decir son buenas ahora');
      e.declarations[p] = 'buenas';
      e.winner = h.mano;
      e.declared = e.declarations[h.mano] as number;
      e.status = 'accepted';
      h.phase = returnPhase(h);
      log(s, `${name}: son buenas`);
      log(s, `${nameOf(s, h.mano)} gana el envido si al final demuestra ${e.declared}`);
      break;
    }

    case 'complete': {
      if (h.phase !== 'complete') fail('No hay que completar');
      if (!s.pool.includes(action.card) || !canAffordCompletion(s, p, action.card)) fail('No podés usar esa carta');
      if (!completionFits(s, p, action.card)) fail(`Con esa carta te pasás de ${e.declared}`);
      s.pool = s.pool.filter((c) => c !== action.card);
      if (s.config.budget) s.fichas[p] -= cost(action.card);
      e.completion.push(action.card);
      log(s, `${name} completa con el ${cardName(action.card)}`);
      const tantos = currentTantos(s, p);
      if (tantos === e.declared) {
        awardEnvido(s, p, `envido (demostró ${tantos})`);
        finalizeHand(s);
      } else if (h.played[p].length + e.completion.length >= 3) {
        awardEnvido(s, other(p), `envido (${name} no llegó a ${e.declared})`);
        finalizeHand(s);
      }
      break;
    }

    case 'noLlego': {
      if (h.phase !== 'complete') fail('No hay que completar');
      log(s, `${name}: no llego`);
      awardEnvido(s, other(p), `envido (${name} no llegó a ${e.declared})`);
      finalizeHand(s);
      break;
    }

    case 'flor': {
      if (!canSingFlor(s, p)) fail('No podés cantar flor');
      h.florSung![p] = true;
      log(s, `${name} canta flor`);
      // La flor anula el envido (si estaba cantado, se cae).
      if (e.status === 'pending') log(s, 'Se cae el envido');
      e.calls = [];
      e.lastCaller = null;
      e.status = 'none';
      h.phase = returnPhase(h);
      break;
    }

    case 'mazo': {
      if (s.config.exact) fail('A 6 exacto no hay mazo');
      if (!(h.phase === 'play' || h.phase === 'respondTruco')) fail('No te podés ir al mazo ahora');
      log(s, `${name} se va al mazo`);
      endHand(s, other(p), 'mazo', trucoValue(h.trucoLevel));
      break;
    }
  }
  return s;
}

function playCard(s: GameState, p: PlayerId, card: CardId): void {
  const h = s.hand;
  s.pool = s.pool.filter((c) => c !== card);
  if (s.config.budget) s.fichas[p] = Math.max(0, s.fichas[p] - cost(card));
  if (h.hands) h.hands[p] = h.hands[p].filter((c) => c !== card);
  h.played[p].push(card);
  log(s, `${nameOf(s, p)} tira el ${cardName(card)}`);

  const q = other(p);
  if (h.played[q].length < h.played[p].length) {
    h.turn = q;
    return;
  }
  // Los dos tiraron: se define la baza.
  const i = h.bazas.length;
  const a = power(h.played[0][i]);
  const b = power(h.played[1][i]);
  const result: BazaResult = a > b ? 0 : b > a ? 1 : 'parda';
  h.bazas.push(result);
  log(s, `Baza ${i + 1}: ${result === 'parda' ? 'parda' : `gana ${nameOf(s, result)}`}`);

  const winner = handWinner(h.bazas, h.mano);
  if (winner !== null) {
    endHand(s, winner, 'bazas', trucoValue(h.trucoLevel));
    return;
  }
  h.turn = result === 'parda' ? h.mano : result;
}

function awardEnvido(s: GameState, player: PlayerId, reason: string): void {
  s.hand.envidoAward = { player, points: s.hand.envido.points, reason };
}

/**
 * Mazo en primera sin envido (cuando todavía se podía cantar: sin truco querido): el envido vale 1 para el otro.
 * Regla fija desde el 12/12/2026 (antes era una opción, GameConfig.mazoEnvido, que ya no se mira).
 */
export function mazoGivesEnvido(s: GameState): boolean {
  const h = s.hand;
  return (
    h.bazas.length === 0 &&
    h.trucoLevel === 0 &&
    h.envido.status === 'none' &&
    !h.florSung?.some(Boolean)
  );
}

function endHand(s: GameState, winner: PlayerId, reason: 'bazas' | 'noquiero' | 'mazo', points: number): void {
  const h = s.hand;
  const e = h.envido;
  h.winner = winner;
  h.endReason = reason;
  h.pendingTruco = null;
  const why = reason === 'bazas' ? 'mano' : reason === 'noquiero' ? 'truco no querido' : 'se fueron al mazo';
  h.trucoAward = { player: winner, points, reason: why };
  const mazoEnvido = reason === 'mazo' && mazoGivesEnvido(s);

  if (isNormal(s)) {
    resolveFlor(s);
    resolveEnvidoNormal(s);
    if (mazoEnvido) h.envidoAward = { player: winner, points: 1, reason: 'envido (se fue al mazo en primera)' };
    finalizeHand(s);
    return;
  }
  if (mazoEnvido) h.envidoAward = { player: winner, points: 1, reason: 'envido (se fue al mazo en primera)' };

  if (e.status === 'accepted') {
    if (reason === 'mazo') {
      awardEnvido(s, winner, 'envido (el otro se fue al mazo)');
    } else {
      const w = e.winner!;
      const tantos = currentTantos(s, w);
      if (tantos === e.declared) {
        awardEnvido(s, w, `envido (demostró ${tantos})`);
      } else if (tantos > e.declared) {
        // Tiene que dar exacto: mostrar más de lo que dijiste también es perder el envido.
        awardEnvido(s, other(w), `envido (${nameOf(s, w)} dijo ${e.declared} y mostró ${tantos})`);
      } else if (h.played[w].length < 3) {
        h.phase = 'complete';
        log(s, `${nameOf(s, w)} tiene ${tantos}: tiene que completar del pozo para llegar a ${e.declared}`);
        return;
      } else {
        awardEnvido(s, other(w), `envido (${nameOf(s, w)} no llegó a ${e.declared})`);
      }
    }
  }
  finalizeHand(s);
}

/** Modo normal: muestra cartas de la mano de p (salen del mazo). */
function reveal(s: GameState, p: PlayerId, cards: readonly CardId[]): void {
  const h = s.hand;
  const fresh = cards.filter((c) => !h.played[p].includes(c) && !h.shown![p].includes(c));
  if (fresh.length === 0) return;
  h.shown![p].push(...fresh);
  s.pool = s.pool.filter((c) => !fresh.includes(c));
  log(s, `${nameOf(s, p)} muestra ${fresh.map((c) => `el ${cardName(c)}`).join(' y ')}`);
}

function resolveFlor(s: GameState): void {
  const h = s.hand;
  const sung = ([0, 1] as PlayerId[]).filter((p) => h.florSung?.[p]);
  if (sung.length === 0) return;
  for (const p of sung) reveal(s, p, h.dealt![p]);
  if (sung.length === 1) {
    h.florAward = { player: sung[0], points: 3, reason: 'flor' };
    return;
  }
  const v = [florValue(h.dealt![0]), florValue(h.dealt![1])];
  const w: PlayerId = v[0] > v[1] ? 0 : v[1] > v[0] ? 1 : h.mano;
  h.florAward = { player: w, points: 6, reason: `flor contra flor (${v[w]} a ${v[other(w)]})` };
}

/** Modo normal: el ganador del envido muestra sus cartas; tienen que dar exactamente lo que dijo. */
function resolveEnvidoNormal(s: GameState): void {
  const h = s.hand;
  const e = h.envido;
  if (e.status !== 'accepted') return;
  const w = e.winner!;
  const real = envidoOf(h.dealt![w]);
  if (real === e.declared) {
    reveal(s, w, envidoCards(h.dealt![w]));
    awardEnvido(s, w, `envido (mostró ${real})`);
  } else {
    log(s, `${nameOf(s, w)} no puede mostrar ${e.declared}`);
    awardEnvido(s, other(w), `envido (${nameOf(s, w)} no tenía ${e.declared})`);
  }
}

/**
 * A 6 exacto, con los puntos ya sumados: gana el que quedó justo; si no, pierde el que se pasó.
 * 'coin' = los dos justo o los dos pasados (se tira una moneda). null = sigue la partida.
 */
export function exactResult(scores: readonly number[], target: number): PlayerId | 'coin' | null {
  const at = (p: PlayerId) => scores[p] === target;
  const over = (p: PlayerId) => scores[p] > target;
  if ((at(0) && at(1)) || (over(0) && over(1))) return 'coin';
  if (at(0)) return 0;
  if (at(1)) return 1;
  if (over(0)) return 1;
  if (over(1)) return 0;
  return null;
}

function finalizeHand(s: GameState): void {
  const h = s.hand;
  h.phase = 'over';
  const awards: ['flor' | 'envido' | 'truco', Award | null][] = [
    ['flor', h.florAward ?? null],
    ['envido', h.envidoAward],
    ['truco', h.trucoAward],
  ];
  const { target, exact } = s.config;
  if (exact) {
    // A 6 exacto se suma todo (envido y truco) y recién ahí se mira quién quedó justo y quién se pasó.
    for (const [kind, a] of awards) {
      if (!a) continue;
      s.scores[a.player] += a.points;
      h.scored.push(kind);
      log(s, `${nameOf(s, a.player)} suma ${a.points} (${a.reason})`);
    }
    const r = exactResult(s.scores, target);
    if (r === null) return;
    if (r === 'coin') {
      const w: PlayerId = Math.random() < 0.5 ? 0 : 1;
      h.coin = w;
      const why = s.scores[0] === target ? `Los dos llegaron a ${target}` : `Los dos se pasaron de ${target}`;
      log(s, `${why}: se tira una moneda y sale ${nameOf(s, w)}`);
      s.winner = w;
    } else {
      s.winner = r;
      if (s.scores[other(r)] > target && s.scores[r] !== target)
        log(s, `${nameOf(s, other(r))} se pasó de ${target}`);
    }
    log(s, `¡Gana ${nameOf(s, s.winner)}!`);
    return;
  }
  for (const [kind, a] of awards) {
    if (!a) continue;
    s.scores[a.player] += a.points;
    h.scored.push(kind);
    log(s, `${nameOf(s, a.player)} suma ${a.points} (${a.reason})`);
    if (s.scores[a.player] >= target) {
      s.winner = a.player;
      log(s, `¡Gana ${nameOf(s, a.player)}!`);
      return;
    }
  }
}

function startNextHand(s: GameState): void {
  const mano = other(s.hand.mano);
  const number = s.hand.number + 1;
  if (!s.config.persistentDeck) {
    s.pool = [...FULL_DECK];
  } else if (s.pool.length < 6) {
    s.pool = [...FULL_DECK];
    log(s, 'Quedaban menos de 6 cartas: se rearma el mazo');
  }
  const b = s.config.budget;
  if (b) {
    s.fichas =
      b.mode === 'fixed'
        ? [b.perHand, b.perHand]
        : [Math.min(b.cap, s.fichas[0] + b.recharge), Math.min(b.cap, s.fichas[1] + b.recharge)];
  }
  s.hand = newHand(number, mano);
  log(s, `Mano ${number} · es mano ${nameOf(s, mano)}`);
  if (isNormal(s)) deal(s);
}
