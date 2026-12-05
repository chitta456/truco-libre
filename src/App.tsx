import { useEffect, useRef, useState } from 'react';
import {
  IllegalAction,
  actor,
  applyAction,
  createGame,
  type Action,
  type GameConfig,
  type GameState,
  type PlayerId,
} from './engine';
import { eventsBetween } from './audio/events';
import { audio } from './audio/manager';
import { loadSound, saveSound, type SoundSettings } from './audio/settings';
import { GameView } from './ui/GameView';
import { loadPrefs, savePrefs, type UiPrefs } from './ui/prefs';
import { SettingsPanel } from './ui/SettingsPanel';
import { Rules } from './ui/Rules';
import { Setup } from './ui/Setup';

const GAME_KEY = 'truco-libre/v1/game';
const CONFIG_KEY = 'truco-libre/v1/config';
/** Pausa mínima antes de que juegue la computadora, para que se vea qué hizo. */
const AI_DELAY = 700;

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function App() {
  const [game, setGame] = useState<GameState | null>(() => load<GameState>(GAME_KEY));
  const [history, setHistory] = useState<GameState[]>([]);
  const [lastConfig, setLastConfig] = useState<GameConfig | null>(() => load<GameConfig>(CONFIG_KEY));
  const [showRules, setShowRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [sound, setSound] = useState<SoundSettings>(loadSound);
  const [showSettings, setShowSettings] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);

  // Audio: se aplica cada vez que cambian los ajustes; arranca con el primer toque (regla de los navegadores).
  useEffect(() => {
    saveSound(sound);
    audio.apply(sound);
  }, [sound]);

  useEffect(() => savePrefs(prefs), [prefs]);

  // Los errores se borran solos.
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 3500);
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

  const isHuman = (p: PlayerId) => !game?.config.ai || game.config.ai.player !== p;

  useEffect(() => {
    if (game) localStorage.setItem(GAME_KEY, JSON.stringify(game));
    else localStorage.removeItem(GAME_KEY);
  }, [game]);

  function start(config: GameConfig) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    setLastConfig(config);
    setHistory([]);
    setGame(createGame(config));
  }

  function dispatch(p: PlayerId, a: Action) {
    if (!game) return;
    try {
      const next = applyAction(game, p, a);
      const ai = game.config.ai;
      audio.play(eventsBetween(game, next, p), (q) => !ai || q !== ai.player);
      setHistory((h) => [...h.slice(-100), game]);
      setGame(next);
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
    setGame(prev);
  }

  function newGame() {
    if (game && game.winner === null && !confirm('¿Abandonar la partida actual?')) return;
    setGame(null);
    setHistory([]);
  }

  return (
    <div className={`app ${game ? 'in-game' : ''}`}>
      <header className="topbar">
        <h1>Truco Libre</h1>
        <div className="topbar-actions">
          {game && (
            <button type="button" onClick={undo} disabled={history.length === 0} title="Deshacer la última jugada">
              ↶<span className="label-long"> Deshacer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSound({ ...sound, muted: !sound.muted })}
            title={sound.muted ? 'Activar sonido' : 'Silenciar'}
            aria-label={sound.muted ? 'Activar sonido' : 'Silenciar'}
          >
            {sound.muted ? '🔇' : '🔊'}
          </button>
          {game && (
            <button type="button" onClick={() => setShowLog(true)} title="Historial" aria-label="Historial">
              📜<span className="label-long"> Historial</span>
            </button>
          )}
          <button type="button" onClick={() => setShowSettings(true)} title="Ajustes" aria-label="Ajustes">
            ⚙<span className="label-long"> Ajustes</span>
          </button>
          <button type="button" onClick={() => setShowRules(true)} title="Reglas" aria-label="Reglas">
            ?<span className="label-long"> Reglas</span>
          </button>
          {game && (
            <button type="button" onClick={newGame}>
              Nueva<span className="label-long"> partida</span>
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}

      {game ? (
        <GameView
          s={game}
          dispatch={dispatch}
          isHuman={isHuman}
          thinking={thinking}
          prefs={prefs}
          onPrefs={setPrefs}
          onRematch={() => start(game.config)}
          onSetup={() => setGame(null)}
        />
      ) : (
        <Setup initial={lastConfig} onStart={start} />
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
      {showLog && game && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => setShowLog(false)}>
          <div className="modal-body log-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setShowLog(false)} aria-label="Cerrar">
              ✕
            </button>
            <h2>Historial</h2>
            <ol>
              {[...game.log].reverse().map((line, i) => (
                <li key={game.log.length - i}>{line}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
