import type { GameConfig, GameState, TeamConfig, TeamState } from '../engine';
import { pendingNovedades, type Novedad, type NovedadesSeen } from '../novedades';
import { read, type StoreKey } from '../storage';
import { AUTO_RELOAD } from '../webUpdate';
import { takeFriendLink, takeInvite, type SavedNet } from './net';

/** Con qué arranca la app: lo guardado y la invitación del link, si hay. */
export interface Boot {
  /** Invitación a una sala (si no es la de la partida en red guardada). */
  invite: string | null;
  /** Código de amigo del link para agregarse (?amigo=). */
  friend: string | null;
  savedNet: SavedNet | null;
  /** Partida sin conexión sin terminar que NO se retoma sola: la app se había cerrado (no es una recarga). */
  parked: Parked | null;
  game: GameState | null;
  team: TeamState | null;
  lastConfig: GameConfig | null;
  lastTeam: TeamConfig | null;
  /** Novedades de la versión nueva que todavía no vio (vacío = no sale la ventana). */
  novedades: Novedad[];
}

/** Si hay algo de esto guardado, ya había usado la app (no es una instalación nueva). */
const PLAYED: StoreKey[] = ['prefs', 'progress', 'inventory', 'home', 'learn', 'anotador', 'game', 'team', 'config', 'teamconfig', 'sound', 'account'];

/** Partida contra la compu (o en el mismo celular) guardada, para ofrecer "Seguir la partida" en el inicio. */
export interface Parked {
  game: GameState | null;
  team: TeamState | null;
}

let boot: Boot | null = null;

/**
 * ¿Se recargó la página (sigue la misma visita) o se volvió a abrir la app o el navegador? Pedido de Adriano
 * (15/12/2026): al volver a abrir, arrancar en el inicio y ofrecer seguir; al recargar, seguir adentro como siempre.
 * Sin el dato (navegador viejo) se toma como recarga: queda como antes.
 */
function reloaded(): boolean {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav) return nav.type === 'reload';
    const old = (performance as { navigation?: { type: number } }).navigation;
    return old ? old.type === 1 : true;
  } catch {
    return true;
  }
}

/** ¿La recargó sola useWebUpdate (versión nueva)? Cuenta como abrir la app. Se borra al leerla. */
function autoReloaded(): boolean {
  try {
    const was = sessionStorage.getItem(AUTO_RELOAD) !== null;
    sessionStorage.removeItem(AUTO_RELOAD);
    return was;
  } catch {
    return false;
  }
}

/** Se calcula una sola vez (saca la invitación de la dirección). */
export function getBoot(): Boot {
  if (boot) return boot;
  const friend = takeFriendLink();
  const link = takeInvite();
  // Una invitación a otra sala gana sobre la partida en red guardada; si es la misma sala, se retoma.
  const saved = read<SavedNet>('net');
  const savedNet = saved && (!link || saved.net.code === link) ? saved : null;
  let game = savedNet ? savedNet.game : read<GameState>('game');
  let team = savedNet ? (savedNet.team ?? null) : read<TeamState>('team');
  let parked: Parked | null = null;
  const opened = autoReloaded() || !reloaded();
  // Las partidas en red se retoman siempre (el otro sigue esperando); las de la compu, solo al recargar (a mano).
  if (!savedNet && (game || team) && opened) {
    if ((game && game.winner === null) || (team && team.winner === null)) parked = { game, team };
    game = null;
    team = null;
  }
  boot = {
    invite: savedNet ? null : link,
    friend,
    savedNet,
    parked,
    game,
    team,
    lastConfig: read<GameConfig>('config'),
    lastTeam: read<TeamConfig>('teamconfig'),
    // Antes de que la app guarde nada (después ya no se distingue una instalación nueva).
    novedades: pendingNovedades(read<NovedadesSeen>('novedades') ?? undefined, PLAYED.some((k) => read(k) !== null)),
  };
  return boot;
}
