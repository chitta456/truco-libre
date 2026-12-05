/// <reference lib="webworker" />
import type { AiStyle, GameState, PlayerId } from '../engine/types';
import { decide } from './decide';

interface Request {
  id: number;
  state: GameState;
  me: PlayerId;
  style: AiStyle;
}

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, state, me, style } = e.data;
  const action = decide(state, me, { style });
  self.postMessage({ id, action });
};
