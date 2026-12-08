/// <reference lib="webworker" />
import { isTeamState, type TeamState } from '../engine/team';
import type { AiStyle, GameState, PlayerId } from '../engine/types';
import { decide } from './decide';
import { decideTeam } from './team';

interface Request {
  id: number;
  state: GameState | TeamState;
  me: number;
  style: AiStyle;
}

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, state, me, style } = e.data;
  const action = isTeamState(state) ? decideTeam(state, me, { style }) : decide(state, me as PlayerId, { style });
  self.postMessage({ id, action });
};
