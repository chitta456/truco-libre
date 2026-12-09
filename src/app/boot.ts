import type { GameConfig, GameState, TeamConfig, TeamState } from '../engine';
import { read } from '../storage';
import { takeInvite, type SavedNet } from './net';

/** Con qué arranca la app: lo guardado y la invitación del link, si hay. */
export interface Boot {
  /** Invitación a una sala (si no es la de la partida en red guardada). */
  invite: string | null;
  savedNet: SavedNet | null;
  game: GameState | null;
  team: TeamState | null;
  lastConfig: GameConfig | null;
  lastTeam: TeamConfig | null;
}

let boot: Boot | null = null;

/** Se calcula una sola vez (saca la invitación de la dirección). */
export function getBoot(): Boot {
  if (boot) return boot;
  const link = takeInvite();
  // Una invitación a otra sala gana sobre la partida en red guardada; si es la misma sala, se retoma.
  const saved = read<SavedNet>('net');
  const savedNet = saved && (!link || saved.net.code === link) ? saved : null;
  boot = {
    invite: savedNet ? null : link,
    savedNet,
    game: savedNet ? savedNet.game : read<GameState>('game'),
    team: savedNet ? (savedNet.team ?? null) : read<TeamState>('team'),
    lastConfig: read<GameConfig>('config'),
    lastTeam: read<TeamConfig>('teamconfig'),
  };
  return boot;
}
