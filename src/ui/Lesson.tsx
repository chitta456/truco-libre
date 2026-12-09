import { useEffect, useState, type CSSProperties } from 'react';
import {
  IllegalAction,
  actor,
  applyAction,
  cardName,
  createGame,
  envidoOf,
  power,
  type Action,
  type CardId,
  type GameConfig,
  type GameState,
  type PlayerId,
} from '../engine';
import { eventsBetween } from '../audio/events';
import { audio } from '../audio/manager';
import { CardView } from './CardView';
import { GameView } from './GameView';
import type { UiPrefs } from './prefs';
import {
  LADDER,
  LESSONS,
  STEPS,
  basics,
  markDone,
  nextLesson,
  rivalAction,
  type Deal,
  type Guide,
  type HandScript,
  type LessonId,
  type Step,
} from './lessons';

/** Pausa antes de que juegue la compu en las lecciones (para leer qué pasó). */
const RIVAL_DELAY = 1500;

interface Props {
  id: Exclude<LessonId, 'partida'>;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onNext: (id: LessonId) => void;
  onExit: () => void;
}

export function LessonView({ id, prefs, onPrefs, onNext, onExit }: Props) {
  const steps = STEPS[id];
  const meta = LESSONS.find((l) => l.id === id)!;
  const next = nextLesson(id);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const step: Step | undefined = steps[i];
  const asked = steps.filter((x) => x.kind === 'which' || x.kind === 'count').length;

  useEffect(() => {
    if (i >= steps.length) markDone(id);
  }, [i, id, steps.length]);

  const advance = () => setI(i + 1);

  if (step?.kind === 'hand')
    return (
      <HandStep
        key={i}
        script={step.script}
        title={meta.title}
        prefs={prefs}
        onPrefs={onPrefs}
        onDone={() => markDone(id)}
        onNext={next ? () => onNext(next.id) : onExit}
        nextTitle={next?.title ?? null}
        onExit={onExit}
      />
    );

  return (
    <div className="lesson">
      <header className="screen-head lesson-head">
        <button type="button" className="back-btn" onClick={onExit} aria-label="Salir de la lección">
          ‹
        </button>
        <h2>{meta.title}</h2>
        <span className="lesson-steps" aria-label={`Paso ${Math.min(i + 1, steps.length)} de ${steps.length}`}>
          {steps.map((_, k) => (
            <i key={k} className={k < i ? 'done' : k === i ? 'on' : ''} />
          ))}
        </span>
      </header>
      {step ? (
        <QuizStep key={i} step={step} onRight={() => setRight((n) => n + 1)} onNext={advance} />
      ) : (
        <section className="setup-felt lesson-card lesson-done">
          <div className="lesson-medal" aria-hidden="true">
            🏅
          </div>
          <h3>¡Lección completa!</h3>
          {asked > 0 && (
            <p>
              Acertaste {right} de {asked}.
            </p>
          )}
          <div className="lesson-actions">
            {next && (
              <button type="button" className="btn btn-primary" onClick={() => onNext(next.id)}>
                Seguir: {next.title}
              </button>
            )}
            <button type="button" className="btn btn-mazo" onClick={onExit}>
              Volver
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

// --- Pasos sin mesa: explicación y preguntas ---

function QuizStep({ step, onRight, onNext }: { step: Exclude<Step, { kind: 'hand' }>; onRight: () => void; onNext: () => void }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const cards = { '--t': '78px' } as CSSProperties;

  if (step.kind === 'info')
    return (
      <>
        <section className="setup-felt lesson-card">
          <h3>{step.title}</h3>
          {step.cards && (
            <div className="lesson-cards" style={cards}>
              {step.cards.map((c) => (
                <CardView key={c} id={c} size="table" />
              ))}
            </div>
          )}
          <p>{step.text}</p>
          {step.ladder && <Ladder />}
        </section>
        <button type="button" className="btn btn-primary lesson-next" onClick={onNext}>
          Seguir
        </button>
      </>
    );

  const correct =
    step.kind === 'which'
      ? power(step.a) > power(step.b)
        ? step.a
        : power(step.b) > power(step.a)
          ? step.b
          : 'parda'
      : String(envidoOf(step.cards));
  const pick = (x: string) => {
    if (answer) return;
    setAnswer(x);
    if (x === correct) onRight();
  };
  const ok = answer === correct;
  const mark = (x: string) => (answer === null ? '' : x === correct ? 'right' : x === answer ? 'wrong' : 'faded');

  return (
    <>
      <section className="setup-felt lesson-card">
        <h3>{step.kind === 'which' ? '¿Cuál gana?' : '¿Cuántos tantos son?'}</h3>
        {step.kind === 'which' ? (
          <>
            <div className="lesson-cards lesson-pick" style={{ '--t': '96px' } as CSSProperties}>
              {[step.a, step.b].map((c) => (
                <CardView
                  key={c}
                  id={c}
                  size="table"
                  selectable={answer === null}
                  className={mark(c)}
                  onClick={() => pick(c)}
                />
              ))}
            </div>
            <button type="button" className={`btn btn-parda ${mark('parda')}`} disabled={answer !== null} onClick={() => pick('parda')}>
              Parda (empatan)
            </button>
          </>
        ) : (
          <>
            <div className="lesson-cards" style={cards}>
              {step.cards.map((c) => (
                <CardView key={c} id={c} size="table" />
              ))}
            </div>
            <div className="lesson-options">
              {step.options.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-num ${mark(String(n))}`}
                  disabled={answer !== null}
                  onClick={() => pick(String(n))}
                >
                  {n}
                </button>
              ))}
            </div>
          </>
        )}
        {answer !== null && (
          <p className={`lesson-feedback ${ok ? 'ok' : 'no'}`} role="status">
            <b>{ok ? '¡Bien!' : step.kind === 'which' ? (correct === 'parda' ? 'No: es parda.' : `No: gana el ${cardName(correct as CardId)}.`) : `No: son ${correct}.`}</b>{' '}
            {step.explain}
          </p>
        )}
      </section>
      {answer !== null && (
        <button type="button" className="btn btn-primary lesson-next" onClick={onNext}>
          Seguir
        </button>
      )}
    </>
  );
}

const LADDER_NAMES = [
  'Ancho de espada',
  'Ancho de basto',
  '7 de espada',
  '7 de oro',
  'Los 3',
  'Los 2',
  'Anchos falsos',
  'Los 12',
  'Los 11',
  'Los 10',
  '7 falsos',
  'Los 6',
  'Los 5',
  'Los 4',
];

function Ladder() {
  return (
    <ol className="ladder" aria-label="Cartas de la más fuerte a la más débil">
      {LADDER.map((row, k) => (
        <li key={k}>
          <span className="ladder-name">{LADDER_NAMES[k]}</span>
          <span className="ladder-cards">
            {row.map((c) => (
              <CardView key={c} id={c} />
            ))}
          </span>
        </li>
      ))}
    </ol>
  );
}

// --- Manos armadas ---

const YOU: PlayerId = 0;

function rig(s: GameState, d: Deal | undefined): GameState {
  if (!d) return s;
  const h = s.hand;
  if (d.mano !== undefined && d.mano !== h.mano) {
    h.mano = d.mano;
    h.turn = d.mano;
  }
  h.dealt = [[...d.you], [...d.rival]];
  h.hands = [[...d.you], [...d.rival]];
  return s;
}

function setup(script: HandScript, name: string): GameState {
  const config: GameConfig = {
    mode: 'normal',
    flor: false,
    playerNames: [name, 'Compu'],
    ai: { player: 1, style: 'calculadora' },
    budget: null,
    persistentDeck: false,
    target: 15,
    exact: false,
  };
  return rig(createGame(config), script.deals[0]);
}

/** Una mano armada (va siempre al final de la lección). */
interface HandProps {
  script: HandScript;
  title: string;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onDone: () => void;
  onNext: () => void;
  nextTitle: string | null;
  onExit: () => void;
}

function HandStep({ script, title, prefs, onPrefs, onDone, onNext, nextTitle, onExit }: HandProps) {
  const name = prefs.name.trim() || 'Vos';
  const [s, setS] = useState(() => setup(script, name));
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const h = s.hand;
  const over = h.phase === 'over';
  const finalHand = h.number >= script.deals.length;

  function apply(p: PlayerId, a: Action) {
    try {
      let next = applyAction(s, p, a);
      if (a.type === 'nextHand') next = rig(next, script.deals[next.hand.number - 1]);
      else audio.play(eventsBetween(s, next, p), (q) => q === YOU);
      setS(next);
      setError(null);
    } catch (e) {
      if (e instanceof IllegalAction) setError(e.message);
      else throw e;
    }
  }

  // La compu juega sola, con una pausa para leer.
  useEffect(() => {
    if (over || s.winner !== null || actor(s) !== 1) return;
    const t = window.setTimeout(() => {
      const a = rivalAction(s, script.rival);
      if (a) apply(1, a);
    }, RIVAL_DELAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  useEffect(() => {
    if (over && finalHand) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, finalHand]);

  const guide: Guide = over ? { text: script.end(s) } : script.guide(s);
  const restart = () => {
    setS(setup(script, name));
    setMenu(false);
  };

  return (
    <>
      {error && (
        <div className="error" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
      <GameView
        s={s}
        dispatch={apply}
        isHuman={(p) => p === YOU}
        thinking={false}
        prefs={prefs}
        onPrefs={onPrefs}
        me={YOU}
        onMenu={() => setMenu(true)}
        onUndo={null}
        canUndo={false}
        onRematch={restart}
        onSetup={onExit}
        restrict={guide.restrict ?? basics(s)}
        hint={guide.hint ?? null}
        coach={
          <>
            <span className="coach-icon" aria-hidden="true">
              🧉
            </span>
            <p>{guide.text}</p>
          </>
        }
        summaryButtons={
          over && finalHand ? (
            <>
              <button type="button" className="btn btn-primary" onClick={onNext}>
                {nextTitle ? `Seguir: ${nextTitle}` : 'Terminar'}
              </button>
              <button type="button" className="btn btn-mazo" onClick={restart}>
                Repetir
              </button>
            </>
          ) : undefined
        }
      />
      {menu && (
        <div className="sheet-backdrop" onClick={() => setMenu(false)}>
          <div className="sheet menu-sheet" role="dialog" aria-modal="true" aria-label="Menú" onClick={(e) => e.stopPropagation()}>
            <div className="menu-head">
              <div>
                <strong>Lección: {title}</strong>
                <span>Mano {h.number} de {script.deals.length}</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setMenu(false)} aria-label="Cerrar">
                ✕
              </button>
            </div>
            <div className="menu-items">
              <button type="button" onClick={restart}>
                <span aria-hidden="true">↺</span>
                Empezar de nuevo
              </button>
              <button type="button" className="menu-leave" onClick={onExit}>
                <span aria-hidden="true">🚪</span>
                Salir de la lección
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
