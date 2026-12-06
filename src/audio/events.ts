import type { BazaResult, EnvidoCall, GameState, PlayerId } from '../engine/types';

/** Cosas que pasaron entre dos estados del juego, para sonidos y voces. */
export type GameEvent =
  | { type: 'newHand' }
  | { type: 'card'; player: PlayerId }
  | { type: 'baza'; winner: BazaResult }
  | { type: 'truco'; player: PlayerId; level: 1 | 2 | 3 }
  | { type: 'envido'; player: PlayerId; call: EnvidoCall }
  | { type: 'flor'; player: PlayerId }
  | { type: 'answer'; player: PlayerId; yes: boolean }
  | { type: 'declare'; player: PlayerId; points: number | 'buenas' }
  | { type: 'mazo'; player: PlayerId }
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
