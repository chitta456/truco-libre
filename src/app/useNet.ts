import { useEffect, useRef, useState } from 'react';
import {
  IllegalAction,
  actor,
  applyAction,
  createGame,
  createTeamGame,
  isTeamState,
  redactTeam,
  teamActor,
  teamApply,
  teamOf,
  type Action,
  type AiStyle,
  type GameConfig,
  type PlayerId,
  type Seat,
  type TeamAction,
  type TeamConfig,
} from '../engine';
import {
  GUEST,
  HOST,
  MAX_WATCHERS,
  WATCH_SEAT0,
  redact,
  redactWatch,
  versionClash,
  type LobbyInfo,
  type Ready,
} from '../net/protocol';
import { GuestSession, HostSession } from '../net/session';
import { REACTIONS, REACT_GAP_NET_MS, type ReactionId } from '../reactions';
import { configLabel } from '../ui/GameView';
import { AI_PARTNER_NAMES, AI_RIVAL_NAMES } from '../ui/Home';
import type { LobbyView } from '../ui/Lobby';
import { teamConfigLabel } from '../ui/TeamView';
import type { Boot } from './boot';
import {
  ME,
  newToken,
  seatNames,
  type GuestNet,
  type HostNet,
  type RetoLink,
  type TeamHostNet,
  type WatchNet,
} from './net';
import { playEvents, playTeamEvents } from './sounds';
import type { Match } from './useMatch';

/**
 * Juego en red: la sala del anfitrión (corre el motor, valida las jugadas de los invitados y les manda lo que pueden
 * ver) y la conexión del invitado. Retoma la sala si se recargó la página.
 */
