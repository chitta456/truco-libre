import {
  IllegalAction,
  actor,
  applyAction,
  createGame,
  createTeamGame,
  teamApply,
  type Action,
  type GameConfig,
  type PlayerId,
  type Seat,
  type TeamAction,
  type TeamConfig,
} from '../engine';
import { GUEST, HOST } from '../net/protocol';
import { playEvents, playTeamEvents } from './sounds';
import type { Match } from './useMatch';
import type { NetApi } from './useNet';

/** Empezar partidas, jugar (local o mandándolo a la sala), deshacer y abandonar. */
export function usePlay(m: Match, netApi: NetApi, setError: (msg: string | null) => void) {
  const { game, team, net, history, gameRef, teamRef, netRef, commit, commitTeam } = m;

  function start(config: GameConfig) {
    m.rememberConfig(config);
    m.rememberTeam(null);
    m.setHistory([]);
    commitTeam(null);
    commit(createGame(config));
  }

  function startTeam(config: TeamConfig) {
    m.rememberTeam(config);
    commit(null);
    commitTeam(createTeamGame(config));
  }

  function dispatch(p: PlayerId, a: Action) {
    const n = netRef.current;
    if (n?.role === 'watch') return;
    if (n?.role === 'guest') return netApi.guestSend(a, GUEST);
    if (n?.role === 'host' && a.type === 'nextHand') return netApi.markReady(HOST);

    const g = gameRef.current;
    if (!g) return;
    try {
      const next = applyAction(g, p, a);
      playEvents(g, next, p, m.me);
      if (!n) m.setHistory((h) => [...h.slice(-100), g]);
      commit(next);
      setError(null);
    } catch (e) {
      if (e instanceof IllegalAction) setError(e.message);
      else throw e;
    }
  }

  function dispatchTeam(seat: Seat, a: TeamAction) {
    const n = netRef.current;
    // Señas, tantos y votos del mazo se mandan fuera de turno: no frenan la jugada propia.
    const talk = a.type === 'sena' || a.type === 'ask' || a.type === 'tell' || a.type === 'mazoNo' || a.type === 'mazo';
    if (n?.role === 'watch') return;
    if (n?.role === 'guest') return netApi.guestSend(a, seat, talk);
    if (n?.role === 'teamHost' && a.type === 'nextHand') return netApi.markTeamReady(seat);

    const t = teamRef.current;
    if (!t) return;
    try {
      const next = teamApply(t, seat, a);
      playTeamEvents(t, next, seat, m.mySeatNow());
      commitTeam(next);
      setError(null);
    } catch (e) {
      if (e instanceof IllegalAction) setError(e.message);
      else throw e;
    }
  }

  function undo() {
    // Contra la computadora, vuelve hasta la última decisión tuya.
    const rest = [...history];
    let prev = rest.pop();
    const ai = game?.config.ai;
    while (prev && ai && actor(prev) === ai.player && rest.length > 0) prev = rest.pop();
    if (!prev) return;
    m.setHistory(rest);
    commit(prev);
  }

  /** Abandona la partida (o sale de la sala), preguntando antes. */
  function newGame() {
    if (net) {
      if (net.role === 'watch') return netApi.leave();
      if (confirm('¿Salir de la sala? La partida se termina para todos.')) netApi.leave();
      return;
    }
    const playing = (game && game.winner === null) || (team && team.winner === null);
    if (playing && !confirm('¿Abandonar la partida actual?')) return;
    commit(null);
    commitTeam(null);
    m.setHistory([]);
  }

  return { start, startTeam, dispatch, dispatchTeam, undo, newGame };
}

export type PlayApi = ReturnType<typeof usePlay>;
