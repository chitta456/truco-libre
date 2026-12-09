import { useEffect, useRef, useState } from 'react';
import { Fosforos } from './Fosforos';

/** Anotador para cuando se juega con cartas de verdad: dos lados, a 15 o a 30, con fósforos grandes. */

type Side = 0 | 1;
type Target = 15 | 30;

interface Tally {
  names: [string, string];
  target: Target;
  scores: [number, number];
  /** Partidas ganadas por cada lado (en esta juntada). */
  wins: [number, number];
}

interface Saved extends Tally {
  /** Para deshacer: cómo estaba antes de cada cambio. */
  undo: Tally[];
}

const KEY = 'truco-libre/v1/anotador';
const DEFAULT: Saved = { names: ['Nosotros', 'Ellos'], target: 30, scores: [0, 0], wins: [0, 0], undo: [] };
const MAX_UNDO = 100;

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT, ...(JSON.parse(raw) as Partial<Saved>) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

const tallyOf = ({ names, target, scores, wins }: Saved): Tally => ({ names, target, scores, wins });

/** Mantiene la pantalla prendida mientras el anotador está a la vista (si el navegador lo permite). */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = async () => {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (gone) void l.release();
        else lock = l;
      } catch {
        // Sin permiso o sin batería suficiente: la pantalla se apaga como siempre.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void take();
    };
    void take();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, []);
}

export function Anotador() {
  const [t, setT] = useState<Saved>(load);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimer = useRef(0);
  useWakeLock();

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(t)), [t]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const winner: Side | null = t.scores[0] >= t.target ? 0 : t.scores[1] >= t.target ? 1 : null;
  const playing = winner === null && (t.scores[0] > 0 || t.scores[1] > 0);
  const name = (s: Side) => t.names[s].trim() || DEFAULT.names[s];

  function change(next: Partial<Tally>) {
    setT((old) => ({ ...old, ...next, undo: [...old.undo.slice(-MAX_UNDO + 1), tallyOf(old)] }));
  }

  function say(text: string) {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text });
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }

  function add(s: Side, delta: number) {
    if (winner !== null && delta > 0) return;
    const before = t.scores[s];
    const after = Math.max(0, Math.min(t.target, before + delta));
    if (after === before) return;
    const scores: [number, number] = [...t.scores];
    scores[s] = after;
    const wins: [number, number] = [...t.wins];
    if (after >= t.target) wins[s]++;
    if (before >= t.target && after < t.target) wins[s]--;
    change({ scores, wins });
    navigator.vibrate?.(12);
    if (after < t.target && t.target === 30 && before < 15 && after >= 15) say(`¡A las buenas, ${name(s)}!`);
  }

  function newGame(target: Target = t.target) {
    if (playing && !confirm(target !== t.target ? `¿Empezar otra partida a ${target}?` : '¿Empezar otra partida? Se borra el puntaje.')) return;
    change({ scores: [0, 0], target });
    setToast(null);
  }

  function undo() {
    setT((old) => {
      const prev = old.undo.at(-1);
      return prev ? { ...old, ...prev, undo: old.undo.slice(0, -1) } : old;
    });
    setToast(null);
  }

  function rename(s: Side, value: string) {
    const names: [string, string] = [...t.names];
    names[s] = value;
    setT((old) => ({ ...old, names }));
  }

  return (
    <div className="anotador">
      <div className="anot-top">
        <div className="seg anot-target" role="radiogroup" aria-label="Puntos">
          {([15, 30] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={t.target === n}
              className={t.target === n ? 'on' : ''}
              onClick={() => t.target !== n && newGame(n)}
            >
              A {n}
            </button>
          ))}
        </div>
        {(t.wins[0] > 0 || t.wins[1] > 0) && (
          <button
            type="button"
            className="anot-wins"
            title="Partidas ganadas (tocá para ponerlas en cero)"
            onClick={() => confirm('¿Poner las partidas ganadas en cero?') && change({ wins: [0, 0] })}
          >
            Partidas <b>{t.wins[0]}</b>–<b>{t.wins[1]}</b>
          </button>
        )}
        <button type="button" className="anot-new" onClick={() => newGame()}>
          Nueva
        </button>
      </div>

      <div className="anot-sides">
        {([0, 1] as const).map((s) => (
          <section key={s} className={`anot-side side-${s} ${winner === s ? 'won' : ''}`}>
            <input
              className="anot-name"
              value={t.names[s]}
              maxLength={14}
              placeholder={DEFAULT.names[s]}
              aria-label={`Nombre del lado ${s + 1}`}
              onChange={(e) => rename(s, e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              className="anot-tap"
              onClick={() => add(s, 1)}
              disabled={winner !== null}
              aria-label={`Sumar 1 a ${name(s)} (tienen ${t.scores[s]})`}
            >
              <span key={t.scores[s]} className="anot-pts">
                {t.scores[s]}
              </span>
              <Fosforos points={t.scores[s]} target={t.target} />
              {t.target === 30 && (
                <span className="anot-zone">{t.scores[s] >= 15 ? 'buenas' : 'malas'}</span>
              )}
            </button>
            <div className="anot-btns">
              <button type="button" className="btn btn-mazo" onClick={() => add(s, -1)} disabled={t.scores[s] === 0} aria-label={`Restar 1 a ${name(s)}`}>
                −1
              </button>
              <button type="button" className="btn btn-yes" onClick={() => add(s, 1)} disabled={winner !== null} aria-label={`Sumar 1 a ${name(s)}`}>
                +1
              </button>
            </div>
          </section>
        ))}
      </div>

      {winner !== null ? (
        <div className="anot-win" role="status">
          <span>
            🏆 ¡Partida para <b>{name(winner)}</b>!
          </span>
          <div className="anot-win-btns">
            <button type="button" className="btn btn-primary" onClick={() => newGame()}>
              Otra partida
            </button>
            <button type="button" className="btn btn-mazo" onClick={undo}>
              Deshacer
            </button>
          </div>
        </div>
      ) : (
        <div className="anot-foot">
          <button type="button" className="btn btn-mazo anot-undo" onClick={undo} disabled={t.undo.length === 0}>
            ↶ Deshacer
          </button>
          {toast ? (
            <span key={toast.id} className="anot-toast" role="status">
              {toast.text}
            </span>
          ) : (
            <span className="anot-help">Tocá el lado que suma.</span>
          )}
        </div>
      )}
    </div>
  );
}
