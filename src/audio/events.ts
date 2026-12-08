import type { TeamState } from '../engine/team';
import type { BazaResult, EnvidoCall, GameState, PlayerId } from '../engine/types';

/**
 * Cosas que pasaron entre dos estados del juego, para sonidos y voces. `player` es el jugador (o el asiento, en
 * equipos); el ganador de una baza o de la partida es el jugador o el equipo.
 */
export type GameEvent =
  | { type: 'newHand' }
  | { type: 'card'; player: number }
  | { type: 'baza'; winner: BazaResult }
  | { type: 'truco'; player: number; level: 1 | 2 | 3 }
  | { type: 'envido'; player: number; call: EnvidoCall }
  | { type: 'flor'; player: number }
  | { type: 'answer'; player: number; yes: boolean }
  | { type: 'declare'; player: number; points: number | 'buenas' }
  | { type: 'mazo'; player: number }
  | { type: 'sena'; player: number; sign: string }
  /** Equipos: pregunta de tantos a los compañeros y su respuesta (null = "poco"). Solo para su equipo. */
  | { type: 'ask'; player: number }
  | { type: 'tell'; player: number; points: number | null }
  | { type: 'handOver' }
  | { type: 'gameOver'; winner: PlayerId };

/** Eventos que produjo la acción del jugador p al pasar de prev a next. */
export function eventsBetween(prev: GameState, next: GameState, p: PlayerId): GameEvent[] {
  const ev: GameEvent[] = [];
  if (next.hand.number !== prev.hand.number) return [{ type: 'newHand' }];
  const ph = prev.hand;
  const nh = next.hand;

  // Cantos
  if (nh.pendingTruco && (ph.pendingTruco?.level ?? 0) !== nh.pendingTruco.level) {
    ev.push({ type: 'truco', player: p, level: nh.pendingTruco.level });
  }
  if (nh.envido.calls.length > ph.envido.calls.length) {
    ev.push({ type: 'envido', player: p, call: nh.envido.calls[nh.envido.calls.length - 1] });
  }

  for (const q of [0, 1] as const) {
    if (nh.florSung?.[q] && !ph.florSung?.[q]) ev.push({ type: 'flor', player: q });
  }

  // Respuestas
  if (ph.pendingTruco && !nh.pendingTruco && nh.endReason !== 'mazo') {
    ev.push({ type: 'answer', player: p, yes: nh.endReason !== 'noquiero' });
  }
  if (ph.envido.status === 'pending' && nh.envido.status === 'declaring') ev.push({ type: 'answer', player: p, yes: true });
  if (ph.envido.status === 'pending' && nh.envido.status === 'rejected') ev.push({ type: 'answer', player: p, yes: false });

  // Declaraciones de tantos
  for (const q of [0, 1] as const) {
    const before = ph.envido.declarations[q];
    const after = nh.envido.declarations[q];
    if (before === null && after !== null) ev.push({ type: 'declare', player: q, points: after });
  }

  if (nh.endReason === 'mazo' && ph.endReason !== 'mazo') ev.push({ type: 'mazo', player: p });

  // Cartas y bazas
  for (const q of [0, 1] as const) {
    if (nh.played[q].length > ph.played[q].length) ev.push({ type: 'card', player: q });
  }
  if (nh.envido.completion.length > ph.envido.completion.length) ev.push({ type: 'card', player: p });
  if (nh.bazas.length > ph.bazas.length) ev.push({ type: 'baza', winner: nh.bazas[nh.bazas.length - 1] });

  if (ph.phase !== 'over' && nh.phase === 'over') ev.push({ type: 'handOver' });
  if (prev.winner === null && next.winner !== null) ev.push({ type: 'gameOver', winner: next.winner });
  return ev;
}

/** Equipos: lo mismo, con asientos. En el pica-pica se traducen los eventos del duelo. */
export function teamEventsBetween(prev: TeamState, next: TeamState, p: number): GameEvent[] {
  const ph = prev.hand;
  const nh = next.hand;
  if (nh.number !== ph.number || nh.duel !== ph.duel) return [{ type: 'newHand' }];
  const n = nh.hands.length;

  if (nh.kind === 'pica') {
    const d = nh.duels[nh.duel];
    const before = ph.duels[ph.duel]?.game;
    if (!d?.game || !before) return [];
    const q = Math.max(0, d.seats.indexOf(p)) as PlayerId;
    // En el duelo el jugador 0 es del equipo 0: el ganador de una baza ya es el equipo.
    const ev = eventsBetween(before, d.game, q).map((e) => ('player' in e ? { ...e, player: d.seats[e.player] } : e));
    if (prev.winner === null && next.winner !== null && !ev.some((e) => e.type === 'gameOver'))
      ev.push({ type: 'gameOver', winner: next.winner });
    return ev;
  }

  const ev: GameEvent[] = nh.senas.slice(ph.senas.length).map((x) => ({ type: 'sena', player: x.seat, sign: x.sign }));
  // Preguntas de tantos entre compañeros.
  const asksBefore = ph.asks ?? [];
  const asksAfter = nh.asks ?? [];
  for (const a of asksAfter.slice(asksBefore.length)) ev.push({ type: 'ask', player: a.seat });
  asksAfter.forEach((a, i) => {
    a.replies.forEach((r, q) => {
      if (r !== null && asksBefore[i]?.replies[q] == null) ev.push({ type: 'tell', player: q, points: r === 'poco' ? null : r });
    });
  });
  // Cuando le cantan a un equipo contestan todos en privado: se oye solo el resultado, en boca del que lo dijo.
  const said = nh.answerWinner ?? p;
  if (nh.pendingTruco && (ph.pendingTruco?.level ?? 0) !== nh.pendingTruco.level) {
    ev.push({ type: 'truco', player: nh.pendingTruco.caller, level: nh.pendingTruco.level });
  }
  if (nh.envido.calls.length > ph.envido.calls.length) {
    ev.push({ type: 'envido', player: nh.envido.lastCaller ?? p, call: nh.envido.calls[nh.envido.calls.length - 1] });
  }
  if (ph.pendingTruco && !nh.pendingTruco && nh.endReason !== 'mazo') {
    ev.push({ type: 'answer', player: said, yes: nh.endReason !== 'noquiero' });
  }
  if (ph.envido.status === 'pending' && nh.envido.status === 'declaring') ev.push({ type: 'answer', player: said, yes: true });
  if (ph.envido.status === 'pending' && nh.envido.status === 'rejected') ev.push({ type: 'answer', player: said, yes: false });
  for (let q = 0; q < n; q++) if (nh.florSung[q] && !ph.florSung[q]) ev.push({ type: 'flor', player: q });

  for (let q = 0; q < n; q++) {
    const after = nh.envido.declarations[q];
    if (ph.envido.declarations[q] === null && after !== null) ev.push({ type: 'declare', player: q, points: after });
  }
  if (nh.endReason === 'mazo' && ph.endReason !== 'mazo') ev.push({ type: 'mazo', player: p });

  for (let q = 0; q < n; q++) if (nh.played[q].length > ph.played[q].length) ev.push({ type: 'card', player: q });
  if (nh.bazas.length > ph.bazas.length) ev.push({ type: 'baza', winner: nh.bazas[nh.bazas.length - 1] });

  if (ph.phase !== 'over' && nh.phase === 'over') ev.push({ type: 'handOver' });
  if (prev.winner === null && next.winner !== null) ev.push({ type: 'gameOver', winner: next.winner });
  return ev;
}


