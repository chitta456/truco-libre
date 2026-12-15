import { useEffect, useRef, useState } from 'react';
import type { GameConfig, GameState, PlayerId, Seat, TeamConfig, TeamState } from '../engine';
import { GUEST, HOST, type LobbyInfo, type Ready } from '../net/protocol';
import { remove, write } from '../storage';
import type { Boot, Parked } from './boot';
import { ME, type Net, type SavedNet } from './net';

/**
 * La partida en curso (1 contra 1 o equipos), la sala en red y lo que se puede deshacer. Cada estado tiene una copia
 * sincrónica (ref) para los mensajes que llegan por la red y los temporizadores entre un render y otro: las
 * funciones que los atienden usan solo las refs y los set*, así sirven aunque sean de un render viejo.
 */
export function useMatch(boot: Boot) {
  const [game, setGame] = useState<GameState | null>(boot.game);
  const [team, setTeam] = useState<TeamState | null>(boot.team);
  const [net, setNetState] = useState<Net | null>(boot.savedNet?.net ?? null);
  const [ready, setReadyState] = useState<Ready>(boot.savedNet?.ready ?? [false, false]);
  /** Para deshacer (solo en la partida guiada de Aprender). */
  const [history, setHistory] = useState<GameState[]>([]);
  /** Opciones de la última partida (el inicio arranca con ellas). */
  const [lastConfig, setLastConfig] = useState<GameConfig | null>(boot.lastConfig);
  const [lastTeam, setLastTeam] = useState<TeamConfig | null>(boot.lastTeam);
  /** Partida sin terminar de antes de cerrar la app: el inicio ofrece seguirla; queda guardada hasta empezar otra. */
  const [parked, setParked] = useState<Parked | null>(boot.parked);

  const gameRef = useRef(game);
  const teamRef = useRef(team);
  const netRef = useRef(net);
  const readyRef = useRef(ready);

  function commit(next: GameState | null) {
    gameRef.current = next;
    setGame(next);
  }
  function commitTeam(next: TeamState | null) {
    teamRef.current = next;
    setTeam(next);
  }
  function setNet(next: Net | null) {
    netRef.current = next;
    setNetState(next);
  }
  function updateNet(f: (n: Net) => Net) {
    if (netRef.current) setNet(f(netRef.current));
  }
  function resume() {
    if (!parked) return;
    commit(parked.game);
    commitTeam(parked.team);
  }
  // Empezar (o seguir) cualquier partida reemplaza a la que quedó guardada.
  useEffect(() => {
    if ((game || team) && parked) setParked(null);
  }, [game, team, parked]);
  function setReady(next: Ready) {
    readyRef.current = next;
    setReadyState(next);
  }
  function rememberConfig(config: GameConfig) {
    write('config', config);
    setLastConfig(config);
  }
  function rememberTeam(config: TeamConfig | null) {
    write('teamconfig', config);
    setLastTeam(config);
  }
  /** Tu lugar en equipos ahora mismo (para lo que llega entre renders). */
  function mySeatNow(): Seat {
    const n = netRef.current;
    return n?.role === 'guest' ? (n.seat ?? 0) : ME;
  }

  /** El jugador de este dispositivo en 1 contra 1, si hay uno solo. */
  const me: PlayerId | null = net
    ? net.role === 'watch'
      ? null
      : net.role === 'guest'
        ? GUEST
        : HOST
    : game?.config.ai
      ? ((1 - game.config.ai.player) as PlayerId)
      : null;
  const isHuman = (p: PlayerId) => (net ? p === me : !game?.config.ai || game.config.ai.player !== p);
  /** Tu lugar en equipos. */
  const mySeat: Seat = net?.role === 'guest' ? (net.seat ?? 0) : ME;
  /** Solo mirás una partida de otros (ves la mesa desde el lugar del que creó la sala). */
  const watching = net?.role === 'watch';

  return {
    game,
    team,
    net,
    ready,
    history,
    lastConfig,
    lastTeam,
    parked,
    resume,
    gameRef,
    teamRef,
    netRef,
    readyRef,
    commit,
    commitTeam,
    setNet,
    updateNet,
    setReady,
    setHistory,
    rememberConfig,
    rememberTeam,
    mySeatNow,
    me,
    isHuman,
    mySeat,
    watching,
  };
}

export type Match = ReturnType<typeof useMatch>;

/** Guarda la partida cada vez que cambia: la local y la de red van separadas. */
export function useAutosave({ game, team, net, ready, parked }: Match, lobbyInfo: LobbyInfo | null) {
  useEffect(() => {
    if (net) {
      // El invitado se guarda recién cuando entró (si el código estaba mal, no hay nada que retomar).
      if ((net.role !== 'guest' && net.role !== 'watch') || game || team || lobbyInfo) write('net', { net, game, team, ready } satisfies SavedNet);
      return;
    }
    remove('net');
    // En el inicio con una partida para seguir, queda guardada (la app se puede volver a cerrar).
    const keep = game || team ? null : parked;
    write('game', game ?? keep?.game ?? null);
    write('team', team ?? keep?.team ?? null);
  }, [game, team, net, ready, lobbyInfo, parked]);
}
