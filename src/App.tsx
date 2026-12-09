import { useEffect, useRef, useState } from 'react';
import {
  IllegalAction,
  actor,
  applyAction,
  createGame,
  createTeamGame,
  envidoOf,
  isNormal,
  isTeamState,
  pendingAsk,
  redactTeam,
  teamActor,
  teamActors,
  teamApply,
  teamOf,
  type Action,
  type AiStyle,
  type GameConfig,
  type GameState,
  type PlayerId,
  type Seat,
  type TeamAction,
  type TeamConfig,
  type TeamState,
} from './engine';
import { aiSenas } from './ai/team';
import type { Advice } from './ai/coach';
import { eventsBetween, teamEventsBetween } from './audio/events';
import { audio } from './audio/manager';
import { loadSound, saveSound, type SoundSettings } from './audio/settings';
import { GUEST, HOST, parseCode, redact, type LobbyInfo, type Ready } from './net/protocol';
import { GuestSession, HostSession, type GuestStatus } from './net/session';
import { CardStyleContext } from './ui/CardView';
import { GameMenu } from './ui/GameMenu';
import { CoachTip, GameView, configLabel } from './ui/GameView';
import { LessonView } from './ui/Lesson';
import { markDone, type LessonId } from './ui/lessons';
import { Lobby, type LobbyView } from './ui/Lobby';
import { loadPrefs, savePrefs, type UiPrefs } from './ui/prefs';
import { SettingsPanel } from './ui/SettingsPanel';
import { Rules } from './ui/Rules';
import { AI_PARTNER_NAMES, AI_RIVAL_NAMES, Home } from './ui/Home';
import { TeamView, teamConfigLabel } from './ui/TeamView';

const GAME_KEY = 'truco-libre/v1/game';
const CONFIG_KEY = 'truco-libre/v1/config';
/** Partida por equipos contra la compu (vos en el asiento 0) y sus opciones. */
const TEAM_KEY = 'truco-libre/v1/team';
const TEAM_CONFIG_KEY = 'truco-libre/v1/teamconfig';
/** En equipos, tu asiento (el anfitrión también es el 0). */
const ME: Seat = 0;
/** Partida en red en curso (para retomarla si se recarga la página). */
const NET_KEY = 'truco-libre/v1/net';
/** Pausa mínima antes de que juegue la computadora, para que se vea qué hizo. */
const AI_DELAY = 700;
/** Lecciones con mesa o preguntas (la partida guiada es una partida común con consejos). */
type LessonRun = Exclude<LessonId, 'partida'>;

/** Un worker de IA (Vite necesita ver el `new Worker(new URL(...))` tal cual). */
function newAiWorker(): Worker {
  return new Worker(new URL('./ai/worker.ts', import.meta.url), { type: 'module' });
}

/** Cuánto espera la compu que le contesten los tantos que preguntó. */
const ASK_WAIT = 8000;

/**
 * En equipos juegan muchas compus seguidas: si todas tardan lo mismo y poco, la ronda pasa volando. Cada una tarda un
 * rato al azar, como una persona: tirar una carta o cantar lleva más que contestar o decir los tantos.
 */
function teamPace(action: TeamAction | null, teamVoted: boolean): number {
  const [lo, hi] =
    action === null
      ? [AI_DELAY, AI_DELAY]
      : action.type === 'play' || action.type === 'complete'
        ? [1300, 2600]
        : // Cuando le cantan a un equipo contestan todos casi a la vez: después del primero, los demás enseguida.
          (action.type === 'quiero' || action.type === 'noQuiero') && teamVoted
          ? [300, 700]
          : action.type === 'quiero' || action.type === 'noQuiero' || action.type === 'declare' || action.type === 'sonBuenas'
            ? [900, 1700]
            : [1100, 2000];
  return lo + Math.random() * (hi - lo);
}

/** Lo que tarda una compu en contestar si tiene tantos (a veces enseguida, a veces se hace esperar). */
const tellPace = () => 900 + Math.random() * 1100;

/** Un invitado en una sala de equipos. */
interface TeamPlayer {
  token: string;
  name: string;
  seat: Seat;
  /** Se cortó la conexión. */
  away: boolean;
}