export function useNet(
  m: Match,
  boot: Boot,
  setError: (msg: string | null) => void,
  /** Esta versión ya no sirve para jugar en red con los demás: cartel "Hay una versión nueva". */
  onOutdated: () => void = () => {},
) {
  const { game, team, net, ready, gameRef, teamRef, netRef, readyRef, commit, commitTeam, setNet, updateNet, setReady } = m;
  const [invite, setInvite] = useState<string | null>(boot.invite);
  /** Invitado en una sala de equipos que todavía no empezó. */
  const [lobbyInfo, setLobbyInfo] = useState<LobbyInfo | null>(null);
  /** Invitado: lugares de personas que se desconectaron (según el anfitrión). */
  const [awaySeats, setAwaySeats] = useState<number[]>([]);
  /** Aviso cuando la conexión tarda (sin internet, o no hay forma de conectarse directo). */
  const [hint, setHint] = useState<string | null>(null);
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  /** El invitado mandó una jugada y espera la respuesta (evita mandar dos por un doble toque). */
  const pendingRef = useRef(false);
  /** Adónde van las reacciones que llegan por la red (lo pone useReactions). */
  const reactSink = useRef<((seat: number, r: ReactionId) => void) | null>(null);
  /** Anfitrión: última reacción de cada invitado (como mucho una cada 2,5 s). */
  const lastReact = useRef(new Map<string, number>());

  /** Invitado o el que mira: quiénes miran (null = la sala no deja mirar). */
  const [watchersSeen, setWatchersSeen] = useState<string[] | null>(null);

  // El anfitrión le manda a cada invitado todo lo que cambia (solo lo que puede ver). A los que miran, solo la mesa.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !net || (net.role !== 'host' && net.role !== 'teamHost')) return;
    const watchers = net.watchers ?? [];
    const names = net.noWatch ? null : watchers.map((w) => w.name);
    if (net.role === 'host') {
      if (game && net.guestToken) host.sendState(net.guestToken, redact(game, GUEST), ready, GUEST, [], names);
      if (game) {
        const view = redactWatch(game);
        for (const w of watchers) host.sendState(w.token, view, ready, -1, [], names);
      } else {
        const lobby = { seats: [net.config.playerNames[HOST], net.guestName], you: -1, summary: configLabel(net.config) };
        for (const w of watchers) host.sendLobby(w.token, lobby);
      }
    }
    if (net.role === 'teamHost') {
      if (team) {
        const away = net.players.filter((p) => p.away).map((p) => p.seat);
        for (const p of net.players) if (!p.away) host.sendState(p.token, redactTeam(team, p.seat), ready, p.seat, away, names);
        const view = redactTeam(team, -1);
        for (const w of watchers) host.sendState(w.token, view, ready, -1, away, names);
      } else {
        const seats = seatNames(net);
        const summary = teamConfigLabel(net.config);
        for (const p of net.players) if (!p.away) host.sendLobby(p.token, { seats, you: p.seat, summary });
        for (const w of watchers) host.sendLobby(w.token, { seats, you: -1, summary });
      }
    }
  }, [game, team, ready, net]);

  // Si se recargó la página en medio de una partida en red, se retoma.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current) return;
    resumedRef.current = true;
    const n = netRef.current;
    if (!n) return;
    if (n.role === 'guest' || n.role === 'watch') openGuest(n, true);
    // Hasta que vuelvan a conectarse, los invitados cuentan como desconectados; los que miraban vuelven a entrar.
    else if (n.role === 'teamHost') openHost({ ...n, players: n.players.map((p) => ({ ...p, away: true })), watchers: [] });
    else openHost({ ...n, watchers: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Anfitrión ---

  /** Todos los que están en la sala (invitados y los que miran), para reenviarles las reacciones. */
  function roomTokens(x: HostNet): string[] {
    const players = x.role === 'host' ? (x.guestToken && !x.away ? [x.guestToken] : []) : x.players.filter((p) => !p.away).map((p) => p.token);
    return [...players, ...(x.watchers ?? []).map((w) => w.token)];
  }

  /** Los nombres de los que juegan (para que el que mira no se llame igual). */
  function roomNames(x: HostNet): string[] {
    if (x.role === 'host') return [x.config.playerNames[HOST], ...(x.guestName ? [x.guestName] : [])];
    return [x.config.names[ME], ...x.players.map((p) => p.name)];
  }

  function openHost(n: HostNet) {
    setNet(n);
    const tokens = n.role === 'host' ? (n.guestToken ? [n.guestToken] : []) : n.players.map((p) => p.token);
    hostRef.current = new HostSession(
      {
        onOpen: (code) => updateNet((x) => (x.role === 'host' || x.role === 'teamHost' ? { ...x, code } : x)),
        onHint: setHint,
        onGuest: (name, token) => {
          const x = netRef.current;
          if (x?.role === 'teamHost') return teamGuest(x, name, token);
          if (x?.role !== 'host') return false;
          const g = gameRef.current;
          // Si se llaman igual, se los distingue.
          const guestName = g ? g.config.playerNames[GUEST] : name === x.config.playerNames[HOST] ? `${name} (2)` : name;
          setNet({ ...x, guestName, guestToken: token, away: false });
          if (!g) commit(createGame({ ...x.config, playerNames: [x.config.playerNames[HOST], guestName] }));
          // Volvió: no cambió nada, así que hay que mandarle el estado.
          else hostRef.current?.sendState(token, redact(g, GUEST), readyRef.current, GUEST);
          return true;
        },
        onGuestAway: (token) => {
          updateNet((x) =>
            x.role === 'host'
              ? { ...x, away: true }
              : x.role === 'teamHost'
                ? { ...x, players: x.players.map((p) => (p.token === token ? { ...p, away: true } : p)) }
                : x,
          );
          markTeamReady(null);
        },
        onAction: (a, token) => {
          const x = netRef.current;
          if (x?.role === 'teamHost') {
            const p = x.players.find((q) => q.token === token);
            if (!p) return;
            if (a.type === 'nextHand') return markTeamReady(p.seat);
            const t = teamRef.current;
            if (!t) return;
            try {
              const next = teamApply(t, p.seat, a);
              playTeamEvents(t, next, p.seat, m.mySeatNow());
              commitTeam(next);
            } catch (e) {
              hostRef.current?.sendError(token, e instanceof IllegalAction ? e.message : 'Jugada inválida');
            }
            return;
          }
          const g = gameRef.current;
          if (!g) return;
          if (a.type === 'nextHand') return markReady(GUEST);
          try {
            if (a.type === 'sena' || a.type === 'ask' || a.type === 'tell' || a.type === 'mazoNo') throw new IllegalAction('Eso es solo para equipos');
            const next = applyAction(g, GUEST, a);
            playEvents(g, next, GUEST, HOST);
            commit(next);
          } catch (e) {
            hostRef.current?.sendError(token, e instanceof IllegalAction ? e.message : 'Jugada inválida');
          }
        },
        onReady: (token) => {
          const x = netRef.current;
          if (x?.role === 'teamHost') {
            const p = x.players.find((q) => q.token === token);
            if (p) markTeamReady(p.seat);
          } else markReady(GUEST);
        },
        onReact: (r, token) => {
          const x = netRef.current;
          if (x?.role !== 'host' && x?.role !== 'teamHost') return;
          const now = Date.now();
          if (now - (lastReact.current.get(token) ?? 0) < REACT_GAP_NET_MS) return;
          const w = (x.watchers ?? []).findIndex((q) => q.token === token);
          let seat: number;
          if (w >= 0) {
            // Los que miran mandan solo emojis.
            if (REACTIONS[r].kind !== 'emoji') return;
            seat = WATCH_SEAT0 + w;
          } else if (x.role === 'teamHost') {
            const p = x.players.find((q) => q.token === token);
            if (!p) return;
            seat = p.seat;
          } else seat = GUEST;
          lastReact.current.set(token, now);
          // La ven todos (las señas, en cambio, quedan en cada equipo).
          for (const t of roomTokens(x)) if (t !== token) hostRef.current?.sendReact(t, seat, r);
          reactSink.current?.(seat, r);
        },
        onWatcher: (name, token) => {
          const x = netRef.current;
          if ((x?.role !== 'host' && x?.role !== 'teamHost') || x.noWatch) return 'nowatch';
          const list = x.watchers ?? [];
          if (list.some((w) => w.token === token)) return 'ok';
          if (list.length >= MAX_WATCHERS) return 'full';
          const taken = new Set([...list.map((w) => w.name), ...roomNames(x)]);
          let unique = name.trim() || 'Alguien';
          for (let i = 2; taken.has(unique); i++) unique = `${name} (${i})`;
          setNet({ ...x, watchers: [...list, { token, name: unique }] });
          return 'ok';
        },
        onWatcherLeft: (token) => updateNet((x) => (x.role === 'host' || x.role === 'teamHost' ? { ...x, watchers: (x.watchers ?? []).filter((w) => w.token !== token) } : x)),
        onBye: (token) => {
          const x = netRef.current;
          if (x?.role === 'teamHost') return teamGuestLeft(x, token);
          leave(`${(x?.role === 'host' && x.guestName) || 'El otro jugador'} se fue de la sala`);
        },
        onFail: (msg) => leave(msg),
        onVersionClash: (name, theirs) => {
          const clash = versionClash(theirs, 'host', name);
          setError(clash.text);
          if (clash.newer) onOutdated();
        },
      },
      { code: n.code ?? undefined, tokens, maxGuests: n.role === 'host' ? 1 : n.config.size * 2 - 1 },
    );
  }

  /** Entra (o vuelve) alguien a una sala de equipos. */
  function teamGuest(x: TeamHostNet, name: string, token: string): boolean {
    const known = x.players.find((p) => p.token === token);
    if (known) {
      setNet({ ...x, players: x.players.map((p) => (p === known ? { ...p, away: false } : p)) });
      return true;
    }
    // Empezada la partida no entra nadie nuevo.
    if (teamRef.current) return false;
    const n = x.config.size * 2;
    const taken = new Set([ME, ...x.players.map((p) => p.seat)]);
    const seat = Array.from({ length: n }, (_, q) => q).find((q) => !taken.has(q));
    if (seat === undefined) return false;
    const names = new Set([x.config.names[ME], ...x.players.map((p) => p.name)]);
    let unique = name;
    for (let i = 2; names.has(unique); i++) unique = `${name} (${i})`;
    setNet({ ...x, players: [...x.players, { token, name: unique, seat, away: false }] });
    return true;
  }

  /** Se fue un invitado: antes de empezar libera el lugar; en la partida, sigue la compu en su lugar. */
  function teamGuestLeft(x: TeamHostNet, token: string) {
    const p = x.players.find((q) => q.token === token);
    if (!p) return;
    setNet({ ...x, players: x.players.filter((q) => q !== p) });
    const t = teamRef.current;
    if (!t) return;
    const next = structuredClone(t);
    next.config.ai[p.seat] = 'calculadora';
    next.log.push(`${p.name} se fue: juega la compu`);
    commitTeam(next);
    setError(`${p.name} se fue: ahora juega la compu en su lugar`);
    markTeamReady(null);
  }

  /** Antes de empezar, el anfitrión pasa a un invitado al otro equipo. */
  function swapTeam(token: string) {
    const x = netRef.current;
    if (x?.role !== 'teamHost' || teamRef.current) return;
    const p = x.players.find((q) => q.token === token);
    if (!p) return;
    const n = x.config.size * 2;
    const other = Array.from({ length: n }, (_, q) => q).filter((q) => teamOf(q) !== teamOf(p.seat));
    const free = other.find((q) => q !== ME && !x.players.some((o) => o.seat === q));
    if (free !== undefined) {
      setNet({ ...x, players: x.players.map((o) => (o === p ? { ...o, seat: free } : o)) });
      return;
    }
    // El otro equipo está lleno de personas: cambia de lugar con una.
    const mate = x.players.find((o) => other.includes(o.seat));
    if (!mate) return;
    setNet({
      ...x,
      players: x.players.map((o) => (o === p ? { ...o, seat: mate.seat } : o === mate ? { ...o, seat: p.seat } : o)),
    });
  }

  /** El anfitrión arranca la partida de equipos: la compu juega donde no hay nadie. */
  function startNetTeam() {
    const x = netRef.current;
    if (x?.role !== 'teamHost') return;
    const n = x.config.size * 2;
    const style: AiStyle = x.config.ai.find((a): a is AiStyle => a !== null) ?? 'calculadora';
    let partner = 0;
    let rival = 0;
    const humans = seatNames(x);
    const config: TeamConfig = {
      ...x.config,
      names: humans.map((h, q) => h ?? (teamOf(q) === teamOf(ME) ? AI_PARTNER_NAMES[partner++] : AI_RIVAL_NAMES[rival++])),
      ai: humans.map((h) => (h === null ? style : null)),
    };
    setNet({ ...x, config });
    setReady(Array(n).fill(false));
    commitTeam(createTeamGame(config));
  }

  /** Con los dos listos se pasa a la siguiente mano (o arranca la revancha). */
  function markReady(p: PlayerId) {
    const g = gameRef.current;
    if (!g || g.hand.phase !== 'over') return;
    const r: Ready = [...readyRef.current];
    r[p] = true;
    if (!(r[0] && r[1])) return setReady(r);
    setReady([false, false]);
    if (g.winner !== null) {
      commit(createGame(g.config));
    } else {
      const next = applyAction(g, HOST, { type: 'nextHand' });
      playEvents(g, next, HOST, HOST);
      commit(next);
    }
  }

  /**
   * Equipos en red: cuando tocaron todas las personas (las desconectadas no frenan), sigue la partida. Sin asiento,
   * solo vuelve a mirar (se fue o se cortó alguien).
   */
  function markTeamReady(seat: Seat | null) {
    const t = teamRef.current;
    const x = netRef.current;
    if (!t || x?.role !== 'teamHost') return;
    if (!(t.hand.phase === 'over' || t.hand.phase === 'duelOver')) return;
    const n = t.config.size * 2;
    const r: Ready = Array.from({ length: n }, (_, q) => !!readyRef.current[q]);
    if (seat !== null) r[seat] = true;
    else if (!r.some((v, q) => v && t.config.ai[q] === null)) return;
    const waiting = t.config.ai.some((a, q) => a === null && !r[q] && !x.players.some((p) => p.seat === q && p.away));
    if (waiting) return setReady(r);
    setReady(Array(n).fill(false));
    if (t.winner !== null) {
      commitTeam(createTeamGame(t.config));
    } else {
      const next = teamApply(t, seat ?? ME, { type: 'nextHand' });
      playTeamEvents(t, next, seat ?? ME, m.mySeatNow());
      commitTeam(next);
    }
  }

  function hostRoom(config: GameConfig, reto?: RetoLink) {
    m.rememberConfig(config);
    m.setHistory([]);
    commit(null);
    commitTeam(null);
    setReady([false, false]);
    openHost({ role: 'host', code: null, config, guestName: null, guestToken: null, away: false, ...(reto ? { reto } : {}) });
  }

  function hostTeamRoom(config: TeamConfig) {
    m.rememberTeam(config);
    commit(null);
    commitTeam(null);
    setReady([]);
    openHost({ role: 'teamHost', code: null, config, players: [] });
  }

  // --- Invitado ---

  function openGuest(n: GuestNet | WatchNet, resuming: boolean) {
    setNet(n);
    const watch = n.role === 'watch';
    guestRef.current = new GuestSession(
      {
        onState: (state, r, seat, away, watchers) => {
          pendingRef.current = false;
          setLobbyInfo(null);
          setAwaySeats(away);
          setWatchersSeen(watchers);
          // El que mira ve la mesa desde el lugar del que creó la sala.
          const view = watch ? 0 : seat;
          if (isTeamState(state)) {
            updateNet((x) => (x.role === 'guest' ? { ...x, seat } : x));
            const prev = teamRef.current;
            if (prev) playTeamEvents(prev, state, teamActor(prev) ?? view, view);
            commitTeam(state);
          } else {
            const prev = gameRef.current;
            if (prev) playEvents(prev, state, actor(prev) ?? HOST, watch ? HOST : GUEST);
            commit(state);
          }
          setReady(r);
        },
        onLobby: (info) => {
          setLobbyInfo(info);
          setWatchersSeen(null);
          updateNet((x) => (x.role === 'guest' ? { ...x, seat: info.you } : x));
        },
        onStatus: (status) => updateNet((x) => (x.role === 'guest' || x.role === 'watch' ? { ...x, status } : x)),
        onHint: setHint,
        onError: (msg) => {
          pendingRef.current = false;
          setError(msg);
        },
        onFail: (msg) => leave(msg),
        onOutdated,
        onReact: (seat, r) => reactSink.current?.(seat, r),
        onBye: () => {
          if (watch) return leave('Terminó la partida que mirabas (o ya no deja mirar).');
          const host = gameRef.current?.config.playerNames[HOST] ?? teamRef.current?.config.names[0];
          leave(`${host ?? 'El que creó la sala'} cerró la sala`);
        },
      },
      n.code,
      n.name,
      n.token,
      resuming,
      watch,
    );
  }

  /** Entrar a mirar una partida de otros (con el código de la sala o desde la lista de amigos). */
  function watchRoom(code: string, name: string) {
    setInvite(null);
    m.setHistory([]);
    commit(null);
    commitTeam(null);
    setLobbyInfo(null);
    setWatchersSeen(null);
    setReady([false, false]);
    pendingRef.current = false;
    openGuest({ role: 'watch', code, name, token: newToken(), status: 'connecting' }, false);
  }

  /** El que creó la sala: dejar mirar o no (si no, saca a los que estaban mirando). */
  function setWatchAllowed(allowed: boolean) {
    const x = netRef.current;
    if (x?.role !== 'host' && x?.role !== 'teamHost') return;
    if (!allowed) for (const w of x.watchers ?? []) hostRef.current?.forget(w.token);
    setNet({ ...x, noWatch: !allowed, watchers: allowed ? (x.watchers ?? []) : [] });
  }

  function joinRoom(code: string, name: string, reto?: RetoLink) {
    setInvite(null);
    m.setHistory([]);
    commit(null);
    commitTeam(null);
    setLobbyInfo(null);
    setReady([false, false]);
    pendingRef.current = false;
    openGuest({ role: 'guest', code, name, token: newToken(), status: 'connecting', seat: null, ...(reto ? { reto } : {}) }, false);
  }

  /**
   * Invitado: manda una jugada (o "listo" para la siguiente mano) al anfitrión. talk: señas y preguntas de tantos,
   * que no son jugadas: no esperan respuesta ni frenan la próxima.
   */
  function guestSend(a: Action | TeamAction, seat: number, talk = false) {
    if (pendingRef.current && !talk) return;
    const guest = guestRef.current;
    const sent = a.type === 'nextHand' ? guest?.sendReady() : guest?.sendAction(a);
    if (!sent) return setError('Sin conexión: esperá a que se reconecte');
    if (a.type === 'nextHand') {
      const r: Ready = [...readyRef.current];
      r[seat] = true;
      setReady(r);
    } else if (!talk) pendingRef.current = true;
  }

  /** Manda tu reacción a los demás de la sala. */
  function sendReact(r: ReactionId): boolean {
    const x = netRef.current;
    if (!x) return false;
    if (x.role === 'guest' || x.role === 'watch') return !!guestRef.current?.sendReact(r);
    const host = hostRef.current;
    if (!host) return false;
    for (const t of roomTokens(x)) host.sendReact(t, x.role === 'host' ? HOST : ME, r);
    return true;
  }

  /** Sale de la sala (avisándoles a los demás). */
  function leave(message?: string) {
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    pendingRef.current = false;
    const wasNet = !!netRef.current;
    setNet(null);
    setReady([false, false]);
    setLobbyInfo(null);
    setAwaySeats([]);
    setWatchersSeen(null);
    setHint(null);
    commit(null);
    if (wasNet) commitTeam(null);
    if (message) setError(message);
  }

  // --- Lo que se muestra ---

  const lobby: LobbyView | null = invite
    ? { kind: 'invited', code: invite }
    : net && !game && !team
      ? net.role === 'host'
        ? {
            kind: 'hosting',
            code: net.code,
            summary: configLabel(net.config),
            reto: net.reto?.name,
            retoSent: !!net.reto?.id,
            watch: watchInfo(net),
          }
        : net.role === 'teamHost'
          ? {
              kind: 'teamHosting',
              code: net.code,
              summary: teamConfigLabel(net.config),
              seats: seatNames(net),
              tokens: seatNames(net).map((_, q) => net.players.find((p) => p.seat === q)?.token ?? null),
              watch: watchInfo(net),
            }
          : net.role === 'watch'
            ? { kind: 'watching', code: net.code, ...(lobbyInfo ? { summary: lobbyInfo.summary, seats: lobbyInfo.seats } : {}) }
            : lobbyInfo
              ? { kind: 'teamJoined', code: net.code, ...lobbyInfo }
              : { kind: 'joining', code: net.code }
      : null;

  /** Quiénes miran: el anfitrión lo sabe; los demás, por lo que les manda (null = no deja mirar). */
  const watchers: string[] | null = !net
    ? null
    : net.role === 'host' || net.role === 'teamHost'
      ? net.noWatch
        ? null
        : (net.watchers ?? []).map((w) => w.name)
      : watchersSeen;

  const awayNames = (() => {
    if (!net || !team) return [];
    if (net.role === 'teamHost') return net.players.filter((p) => p.away).map((p) => p.name);
    if (net.role === 'guest' || net.role === 'watch') return awaySeats.filter((q) => q !== m.mySeat || net.role === 'watch').map((q) => team.config.names[q]);
    return [];
  })();

  /** Aviso de conexión cortada. */
  const disconnected = net
    ? (net.role === 'guest' || net.role === 'watch') && (game || team || lobbyInfo) && net.status !== 'connected'
      ? net.role === 'guest' && game
        ? // Con el nombre del otro, como le aparece a él (18/12/2026: en la PC "nunca apareció que el rival se había desconectado").
          `Se cortó la conexión con ${game.config.playerNames[HOST]}. Reconectando…`
        : 'Reconectando con la sala…'
      : net.role === 'host' && game && net.away
        ? `Se cortó la conexión con ${net.guestName ?? 'el otro jugador'}. Esperando que vuelva…`
        : awayNames.length > 0
          ? `Se cortó la conexión con ${awayNames.join(' y ')}. Esperando que vuelva…`
          : null
    : null;

  return {
    hint: net ? hint : null,
    invite,
    setInvite,
    lobbyInfo,
    lobby,
    disconnected,
    hostRoom,
    hostTeamRoom,
    joinRoom,
    leave,
    swapTeam,
    startNetTeam,
    markReady,
    markTeamReady,
    guestSend,
    sendReact,
    reactSink,
    watchRoom,
    setWatchAllowed,
    watchers,
  };
}

export type NetApi = ReturnType<typeof useNet>;

function watchInfo(x: HostNet) {
  return { allowed: !x.noWatch, names: (x.watchers ?? []).map((w) => w.name) };
}
