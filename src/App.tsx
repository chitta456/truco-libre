import { useEffect, useRef, useState } from 'react';
import {
  IllegalAction,
  actor,
  applyAction,
  createGame,
  createTeamGame,
  teamActor,
  teamApply,
  teamOf,
  type Action,
  type GameConfig,
  type GameState,
  type PlayerId,
  type Seat,
  type TeamAction,
  type TeamConfig,
  type TeamState,
} from './engine';
import { aiSenas } from './ai/team';
import { eventsBetween, teamEventsBetween } from './audio/events';
import { audio } from './audio/manager';
import { loadSound, saveSound, type SoundSettings } from './audio/settings';
import { GUEST, HOST, parseCode, redact, type Ready } from './net/protocol';
import { GuestSession, HostSession, type GuestStatus } from './net/session';
import { CardStyleContext } from './ui/CardView';
import { GameMenu } from './ui/GameMenu';
import { GameView, configLabel } from './ui/GameView';
import { Lobby, type LobbyView } from './ui/Lobby';
import { loadPrefs, savePrefs, type UiPrefs } from './ui/prefs';
import { SettingsPanel } from './ui/SettingsPanel';
import { Rules } from './ui/Rules';
import { Setup } from './ui/Setup';
import { TeamView, teamConfigLabel } from './ui/TeamView';

const GAME_KEY = 'truco-libre/v1/game';
const CONFIG_KEY = 'truco-libre/v1/config';
/** Partida por equipos contra la compu (vos en el asiento 0) y sus opciones. */
const TEAM_KEY = 'truco-libre/v1/team';
const TEAM_CONFIG_KEY = 'truco-libre/v1/teamconfig';
/** En equipos, tu asiento. */
const ME: Seat = 0;
/** Partida en red en curso (para retomarla si se recarga la página). */
const NET_KEY = 'truco-libre/v1/net';
/** Pausa mínima antes de que juegue la computadora, para que se vea qué hizo. */
const AI_DELAY = 700;

/** Partida en red: el anfitrión (jugador 1) corre el motor; el invitado (jugador 2) manda jugadas. */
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
  | { role: 'guest'; code: string; name: string; token: string; status: GuestStatus };

interface SavedNet {
  net: Net;
  game: GameState | null;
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

const linkInvite = takeInvite();
// Una invitación a otra sala gana sobre la partida en red guardada; si es la misma sala, se retoma.
const savedAny = load<SavedNet>(NET_KEY);
const savedNet = savedAny && (!linkInvite || savedAny.net.code === linkInvite) ? savedAny : null;
const initialInvite = savedNet ? null : linkInvite;

export function App() {
  const [game, setGame] = useState<GameState | null>(() => (savedNet ? savedNet.game : load<GameState>(GAME_KEY)));
  const [history, setHistory] = useState<GameState[]>([]);
  const [lastConfig, setLastConfig] = useState<GameConfig | null>(() => load<GameConfig>(CONFIG_KEY));
  const [team, setTeamState] = useState<TeamState | null>(() => (savedNet ? null : load<TeamState>(TEAM_KEY)));
  const [teamHistory, setTeamHistory] = useState<TeamState[]>([]);
  const [lastTeam, setLastTeam] = useState<TeamConfig | null>(() => load<TeamConfig>(TEAM_CONFIG_KEY));
  const teamRef = useRef(team);
  const teamRequestRef = useRef(0);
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
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);