/**
 * Partida en red: el anfitrión corre el motor y los invitados mandan jugadas.
 * 1 contra 1: anfitrión = jugador 1, invitado = jugador 2. Equipos: anfitrión = asiento 0; la compu juega en los
 * lugares sin persona.
 */
type Net =
  | {
      role: 'host';
      code: string | null;
      config: GameConfig;
      guestName: string | null;
      guestToken: string | null;
      /** Se cortó la conexión con el invitado. */
      away: boolean;
    }
  | { role: 'teamHost'; code: string | null; config: TeamConfig; players: TeamPlayer[] }
  /** seat: tu lugar en una sala de equipos (null hasta saberlo o en 1 contra 1). */
  | { role: 'guest'; code: string; name: string; token: string; status: GuestStatus; seat: number | null };

interface SavedNet {
  net: Net;
  game: GameState | null;
  team?: TeamState | null;
  ready: Ready;
}

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Código de una invitación (?sala=XXXXX); se saca de la dirección para no reusarlo al recargar. */
function takeInvite(): string | null {
  const params = new URLSearchParams(location.search);
  const raw = params.get('sala');
  if (raw === null) return null;
  history.replaceState(null, '', location.pathname);
  return parseCode(raw);
}

/** Sala de equipos: quién está en cada lugar (null = la compu). */
function seatNames(n: Extract<Net, { role: 'teamHost' }>): (string | null)[] {
  const seats: (string | null)[] = Array(n.config.size * 2).fill(null);
  seats[ME] = n.config.names[ME];
  for (const p of n.players) seats[p.seat] = p.name;
  return seats;
}

const linkInvite = takeInvite();
// Una invitación a otra sala gana sobre la partida en red guardada; si es la misma sala, se retoma.
const savedAny = load<SavedNet>(NET_KEY);
const savedNet = savedAny && (!linkInvite || savedAny.net.code === linkInvite) ? savedAny : null;
const initialInvite = savedNet ? null : linkInvite;

