/// <reference lib="webworker" />
import { isTeamState, type TeamState } from '../engine/team';
import type { AiStyle, GameState, PlayerId } from '../engine/types';
import { advise } from './coach';
import { decide } from './decide';
import { decideTeam } from './team';

type Request =
  | { kind?: 'play'; id: number; state: GameState | TeamState; me: number; style: AiStyle }
  /** Consejo para el que juega (modo normal 1 contra 1). */
  | { kind: 'coach'; id: number; state: GameState; me: PlayerId };

self.onmessage = (e: MessageEvent<Request>) => {
  const r = e.data;
  if (r.kind === 'coach') {
    let advice = null;
    try {
      advice = advise(r.state, r.me);
    } catch (err) {
      console.error('Consejo: error', err);
    }
    self.postMessage({ id: r.id, advice });
    return;
  }
  const { id, state, me, style } = r;
  const action = isTeamState(state) ? decideTeam(state, me, { style }) : decide(state, me as PlayerId, { style });
  self.postMessage({ id, action });
};