  // Copias sincrónicas del estado, para los mensajes que llegan por la red entre un render y otro.
  const gameRef = useRef(game);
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
    const w = new Worker(new URL('./ai/worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    return () => {
      w.terminate();
      workerRef.current = null;
    };
  }, []);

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

  // Equipos: juegan los asientos de la compu.
  useEffect(() => {
    const id = ++teamRequestRef.current;
    if (!team) return;
    const a = teamActor(team);
    const w = workerRef.current;
    const style = a === null ? null : team.config.ai[a];
    if (a === null || !style || !w) return;
    setThinking(true);
    const started = performance.now();
    let timer = 0;
    const onMessage = (e: MessageEvent<{ id: number; action: TeamAction | null }>) => {
      if (e.data.id !== -id) return;
      const wait = Math.max(0, AI_DELAY - (performance.now() - started));
      timer = window.setTimeout(() => {
        if (teamRequestRef.current !== id) return;
        setThinking(false);
        if (e.data.action) dispatchTeam(a, e.data.action);
        else setError('La computadora no encontró jugada');
      }, wait);
    };
    w.addEventListener('message', onMessage);
    // Ids negativos: no se cruzan con los del 1 contra 1.
    w.postMessage({ id: -id, state: team, me: a, style });
    return () => {
      w.removeEventListener('message', onMessage);
      clearTimeout(timer);
      setThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  // Equipos: al empezar la mano, la compu les hace las señas a sus compañeros.
  useEffect(() => {
    if (!team || team.hand.kind === 'pica' || team.hand.phase === 'over' || team.winner !== null) return;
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

  useEffect(() => {
    if (team) localStorage.setItem(TEAM_KEY, JSON.stringify(team));
    else localStorage.removeItem(TEAM_KEY);
  }, [team]);

  /** El jugador de este dispositivo, si hay uno solo. */
  const me: PlayerId | null = net
    ? net.role === 'host'
      ? HOST
      : GUEST
    : game?.config.ai
      ? ((1 - game.config.ai.player) as PlayerId)
      : null;
  const isHuman = (p: PlayerId) => (net ? p === me : !game?.config.ai || game.config.ai.player !== p);

  // Guardado: la partida local y la de red van separadas.
  useEffect(() => {
    if (net) {
      // El invitado se guarda recién cuando entró (si el código estaba mal, no hay nada que retomar).
      if (net.role === 'host' || game) localStorage.setItem(NET_KEY, JSON.stringify({ net, game, ready } satisfies SavedNet));
      return;
    }
    localStorage.removeItem(NET_KEY);
    if (game) localStorage.setItem(GAME_KEY, JSON.stringify(game));
    else localStorage.removeItem(GAME_KEY);
  }, [game, net, ready]);

  // El anfitrión le manda al invitado todo lo que cambia (sin tus cartas).
  useEffect(() => {
    if (net?.role === 'host' && game) hostRef.current?.sendState(redact(game, GUEST), ready);
  }, [game, ready, net?.role]);

  // Si se recargó la página en medio de una partida en red, se retoma.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current) return;
    resumedRef.current = true;
    const n = netRef.current;
    if (!n) return;
    if (n.role === 'host') openHost(n);
    else openGuest(n, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function playEvents(prev: GameState, next: GameState, p: PlayerId) {
    const local = me;
    audio.play(eventsBetween(prev, next, p), (q) => (local === null ? true : q === local));
  }

  // --- Red: anfitrión ---

  function openHost(n: Extract<Net, { role: 'host' }>) {
    setNet(n);
    hostRef.current = new HostSession(
      {
        onOpen: (code) => updateNet((x) => (x.role === 'host' ? { ...x, code } : x)),
        onGuest: (name, token) => {
          const x = netRef.current;
          if (x?.role !== 'host') return;
          const g = gameRef.current;
          // Si se llaman igual, se los distingue.
          const guestName = g ? g.config.playerNames[GUEST] : name === x.config.playerNames[HOST] ? `${name} (2)` : name;
          setNet({ ...x, guestName, guestToken: token, away: false });
          if (!g) commit(createGame({ ...x.config, playerNames: [x.config.playerNames[HOST], guestName] }));
          // Volvió: no cambió nada, así que hay que mandarle el estado.
          else hostRef.current?.sendState(redact(g, GUEST), readyRef.current);
        },
        onGuestAway: () => updateNet((x) => (x.role === 'host' ? { ...x, away: true } : x)),
        onAction: (a) => {
          const g = gameRef.current;
          if (!g) return;
          if (a.type === 'nextHand') return markReady(GUEST);
          try {
            const next = applyAction(g, GUEST, a);
            audio.play(eventsBetween(g, next, GUEST), (q) => q === HOST);
            commit(next);
          } catch (e) {
            hostRef.current?.sendError(e instanceof IllegalAction ? e.message : 'Jugada inválida');
          }
        },
        onReady: () => markReady(GUEST),
        onBye: () => {
          const x = netRef.current;
          leave(`${(x?.role === 'host' && x.guestName) || 'El otro jugador'} se fue de la sala`);
        },
        onFail: (msg) => leave(msg),
      },
      { code: n.code ?? undefined, guestToken: n.guestToken },
    );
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

  function hostRoom(config: GameConfig) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    setLastConfig(config);
    setHistory([]);
    commit(null);
    setReady([false, false]);
    openHost({ role: 'host', code: null, config, guestName: null, guestToken: null, away: false });
  }

  // --- Red: invitado ---

  function openGuest(n: Extract<Net, { role: 'guest' }>, resuming: boolean) {
    setNet(n);
    guestRef.current = new GuestSession(
      {
        onState: (state, r) => {
          const prev = gameRef.current;
          if (prev) audio.play(eventsBetween(prev, state, actor(prev) ?? HOST), (q) => q === GUEST);
          pendingRef.current = false;
          commit(state);
          setReady(r);
        },
        onStatus: (status) => updateNet((x) => (x.role === 'guest' ? { ...x, status } : x)),
        onError: (msg) => {
          pendingRef.current = false;
          setError(msg);
        },
        onFail: (msg) => leave(msg),
        onBye: () => leave(`${gameRef.current ? gameRef.current.config.playerNames[HOST] : 'El otro jugador'} cerró la sala`),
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
    commit(null);
    setReady([false, false]);
    pendingRef.current = false;
    openGuest({ role: 'guest', code, name, token: newToken(), status: 'connecting' }, false);
  }

  /** Sale de la sala (avisándole al otro). */
  function leave(message?: string) {
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    pendingRef.current = false;
    setNet(null);
    setReady([false, false]);
    commit(null);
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

  function startTeam(config: TeamConfig) {
    localStorage.setItem(TEAM_CONFIG_KEY, JSON.stringify(config));
    setLastTeam(config);
    setTeamHistory([]);
    commit(null);
    commitTeam(createTeamGame(config));
  }

  function dispatchTeam(seat: Seat, a: TeamAction) {
    const t = teamRef.current;
    if (!t) return;
    try {
      const next = teamApply(t, seat, a);
      const us = teamOf(ME);
      audio.play(teamEventsBetween(t, next, seat), (x) => x === us);
      setTeamHistory((h) => [...h.slice(-150), t]);
      commitTeam(next);
      setError(null);
    } catch (e) {
      if (e instanceof IllegalAction) setError(e.message);
      else throw e;
    }
  }

  function undoTeam() {
    // Vuelve hasta la última decisión tuya.
    const rest = [...teamHistory];
    let prev = rest.pop();
    while (prev && teamActor(prev) !== ME && rest.length > 0) prev = rest.pop();
    if (!prev) return;
    setTeamHistory(rest);
    commitTeam(prev);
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

  function newGame() {
    if (net) {
      if (confirm('¿Salir de la sala? La partida se termina para los dos.')) leave();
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
    : net && !game
      ? net.role === 'host'
        ? { kind: 'hosting', code: net.code, summary: configLabel(net.config) }
        : { kind: 'joining', code: net.code }
      : null;

  const disconnected =
    net && game
      ? net.role === 'host'
        ? net.away && `Se cortó la conexión con ${net.guestName ?? 'el otro jugador'}. Esperando que vuelva…`
        : net.status !== 'connected' && 'Reconectando con la sala…'
      : null;

  const inGame = (!!game || !!team) && !lobby;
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
              <button type="button" onClick={() => setShowRules(true)} title="Reglas" aria-label="Reglas">
                ?<span className="label-long"> Reglas</span>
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
            defaultName={lastConfig?.playerNames[0] ?? 'Jugador 2'}
            onJoin={(name) => invite && joinRoom(invite, name)}
            onCancel={() => (invite ? setInvite(null) : leave())}
          />
        ) : team ? (
          <TeamView
            s={team}
            me={ME}
            dispatch={dispatchTeam}
            isHuman={(q) => team.config.ai[q] === null}
            prefs={prefs}
            onPrefs={setPrefs}
            onMenu={() => setShowMenu(true)}
            onUndo={undoTeam}
            canUndo={teamHistory.length > 0}
            onRematch={() => startTeam(team.config)}
            onSetup={() => commitTeam(null)}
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
          />
        ) : (
          <Setup
            initial={lastConfig}
            initialTeam={lastTeam}
            onStart={start}
            onStartTeam={startTeam}
            onHost={hostRoom}
            onJoin={joinRoom}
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