export function App() {
  const [game, setGame] = useState<GameState | null>(() => (savedNet ? savedNet.game : load<GameState>(GAME_KEY)));
  const [history, setHistory] = useState<GameState[]>([]);
  const [lastConfig, setLastConfig] = useState<GameConfig | null>(() => load<GameConfig>(CONFIG_KEY));
  const [team, setTeamState] = useState<TeamState | null>(() => (savedNet ? (savedNet.team ?? null) : load<TeamState>(TEAM_KEY)));
  const [teamHistory, setTeamHistory] = useState<TeamState[]>([]);
  const [lastTeam, setLastTeam] = useState<TeamConfig | null>(() => load<TeamConfig>(TEAM_CONFIG_KEY));
  const [showRules, setShowRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [sound, setSound] = useState<SoundSettings>(loadSound);
  const [showSettings, setShowSettings] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);
  const [net, setNetState] = useState<Net | null>(() => savedNet?.net ?? null);
  const [ready, setReadyState] = useState<Ready>(() => savedNet?.ready ?? [false, false]);
  const [invite, setInvite] = useState<string | null>(initialInvite);
  /** Invitado en una sala de equipos que todavía no empezó. */
  const [lobbyInfo, setLobbyInfo] = useState<LobbyInfo | null>(null);
  /** Invitado: lugares de personas que se desconectaron (según el anfitrión). */
  const [awaySeats, setAwaySeats] = useState<number[]>([]);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const teamRequestRef = useRef(0);
  const [lesson, setLesson] = useState<LessonRun | null>(null);
  /** Consejo para tu jugada: undefined = pensándolo, null = no hay. */
  const [advice, setAdvice] = useState<Advice | null | undefined>(undefined);
  const coachRef = useRef<Worker | null>(null);
  const coachIdRef = useRef(0);

  // Copias sincrónicas del estado, para los mensajes que llegan por la red entre un render y otro.
  const gameRef = useRef(game);
  const teamRef = useRef(team);
  const netRef = useRef(net);
  const readyRef = useRef(ready);
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  /** El invitado mandó una jugada y espera la respuesta (evita mandar dos por un doble toque). */
  const pendingRef = useRef(false);

  function commit(next: GameState | null) {
    gameRef.current = next;
    setGame(next);
  }
  function commitTeam(next: TeamState | null) {
    teamRef.current = next;
    setTeamState(next);
  }
  function setNet(next: Net | null) {
    netRef.current = next;
    setNetState(next);
  }
  function updateNet(f: (n: Net) => Net) {
    if (netRef.current) setNet(f(netRef.current));
  }
  function setReady(next: Ready) {
    readyRef.current = next;
    setReadyState(next);
  }

  // Audio: se aplica cada vez que cambian los ajustes; arranca con el primer toque (regla de los navegadores).
  useEffect(() => {
    saveSound(sound);
    audio.apply(sound);
  }, [sound]);

  useEffect(() => savePrefs(prefs), [prefs]);

  // Los errores se borran solos.
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  useEffect(() => {
    const unlock = () => audio.unlock();
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const w = newAiWorker();
    workerRef.current = w;
    return () => {
      w.terminate();
      workerRef.current = null;
      coachRef.current?.terminate();
      coachRef.current = null;
    };
  }, []);

  // Consejos: en tu turno le pregunta a la IA qué haría y por qué (en un worker aparte, para no demorar a la compu).
  const coachOn = !!game && !net && !!game.config.ai && isNormal(game) && prefs.tips;
  const coachTurn = coachOn && game!.winner === null && actor(game!) !== null && actor(game!) !== game!.config.ai!.player;
  useEffect(() => {
    setAdvice(undefined);
    if (!coachTurn || !game) return;
    const w = (coachRef.current ??= newAiWorker());
    const id = ++coachIdRef.current;
    const onMessage = (e: MessageEvent<{ id: number; advice: Advice | null }>) => {
      if (e.data.id === id) setAdvice(e.data.advice);
    };
    w.addEventListener('message', onMessage);
    w.postMessage({ kind: 'coach', id, state: game, me: actor(game) });
    return () => w.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, coachTurn]);

  // La partida guiada cuenta como hecha al terminar una partida con consejos.
  useEffect(() => {
    if (coachOn && game!.winner !== null) markDone('partida');
  }, [coachOn, game]);

  // Lecciones: el botón "atrás" del celular sale de la lección.
  const inLesson = lesson !== null;
  useEffect(() => {
    if (!inLesson) return;
    const onPop = () => setLesson(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [inLesson]);

  // Turno de la computadora: le pide la jugada al worker y la aplica después de una pausa.
  useEffect(() => {
    const id = ++requestRef.current;
    setThinking(false);
    const ai = game?.config.ai;
    const w = workerRef.current;
    if (!game || !ai || !w || game.winner !== null || actor(game) !== ai.player) return;
    setThinking(true);
    const started = performance.now();
    let timer = 0;
    const onMessage = (e: MessageEvent<{ id: number; action: Action | null }>) => {
      if (e.data.id !== id) return;
      const wait = Math.max(0, AI_DELAY - (performance.now() - started));
      timer = window.setTimeout(() => {
        if (requestRef.current !== id) return;
        setThinking(false);
        if (e.data.action) dispatch(ai.player, e.data.action);
        else setError('La computadora no encontró jugada');
      }, wait);
    };
    w.addEventListener('message', onMessage);
    w.postMessage({ id, state: game, me: ai.player, style: ai.style });
    return () => {
      w.removeEventListener('message', onMessage);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  // Equipos: juegan los asientos de la compu (en red, solo en el anfitrión).
  useEffect(() => {
    const id = ++teamRequestRef.current;
    if (!team || netRef.current?.role === 'guest') return;
    // Cuando le cantan a un equipo contestan todos: la compu contesta por sus lugares sin esperar a las personas.
    const a = teamActors(team).find((q) => team.config.ai[q] !== null) ?? null;
    const w = workerRef.current;
    const style = a === null ? null : team.config.ai[a];
    if (a === null || !style || !w) return;
    setThinking(true);
    const started = performance.now();
    const teamVoted = team.hand.answers.some((x, q) => x !== null && teamOf(q) === teamOf(a));
    let timer = 0;
    const onMessage = (e: MessageEvent<{ id: number; action: TeamAction | null }>) => {
      if (e.data.id !== -id) return;
      const wait = Math.max(0, teamPace(e.data.action, teamVoted) - (performance.now() - started));
      timer = window.setTimeout(() => {
        if (teamRequestRef.current !== id) return;
        setThinking(false);
        if (e.data.action) dispatchTeam(a, e.data.action);
        else setError('La computadora no encontró jugada');
      }, wait);
    };
    w.addEventListener('message', onMessage);
    // Si preguntó los tantos, espera a que le contesten (un rato: si alguien no contesta, sigue sin saberlo).
    const asked = (team.hand.asks ?? []).find((x) => x.seat === a);
    const waiting = !!asked && asked.replies.some((r, q) => r === null && q !== a && teamOf(q) === teamOf(a));
    // Ids negativos: no se cruzan con los del 1 contra 1.
    const askTimer = window.setTimeout(() => w.postMessage({ id: -id, state: team, me: a, style }), waiting ? ASK_WAIT : 0);
    return () => {
      w.removeEventListener('message', onMessage);
      clearTimeout(askTimer);
      clearTimeout(timer);
      setThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  // Equipos: al empezar la mano, la compu les hace las señas a sus compañeros.
  useEffect(() => {
    if (!team || netRef.current?.role === 'guest') return;
    if (team.hand.kind === 'pica' || team.hand.phase === 'over' || team.winner !== null) return;
    const pending = team.config.ai.flatMap((style, q) =>
      style !== null && !team.hand.senas.some((x) => x.seat === q) && aiSenas(team, q).length > 0 ? [q] : [],
    );
    if (pending.length === 0) return;
    const timer = window.setTimeout(() => {
      let t = teamRef.current;
      if (!t || t.hand.number !== team.hand.number) return;
      for (const q of pending)
        for (const sign of aiSenas(t, q)) {
          try {
            t = teamApply(t, q, { type: 'sena', sign });
          } catch {
            // si ya no se puede (terminó la mano), no importa
          }
        }
      commitTeam(t);
    }, 500);
    return () => clearTimeout(timer);
  }, [team]);

  // Equipos: si un compañero pregunta si tienen tantos, la compu le contesta (la verdad).
  useEffect(() => {
    if (!team || netRef.current?.role === 'guest') return;
    const waiting = team.config.ai.some((style, q) => style !== null && pendingAsk(team, q));
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      let t = teamRef.current;
      if (!t || t.hand.number !== team.hand.number) return;
      t.config.ai.forEach((style, q) => {
        while (style !== null && t && pendingAsk(t, q)) t = teamApply(t, q, { type: 'tell', points: envidoOf(t.hand.dealt[q]) });
      });
      commitTeam(t);
    }, tellPace());
    return () => clearTimeout(timer);
  }, [team]);

  /** El jugador de este dispositivo en 1 contra 1, si hay uno solo. */
  const me: PlayerId | null = net
    ? net.role === 'guest'
      ? GUEST
      : HOST
    : game?.config.ai
      ? ((1 - game.config.ai.player) as PlayerId)
      : null;
  const isHuman = (p: PlayerId) => (net ? p === me : !game?.config.ai || game.config.ai.player !== p);
  /** Tu lugar en equipos. */
  const mySeat: Seat = net?.role === 'guest' ? (net.seat ?? 0) : ME;

  // Guardado: la partida local y la de red van separadas.
  useEffect(() => {
    if (net) {
      // El invitado se guarda recién cuando entró (si el código estaba mal, no hay nada que retomar).
      if (net.role !== 'guest' || game || team || lobbyInfo)
        localStorage.setItem(NET_KEY, JSON.stringify({ net, game, team, ready } satisfies SavedNet));
      return;
    }
    localStorage.removeItem(NET_KEY);
    if (game) localStorage.setItem(GAME_KEY, JSON.stringify(game));
    else localStorage.removeItem(GAME_KEY);
    if (team) localStorage.setItem(TEAM_KEY, JSON.stringify(team));
    else localStorage.removeItem(TEAM_KEY);
  }, [game, team, net, ready, lobbyInfo]);

  // El anfitrión le manda a cada invitado todo lo que cambia (solo lo que puede ver).
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !net) return;
    if (net.role === 'host' && game && net.guestToken) host.sendState(net.guestToken, redact(game, GUEST), ready, GUEST);
    if (net.role === 'teamHost') {
      if (team) {
        const away = net.players.filter((p) => p.away).map((p) => p.seat);
        for (const p of net.players) if (!p.away) host.sendState(p.token, redactTeam(team, p.seat), ready, p.seat, away);
      } else {
        const seats = seatNames(net);
        const summary = teamConfigLabel(net.config);
        for (const p of net.players) if (!p.away) host.sendLobby(p.token, { seats, you: p.seat, summary });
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
    if (n.role === 'guest') openGuest(n, true);
    // Hasta que vuelvan a conectarse, los invitados cuentan como desconectados.
    else if (n.role === 'teamHost') openHost({ ...n, players: n.players.map((p) => ({ ...p, away: true })) });
    else openHost(n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function playEvents(prev: GameState, next: GameState, p: PlayerId) {
    const local = me;
    audio.play(eventsBetween(prev, next, p), (q) => (local === null ? true : q === local));
  }

  function playTeamEvents(prev: TeamState, next: TeamState, seat: Seat) {
    const us = teamOf(mySeatNow());
    audio.play(teamEventsBetween(prev, next, seat), (t) => t === us);
  }

  function mySeatNow(): Seat {
    const n = netRef.current;
    return n?.role === 'guest' ? (n.seat ?? 0) : ME;
  }

  // --- Red: anfitrión ---

  function openHost(n: Extract<Net, { role: 'host' | 'teamHost' }>) {
    setNet(n);
    const tokens = n.role === 'host' ? (n.guestToken ? [n.guestToken] : []) : n.players.map((p) => p.token);
    hostRef.current = new HostSession(
      {
        onOpen: (code) => updateNet((x) => (x.role !== 'guest' ? { ...x, code } : x)),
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
              playTeamEvents(t, next, p.seat);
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
            if (a.type === 'sena' || a.type === 'ask' || a.type === 'tell') throw new IllegalAction('Eso es solo para equipos');
            const next = applyAction(g, GUEST, a);
            audio.play(eventsBetween(g, next, GUEST), (q) => q === HOST);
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
        onBye: (token) => {
          const x = netRef.current;
          if (x?.role === 'teamHost') return teamGuestLeft(x, token);
          leave(`${(x?.role === 'host' && x.guestName) || 'El otro jugador'} se fue de la sala`);
        },
        onFail: (msg) => leave(msg),
      },
      { code: n.code ?? undefined, tokens, maxGuests: n.role === 'host' ? 1 : n.config.size * 2 - 1 },
    );
  }

  /** Entra (o vuelve) alguien a una sala de equipos. */
  function teamGuest(x: Extract<Net, { role: 'teamHost' }>, name: string, token: string): boolean {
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
  function teamGuestLeft(x: Extract<Net, { role: 'teamHost' }>, token: string) {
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
      audio.play(eventsBetween(g, next, HOST), (q) => q === HOST);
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
    const waiting = t.config.ai.some(
      (a, q) => a === null && !r[q] && !x.players.some((p) => p.seat === q && p.away),
    );
    if (waiting) return setReady(r);
    setReady(Array(n).fill(false));
    if (t.winner !== null) {
      commitTeam(createTeamGame(t.config));
    } else {
      const next = teamApply(t, seat ?? ME, { type: 'nextHand' });
      playTeamEvents(t, next, seat ?? ME);
      commitTeam(next);
    }
  }

  function hostRoom(config: GameConfig) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    setLastConfig(config);
    setHistory([]);
    commit(null);
    commitTeam(null);
    setReady([false, false]);
    openHost({ role: 'host', code: null, config, guestName: null, guestToken: null, away: false });
  }

  function hostTeamRoom(config: TeamConfig) {
    localStorage.setItem(TEAM_CONFIG_KEY, JSON.stringify(config));
    setLastTeam(config);
    setTeamHistory([]);
    commit(null);
    commitTeam(null);
    setReady([]);
    openHost({ role: 'teamHost', code: null, config, players: [] });
  }

  // --- Red: invitado ---

  function openGuest(n: Extract<Net, { role: 'guest' }>, resuming: boolean) {
    setNet(n);
    guestRef.current = new GuestSession(
      {
        onState: (state, r, seat, away) => {
          pendingRef.current = false;
          setLobbyInfo(null);
          setAwaySeats(away);
          if (isTeamState(state)) {
            updateNet((x) => (x.role === 'guest' ? { ...x, seat } : x));
            const prev = teamRef.current;
            if (prev) audio.play(teamEventsBetween(prev, state, teamActor(prev) ?? seat), (t) => t === teamOf(seat));
            commitTeam(state);
          } else {
            const prev = gameRef.current;
            if (prev) audio.play(eventsBetween(prev, state, actor(prev) ?? HOST), (q) => q === GUEST);
            commit(state);
          }
          setReady(r);
        },
        onLobby: (info) => {
          setLobbyInfo(info);
          updateNet((x) => (x.role === 'guest' ? { ...x, seat: info.you } : x));
        },
        onStatus: (status) => updateNet((x) => (x.role === 'guest' ? { ...x, status } : x)),
        onError: (msg) => {
          pendingRef.current = false;
          setError(msg);
        },
        onFail: (msg) => leave(msg),
        onBye: () => {
          const host = gameRef.current?.config.playerNames[HOST] ?? teamRef.current?.config.names[0];
          leave(`${host ?? 'El que creó la sala'} cerró la sala`);
        },
      },
      n.code,
      n.name,
      n.token,
      resuming,
    );
  }

  function joinRoom(code: string, name: string) {
    setInvite(null);
    setHistory([]);
    setTeamHistory([]);
    commit(null);
    commitTeam(null);
    setLobbyInfo(null);
    setReady([false, false]);
    pendingRef.current = false;
    openGuest({ role: 'guest', code, name, token: newToken(), status: 'connecting', seat: null }, false);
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
    commit(null);
    if (wasNet) commitTeam(null);
    if (message) setError(message);
  }

  // --- Jugadas ---

  function start(config: GameConfig) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    localStorage.removeItem(TEAM_CONFIG_KEY);
    setLastConfig(config);
    setLastTeam(null);
    setHistory([]);
    commitTeam(null);
    commit(createGame(config));
  }

  function openLesson(id: LessonId) {
    if (id === 'partida') {
      if (window.history.state?.trucoLesson) window.history.replaceState(null, '');
      setLesson(null);
      return startGuided();
    }
    if (lesson) window.history.replaceState({ trucoLesson: id }, '');
    else window.history.pushState({ trucoLesson: id }, '');
    setLesson(id);
  }

  function closeLesson() {
    if (window.history.state?.trucoLesson) window.history.back();
    else setLesson(null);
  }

  /** Partida guiada: contra la compu calculadora, truco normal a 15 sin flor, con los consejos prendidos. */
  function startGuided() {
    setPrefs((p) => ({ ...p, tips: true }));
    start({
      mode: 'normal',
      flor: false,
      playerNames: [prefs.name.trim() || 'Jugador 1', 'Computadora'],
      ai: { player: 1, style: 'calculadora' },
      budget: null,
      persistentDeck: false,
      target: 15,
      exact: false,
    });
  }

  function startTeam(config: TeamConfig) {
    localStorage.setItem(TEAM_CONFIG_KEY, JSON.stringify(config));
    setLastTeam(config);
    setTeamHistory([]);
    commit(null);
    commitTeam(createTeamGame(config));
  }

  function dispatch(p: PlayerId, a: Action) {
    const n = netRef.current;
    if (n?.role === 'guest') {
      if (pendingRef.current) return;
      const guest = guestRef.current;
      const sent = a.type === 'nextHand' ? guest?.sendReady() : guest?.sendAction(a);
      if (!sent) return setError('Sin conexión: esperá a que se reconecte');
      if (a.type === 'nextHand') {
        const r: Ready = [...readyRef.current];
        r[GUEST] = true;
        setReady(r);
      } else pendingRef.current = true;
      return;
    }
    if (n?.role === 'host' && a.type === 'nextHand') return markReady(HOST);

    const g = gameRef.current;
    if (!g) return;
    try {
      const next = applyAction(g, p, a);
      playEvents(g, next, p);
      if (!n) setHistory((h) => [...h.slice(-100), g]);
      commit(next);
      setError(null);
    } catch (e) {
      if (e instanceof IllegalAction) setError(e.message);
      else throw e;
    }
  }

  function dispatchTeam(seat: Seat, a: TeamAction) {
    const n = netRef.current;
    if (n?.role === 'guest') {
      // Señas y preguntas de tantos no son jugadas: no esperan respuesta ni frenan la próxima.
      const talk = a.type === 'sena' || a.type === 'ask' || a.type === 'tell';
      if (pendingRef.current && !talk) return;
      const guest = guestRef.current;
      const sent = a.type === 'nextHand' ? guest?.sendReady() : guest?.sendAction(a);
      if (!sent) return setError('Sin conexión: esperá a que se reconecte');
      if (a.type === 'nextHand') {
        const r: Ready = [...readyRef.current];
        r[seat] = true;
        setReady(r);
      } else if (!talk) pendingRef.current = true;
      return;
    }
    if (n?.role === 'teamHost' && a.type === 'nextHand') return markTeamReady(seat);

    const t = teamRef.current;
    if (!t) return;
    try {
      const next = teamApply(t, seat, a);
      playTeamEvents(t, next, seat);
      if (!n) setTeamHistory((h) => [...h.slice(-150), t]);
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
    setHistory(rest);
    commit(prev);
  }

  function undoTeam() {
    // Vuelve hasta la última decisión tuya.
    const rest = [...teamHistory];
    let prev = rest.pop();
    while (prev && !teamActors(prev).includes(ME) && rest.length > 0) prev = rest.pop();
    if (!prev) return;
    setTeamHistory(rest);
    commitTeam(prev);
  }

  function newGame() {
    if (net) {
      if (confirm('¿Salir de la sala? La partida se termina para todos.')) leave();
      return;
    }
    const playing = (game && game.winner === null) || (team && team.winner === null);
    if (playing && !confirm('¿Abandonar la partida actual?')) return;
    commit(null);
    commitTeam(null);
    setHistory([]);
    setTeamHistory([]);
  }

  const lobby: LobbyView | null = invite
    ? { kind: 'invited', code: invite }
    : net && !game && !team
      ? net.role === 'host'
        ? { kind: 'hosting', code: net.code, summary: configLabel(net.config) }
        : net.role === 'teamHost'
          ? {
              kind: 'teamHosting',
              code: net.code,
              summary: teamConfigLabel(net.config),
              seats: seatNames(net),
              tokens: seatNames(net).map((_, q) => net.players.find((p) => p.seat === q)?.token ?? null),
            }
          : lobbyInfo
            ? { kind: 'teamJoined', code: net.code, ...lobbyInfo }
            : { kind: 'joining', code: net.code }
      : null;

  const awayNames = (() => {
    if (!net || !team) return [];
    if (net.role === 'teamHost') return net.players.filter((p) => p.away).map((p) => p.name);
    if (net.role === 'guest') return awaySeats.filter((q) => q !== mySeat).map((q) => team.config.names[q]);
    return [];
  })();

  const disconnected = net
    ? net.role === 'guest' && (game || team || lobbyInfo) && net.status !== 'connected'
      ? 'Reconectando con la sala…'
      : net.role === 'host' && game && net.away
        ? `Se cortó la conexión con ${net.guestName ?? 'el otro jugador'}. Esperando que vuelva…`
        : awayNames.length > 0
          ? `Se cortó la conexión con ${awayNames.join(' y ')}. Esperando que vuelva…`
          : null
    : null;

  const inGame = ((!!game || !!team) && !lobby) || inLesson;
  const current = team ?? game;

  return (
    <CardStyleContext.Provider value={prefs.cardStyle}>
      <div className={`app ${inGame ? 'in-game' : ''}`}>
        {!inGame && (
          <header className="topbar">
            <h1>Truco Libre</h1>
            <div className="topbar-actions">
              <button
                type="button"
                onClick={() => setSound({ ...sound, muted: !sound.muted })}
                title={sound.muted ? 'Activar sonido' : 'Silenciar'}
                aria-label={sound.muted ? 'Activar sonido' : 'Silenciar'}
              >
                {sound.muted ? '🔇' : '🔊'}
              </button>
              <button type="button" onClick={() => setShowSettings(true)} title="Ajustes" aria-label="Ajustes">
                ⚙<span className="label-long"> Ajustes</span>
              </button>
            </div>
          </header>
        )}

        {error && (
          <div className="error" role="alert" onClick={() => setError(null)}>
            {error}
          </div>
        )}

        {disconnected && (
          <div className="net-banner" role="status">
            {disconnected}
          </div>
        )}

        {lobby ? (
          <Lobby
            view={lobby}
            defaultName={prefs.name.trim() || 'Jugador 2'}
            onJoin={(name) => invite && joinRoom(invite, name)}
            onCancel={() => (invite ? setInvite(null) : leave())}
            onStart={startNetTeam}
            onSwap={swapTeam}
          />
        ) : team ? (
          <TeamView
            s={team}
            me={mySeat}
            dispatch={dispatchTeam}
            isHuman={(q) => team.config.ai[q] === null}
            prefs={prefs}
            onPrefs={setPrefs}
            onMenu={() => setShowMenu(true)}
            onUndo={net ? null : undoTeam}
            canUndo={teamHistory.length > 0}
            ready={net ? ready : null}
            onRematch={() => (net ? dispatchTeam(mySeat, { type: 'nextHand' }) : startTeam(team.config))}
            onSetup={() => (net ? leave() : commitTeam(null))}
          />
        ) : game ? (
          <GameView
            s={game}
            dispatch={dispatch}
            isHuman={isHuman}
            thinking={thinking}
            prefs={prefs}
            onPrefs={setPrefs}
            me={me}
            ready={net ? ready : null}
            onMenu={() => setShowMenu(true)}
            onUndo={net ? null : undo}
            canUndo={history.length > 0}
            onRematch={() => (net ? dispatch(me ?? HOST, { type: 'nextHand' }) : start(game.config))}
            onSetup={() => (net ? leave() : commit(null))}
            coach={coachTurn ? <CoachTip advice={advice} onOff={() => setPrefs({ ...prefs, tips: false })} /> : undefined}
            hint={coachTurn ? (advice?.action ?? null) : null}
          />
        ) : lesson ? (
          <LessonView key={lesson} id={lesson} prefs={prefs} onPrefs={setPrefs} onNext={openLesson} onExit={closeLesson} />
        ) : (
          <Home
            lastConfig={lastConfig}
            lastTeam={lastTeam}
            prefs={prefs}
            onPrefs={setPrefs}
            onStart={start}
            onStartTeam={startTeam}
            onHost={hostRoom}
            onHostTeam={hostTeamRoom}
            onJoin={joinRoom}
            onRules={() => setShowRules(true)}
            onLesson={openLesson}
          />
        )}

        {showMenu && current && (
          <GameMenu
            title={team ? teamConfigLabel(team.config) : configLabel(game!.config)}
            subtitle={`Mano ${current.hand.number}${net?.code ? ` · Sala ${net.code}` : ''}`}
            muted={sound.muted}
            net={!!net}
            onSound={() => setSound({ ...sound, muted: !sound.muted })}
            onLog={() => setShowLog(true)}
            onSettings={() => setShowSettings(true)}
            onRules={() => setShowRules(true)}
            onLeave={newGame}
            onClose={() => setShowMenu(false)}
          />
        )}
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        {showSettings && (
          <SettingsPanel
            value={sound}
            onChange={setSound}
            prefs={prefs}
            onPrefs={setPrefs}
            onClose={() => setShowSettings(false)}
          />
        )}
        {showLog && current && (
          <div className="modal" role="dialog" aria-modal="true" onClick={() => setShowLog(false)}>
            <div className="modal-body log-modal" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="modal-close" onClick={() => setShowLog(false)} aria-label="Cerrar">
                ✕
              </button>
              <h2>Historial</h2>
              <ol>
                {[...current.log].reverse().map((line, i) => (
                  <li key={current.log.length - i}>{line}</li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </CardStyleContext.Provider>
  );
}
