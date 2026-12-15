import {
  ENVIDO_NAMES,
  FULL_DECK,
  SUITS,
  TRUCO_NAMES,
  actor,
  available,
  cardName,
  currentTantos,
  envidoOf,
  faltaPoints,
  florValue,
  hasFlor,
  isNormal,
  nameOf,
  power,
  suitOf,
  trucoValue,
  type Action,
  type Available,
  type CardId,
  type EnvidoCall,
  type GameState,
  type PlayerId,
  type SenaId,
  type TrucoLevel,
} from '../engine';
import { useEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { eventsBetween, type GameEvent } from '../audio/events';
import { CardBack, CardView, EmptySlot } from './CardView';
import { fromWatcher, type ReactProps, type ShownReaction } from '../app/useReactions';
import { ReactButton, ReactionPop, WatchBox, WatcherPops, WatchersChip, type WatchProps } from './Reactions';
import { Fosforos } from './Fosforos';
import type { UiPrefs } from './prefs';
import { SENA_ICON, SENA_SHORT } from './senas';

interface Props {
  s: GameState;
  dispatch: (p: PlayerId, a: Action) => void;
  /** false para el jugador que maneja la computadora. */
  isHuman: (p: PlayerId) => boolean;
  thinking: boolean;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onRematch: () => void;
  onSetup: () => void;
  /** Abre el menú (sonido, historial, ajustes, reglas, salir). */
  onMenu: () => void;
  /** Deshacer (null si no se puede: en red). */
  onUndo: (() => void) | null;
  canUndo: boolean;
  /** El jugador de este dispositivo cuando hay uno solo (contra la compu o en red); null = los dos en el mismo. */
  me: PlayerId | null;
  /** En red: quién ya tocó "Siguiente mano" / "Revancha". */
  ready?: boolean[] | null;
  /** Lecciones: limita lo que se puede hacer. */
  restrict?: (av: Available) => Available;
  /** Consejo o explicación de la lección, en el panel del turno. */
  coach?: ReactNode;
  /** Jugada sugerida: se resalta la carta o el botón. */
  hint?: Action | null;
  /** Lecciones: reemplaza los botones del resumen de la mano. */
  summaryButtons?: ReactNode;
  /** Reacciones (en red y contra la compu). */
  react?: ReactProps;
  /** En red: quiénes miran; self = vos solo mirás. */
  watch?: WatchProps;
}

const BY_SUIT: CardId[] = SUITS.flatMap((suit) => FULL_DECK.filter((id) => suitOf(id) === suit));
const BY_POWER: CardId[] = [...FULL_DECK].sort(
  (a, b) => power(b) - power(a) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)),
);

export const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Nombres cortos para botones y fichas. */
export const TRUCO_SHORT = ['', 'Truco', 'Retruco', 'Vale 4'] as const;
export const ENVIDO_SHORT: Record<EnvidoCall, string> = { envido: 'Envido', real: 'Real', falta: 'Falta' };

export function variantLabel(s: GameState): string {
  return configLabel(s.config);
}

export function configLabel(c: GameState['config']): string {
  const parts: string[] = [];
  if (c.mode === 'normal') parts.push('Truco normal', c.flor ? 'con flor' : 'sin flor');
  if (c.budget) parts.push(c.budget.mode === 'fixed' ? `Fichas (${c.budget.perHand} por mano)` : `Fichas con recarga (+${c.budget.recharge}, tope ${c.budget.cap})`);
  if (c.persistentDeck) parts.push('Mazo que se gasta');
  if (parts.length === 0) parts.push('Elección libre');
  parts.push(c.exact ? `a ${c.target} exacto` : `a ${c.target}`);
  return parts.join(' · ');
}

function statusText(s: GameState, isHuman: (p: PlayerId) => boolean, single: boolean, me: PlayerId): string {
  const h = s.hand;
  const a = actor(s);
  if (s.winner !== null) return single ? (s.winner === me ? '¡Ganaste la partida!' : `Ganó ${nameOf(s, s.winner)}`) : `¡Ganó ${nameOf(s, s.winner)}!`;
  if (a === null || h.phase === 'over') return 'Fin de la mano';
  const n = nameOf(s, a);
  if (!isHuman(a)) return h.phase === 'complete' ? `${n} completa sus tantos…` : `Turno de ${n}…`;
  // Si hay una sola persona en el dispositivo no hace falta decir a quién le toca.
  const you = single ? '' : `${n}: `;
  const normal = isNormal(s);
  switch (h.phase) {
    case 'play':
      return normal ? `${you}Tu turno` : `${you}Elegí una carta del pozo`;
    case 'respondTruco':
      return `${you}¿Querés el ${TRUCO_NAMES[h.pendingTruco!.level]}?`;
    case 'respondEnvido':
      return `${you}¿Querés el ${ENVIDO_NAMES[h.envido.calls[h.envido.calls.length - 1]]}?`;
    case 'declare':
      if (a === h.mano) return normal ? `${you}Decí tus tantos` : `${you}Declará tus tantos (después los demostrás)`;
      return `${you}¿Más o son buenas?`;
    case 'complete':
      return `${you}Tenés ${currentTantos(s, a)} de ${h.envido.declared}: completá del pozo`;
  }
}

/** Globos con lo que se canta, sobre la fila de cada jugador. */
export interface Bubble {
  id: number;
  player: number;
  text: string;
  kind: 'truco' | 'envido' | 'flor' | 'yes' | 'no' | 'tantos' | 'mazo' | 'sena';
}

export function bubbleOf(e: GameEvent): Omit<Bubble, 'id'> | null {
  switch (e.type) {
    case 'truco':
      return { player: e.player, kind: 'truco', text: ['', '¡Truco!', '¡Quiero retruco!', '¡Quiero vale cuatro!'][e.level] };
    case 'envido':
      return { player: e.player, kind: 'envido', text: `¡${cap(ENVIDO_NAMES[e.call])}!` };
    case 'flor':
      return { player: e.player, kind: 'flor', text: '¡Flor!' };
    case 'answer':
      return { player: e.player, kind: e.yes ? 'yes' : 'no', text: e.yes ? '¡Quiero!' : 'No quiero' };
    case 'declare':
      return { player: e.player, kind: 'tantos', text: e.points === 'buenas' ? 'Son buenas' : String(e.points) };
    case 'mazo':
      return { player: e.player, kind: 'mazo', text: 'Me voy al mazo' };
    case 'sena':
      return { player: e.player, kind: 'sena', text: `${SENA_ICON[e.sign as SenaId]} ${SENA_SHORT[e.sign as SenaId]}` };
    case 'ask':
      return { player: e.player, kind: 'sena', text: '¿Tienen tantos?' };
    case 'tell':
      return { player: e.player, kind: 'sena', text: e.points === null ? 'Poco' : `Tengo ${e.points}` };
    default:
      return null;
  }
}

function useBubbles(s: GameState): Bubble[] {
  const prev = useRef(s);
  const next = useRef(1);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = s;
    // Deshacer o partida nueva: no se canta nada.
    if (p === s || s.log.length <= p.log.length || s.hand.number !== p.hand.number) return;
    const who = actor(p);
    if (who === null) return;
    const add = eventsBetween(p, s, who)
      .map(bubbleOf)
      .filter((b): b is Omit<Bubble, 'id'> => b !== null)
      .map((b) => ({ ...b, id: next.current++ }));
    if (add.length === 0) return;
    setBubbles((old) => [...old.filter((o) => !add.some((b) => b.player === o.player)), ...add]);
    const ids = new Set(add.map((b) => b.id));
    timers.current.push(window.setTimeout(() => setBubbles((old) => old.filter((b) => !ids.has(b.id))), 1900));
  }, [s]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return bubbles;
}

export function GameView(props: Props) {
  const { s, dispatch, isHuman, prefs, onPrefs, onRematch, onSetup, onMenu, onUndo, canUndo, me: local, ready } = props;
  const { restrict, coach, hint, summaryButtons, react, watch } = props;
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const all = canAct ? available(s, a) : null;
  const av = all && restrict ? restrict(all) : all;
  const [selected, setSelected] = useState<CardId | null>(null);
  const me: PlayerId = local ?? 0;
  const bubbles = useBubbles(s);

  // Cualquier cambio en la partida borra la carta marcada.
  // (En red puede llegar el mismo estado otra vez al reconectar: eso no la borra.)
  useEffect(() => setSelected(null), [s.log.length, s.hand.number, s.hand.phase, s.winner]);

  function act(id: CardId) {
    if (a === null || !av) return;
    if (av.playableCards.includes(id)) dispatch(a, { type: 'play', card: id });
    else if (av.completableCards.includes(id)) dispatch(a, { type: 'complete', card: id });
  }

  function onCard(id: CardId) {
    if (!prefs.confirmPlay || selected === id) act(id);
    else setSelected(id);
  }

  const cards: PoolProps = {
    s,
    me,
    prefs,
    onPrefs,
    av,
    selected,
    onCard,
    onConfirm: () => selected && act(selected),
    onCancel: () => setSelected(null),
    hint: hint?.type === 'play' ? hint.card : null,
    mazo:
      a !== null && av?.mazo && s.hand.phase !== 'over' ? (
        <MazoButton key={s.hand.number} onMazo={() => dispatch(a, { type: 'mazo' })} hinted={hint?.type === 'mazo'} />
      ) : null,
  };

  return (
    <div className={`game ${isNormal(s) ? 'mode-normal' : 'mode-libre'} ${prefs.deckView === 'visible' ? 'deck-on' : ''}`}>
      <Mesa s={s} me={me} isHuman={isHuman} bubbles={bubbles} reactions={react?.shown ?? []} />
      <TurnPanel
        s={s}
        isHuman={isHuman}
        single={local !== null}
        me={me}
        ready={ready ?? null}
        dispatch={dispatch}
        onRematch={onRematch}
        onSetup={onSetup}
        onMenu={onMenu}
        onUndo={onUndo}
        canUndo={canUndo}
        restrict={restrict}
        coach={coach}
        hint={hint ?? null}
        summaryButtons={
          watch?.self ? (
            <button className="btn btn-mazo" onClick={watch.onLeave}>
              Dejar de mirar
            </button>
          ) : (
            summaryButtons
          )
        }
        react={react}
        watchers={watch?.names ?? null}
      />
      {watch?.self ? <WatchBox onLeave={watch.onLeave} /> : isNormal(s) ? <HandPanel {...cards} /> : <Pool {...cards} />}
    </div>
  );
}

/** La mesa: abajo vos (o el jugador 1 si juegan los dos en el mismo dispositivo), arriba el rival; a la derecha, el tanteador. */
function Mesa({
  s,
  me,
  isHuman,
  bubbles,
  reactions,
}: {
  s: GameState;
  me: PlayerId;
  isHuman: (p: PlayerId) => boolean;
  bubbles: Bubble[];
  reactions: ShownReaction[];
}) {
  const rival = (1 - me) as PlayerId;
  const h = s.hand;
  const comp = h.envido.completion;
  // Columna extra: lo que completó del pozo (elección libre) o lo que mostró al final (normal).
  const shown = h.shown ?? [[], []];
  const extra = (p: PlayerId) => (isNormal(s) ? shown[p] : h.envido.winner === p ? comp : []);
  const hasComp = comp.length > 0 || shown[0].length > 0 || shown[1].length > 0;
  const result = (i: number) => {
    const r = h.bazas[i];
    if (r === undefined) return <div key={i} className="baza-result" />;
    if (r === 'parda')
      return (
        <div key={i} className="baza-result">
          <span className="baza-token parda">parda</span>
        </div>
      );
    return (
      <div key={i} className="baza-result">
        <span className={`baza-token p${r}`}>{r === me ? '▼' : '▲'}</span>
      </div>
    );
  };
  const row = (p: PlayerId, where: 'top' | 'bottom') => (
    <>
      {[0, 1, 2].map((i) => {
        const id = h.played[p][i];
        const r = h.bazas[i];
        const state = r === undefined ? '' : r === 'parda' ? 'parda' : r === p ? 'won' : 'lost';
        return (
          <div key={i} className={`slot from-${where} ${state}`}>
            {id ? <CardView id={id} size="table" /> : <EmptySlot />}
          </div>
        );
      })}
      {hasComp && (
        <div className={`slot completion from-${where}`}>
          {extra(p).map((id) => (
            <CardView key={id} id={id} size="table" />
          ))}
        </div>
      )}
    </>
  );
  const bubble = (p: PlayerId, where: 'top' | 'bottom') =>
    bubbles
      .filter((b) => b.player === p)
      .map((b) => (
        <div key={b.id} className={`bubble bubble-${where} bubble-${b.kind}`} role="status">
          {b.text}
        </div>
      ));
  // Truco normal: las cartas que le quedan al rival, boca abajo en abanico, asomando arriba de la mesa (se luce el dorso).
  const normal = isNormal(s);
  const left = normal && h.phase !== 'over' ? 3 - h.played[rival].length : 0;
  return (
    <section className="mesa">
      <div className={`mesa-cards${normal ? ' with-fan' : ''}`} style={{ '--cols': hasComp ? 4 : 3 } as CSSProperties}>
        {left > 0 && (
          <div key={h.number} className="rival-fan" role="img" aria-label={`Le quedan ${left} cartas`}>
            {Array.from({ length: left }, (_, i) => (
              <CardBack
                key={i}
                style={{ '--o': i - (left - 1) / 2, '--deal': `${i * 80}ms` } as CSSProperties}
              />
            ))}
          </div>
        )}
        <div className="mesa-grid">
          {row(rival, 'top')}
          {[0, 1, 2].map(result)}
          {hasComp && <div className="baza-result baza-label">{isNormal(s) ? 'mostró' : 'completó'}</div>}
          {row(me, 'bottom')}
        </div>
        {bubble(rival, 'top')}
        {bubble(me, 'bottom')}
        {reactions
          .filter((x) => !fromWatcher(x))
          .map((x) => (
            <ReactionPop key={x.id} x={x} where={x.seat === me ? 'bottom' : 'top'} />
          ))}
        <WatcherPops shown={reactions} />
      </div>
      <ScorePanel s={s} me={me} isHuman={isHuman} />
    </section>
  );
}

/** Tanteador: puntos grandes, fósforos, quién es mano, a quién le toca y lo que se cantó. */
/** Lo que está en juego: truco y envido cantados. */
export function chipsOf(h: {
  pendingTruco: { level: 1 | 2 | 3 } | null;
  trucoLevel: TrucoLevel;
  envido: { status: string; calls: EnvidoCall[]; points: number };
}): ReactElement[] {
  const e = h.envido;
  const chips: ReactElement[] = [];
  if (h.pendingTruco)
    chips.push(
      <span key="t" className="chip chip-truco pending">
        {TRUCO_SHORT[h.pendingTruco.level]}?
      </span>,
    );
  else if (h.trucoLevel > 0)
    chips.push(
      <span key="t" className="chip chip-truco">
        {TRUCO_SHORT[h.trucoLevel]} <b>{trucoValue(h.trucoLevel)}</b>
      </span>,
    );
  if (e.status !== 'none') {
    const calls = e.calls.map((c) => ENVIDO_SHORT[c]).join('+');
    chips.push(
      <span key="e" className={`chip chip-envido ${e.status === 'pending' ? 'pending' : ''} ${e.status === 'rejected' ? 'off' : ''}`}>
        {calls}
        {e.status === 'pending' ? '?' : e.status === 'rejected' ? ' · no' : <b> {e.points}</b>}
      </span>,
    );
  }
  return chips;
}

function ScorePanel({ s, me, isHuman }: { s: GameState; me: PlayerId; isHuman: (p: PlayerId) => boolean }) {
  const h = s.hand;
  const e = h.envido;
  const a = actor(s);
  const b = s.config.budget;
  const normal = isNormal(s);
  const chips = chipsOf(h);

  const block = (p: PlayerId, where: 'top' | 'bottom') => {
    const active = a === p && s.winner === null;
    const d = e.declarations[p];
    const tags: ReactElement[] = [];
    if (h.florSung?.[p]) tags.push(<span key="f" className="tag tag-flor">flor</span>);
    if (d !== null) tags.push(<span key="d" className="tag">{d === 'buenas' ? 'son buenas' : `dijo ${d}`}</span>);
    if (!normal && (e.status === 'accepted' || e.status === 'declaring'))
      tags.push(<span key="tt" className="tag">tiene {currentTantos(s, p)}</span>);
    if (b) tags.push(<span key="b" className="tag" title={b.mode === 'recharge' ? `Fichas (tope ${b.cap})` : 'Fichas'}>🔸{s.fichas[p]}</span>);
    return (
      <div className={`score-player p${p} ${where} ${active ? 'active' : ''}`}>
        <div className="score-name">
          <span className="ellipsis">{nameOf(s, p)}</span>
          {h.mano === p && <span className="badge">mano</span>}
        </div>
        <div className="score-main">
          <span key={s.scores[p]} className="score-pts">
            {s.scores[p]}
          </span>
          <Fosforos points={s.scores[p]} target={s.config.target} />
        </div>
        <div className="score-tags">
          {active && !isHuman(p) ? (
            <span className="thinking">
              pensando<i>.</i>
              <i>.</i>
              <i>.</i>
            </span>
          ) : (
            tags
          )}
        </div>
      </div>
    );
  };

  return (
    <aside className="score" aria-label="Tanteador">
      {block((1 - me) as PlayerId, 'top')}
      <div className="score-chips">{chips}</div>
      {block(me, 'bottom')}
    </aside>
  );
}

interface PanelProps {
  s: GameState;
  isHuman: (p: PlayerId) => boolean;
  single: boolean;
  me: PlayerId;
  ready: boolean[] | null;
  dispatch: Props['dispatch'];
  onRematch: () => void;
  onSetup: () => void;
  onMenu: () => void;
  onUndo: (() => void) | null;
  canUndo: boolean;
  restrict?: (av: Available) => Available;
  coach?: ReactNode;
  hint: Action | null;
  summaryButtons?: ReactNode;
  react?: ReactProps;
  watchers: string[] | null;
}

/** Qué pasa y qué podés hacer, todo junto. */
function TurnPanel(props: PanelProps) {
  const { s, isHuman, single, me, ready, dispatch, onRematch, onSetup, onMenu, onUndo, canUndo } = props;
  const { restrict, coach, hint, summaryButtons, react, watchers } = props;
  const h = s.hand;
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const who = s.winner ?? a;
  const text = statusText(s, isHuman, single, me);
  const won = s.winner !== null && (!single || s.winner === me);
  const av = a !== null && canAct && h.phase !== 'over' ? (restrict ? restrict(available(s, a)) : available(s, a)) : null;
  const key = `${h.phase}-${s.log.length}`;
  return (
    <section className={`turn ${who !== null ? `p${who}` : ''} ${canAct || h.phase === 'over' ? 'mine' : 'waiting'}`}>
      <div className="turn-head">
        <button type="button" className="icon-btn" onClick={onMenu} aria-label="Menú" title="Menú">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div key={text} className={`prompt ${s.winner !== null ? (won ? 'prompt-win' : 'prompt-lose') : ''}`}>
          {text}
        </div>
        {onUndo && (
          <button type="button" className="icon-btn" onClick={onUndo} disabled={!canUndo} aria-label="Deshacer" title="Deshacer">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 7L4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-2" />
            </svg>
          </button>
        )}
        {watchers && <WatchersChip names={watchers} />}
        {react && <ReactButton onOpen={react.onOpen} cooling={react.cooling} />}
      </div>
      {coach && <div className="coach">{coach}</div>}
      {h.phase === 'over' ? (
        <HandSummary s={s} me={me} ready={ready} dispatch={dispatch} onRematch={onRematch} onSetup={onSetup} buttons={summaryButtons} />
      ) : (
        a !== null && av && <Actions key={key} s={s} p={a} av={av} dispatch={dispatch} hint={hint} />
      )}
    </section>
  );
}

interface ActionsProps {
  s: GameState;
  p: PlayerId;
  av: Available;
  dispatch: Props['dispatch'];
  hint: Action | null;
}

function Actions({ s, p, av, dispatch, hint }: ActionsProps) {
  const normal = isNormal(s);
  return (
    <ActionButtons
      av={av}
      mine={normal ? envidoOf(s.hand.dealt![p]) : null}
      falta={faltaPoints(s)}
      onAction={(a) => dispatch(p, a)}
      hint={hint}
    />
  );
}

/** Si dos acciones son la misma (para resaltar la sugerida). */
function sameAction(a: Action | null | undefined, b: Action): boolean {
  if (!a || a.type !== b.type) return false;
  if (a.type === 'envido' && b.type === 'envido') return a.call === b.call;
  if (a.type === 'declare' && b.type === 'declare') return a.points === b.points;
  return true;
}

/**
 * "Al mazo". Pedido 14/12/2026 (reporte: estaba pegado a Truco y se tocaba sin querer; Adriano: "Sí, así"): va abajo a
 * la izquierda, en el pie de la mano, lejos de los demás botones, y antes de irte pregunta "¿Te vas al mazo?" Sí / No.
 * En equipos es proponerlo: se van si los compañeros también quieren.
 */
export function MazoButton({ onMazo, hinted, team }: { onMazo: () => void; hinted?: boolean; team?: boolean }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className={`deck-btn mazo-btn${hinted ? ' hinted' : ''}`} onClick={() => setAsking(true)}>
        Al mazo
      </button>
      {asking &&
        createPortal(
          <div className="modal update-modal" onClick={(e) => e.target === e.currentTarget && setAsking(false)}>
            <div className="update-notice mazo-ask" role="alertdialog" aria-modal="true" aria-labelledby="mazo-ask-title">
              <h2 id="mazo-ask-title">¿Te vas al mazo?</h2>
              {team && <p>Se van si tus compañeros también quieren.</p>}
              <div className="mazo-ask-buttons">
                <button
                  type="button"
                  className="btn btn-no"
                  onClick={() => {
                    setAsking(false);
                    onMazo();
                  }}
                >
                  Sí
                </button>
                <button type="button" className="btn btn-mazo" onClick={() => setAsking(false)}>
                  No
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Botones de lo que se puede hacer (sin "Al mazo", que va al pie de la mano: MazoButton). Orden de lectura (Adriano,
 * 14/12/2026, "La 2"): Quiero y No quiero primero a la izquierda, el envido como se lee (Envido · Real · Falta) y Truco
 * siempre a la derecha, bajo el pulgar. Truco normal (mine = tus tantos): "Tengo N" dice la verdad; "Mentir" deja elegir
 * otro número (si ganás con una mentira, al mostrar perdés el envido, pero le da información falsa al rival para el truco).
 */
export function ActionButtons({
  av,
  mine,
  falta,
  onAction,
  hint,
}: {
  av: Available;
  mine: number | null;
  falta: number;
  onAction: (a: Action) => void;
  /** Jugada sugerida (consejos y lecciones). */
  hint?: Action | null;
}) {
  const go = (a: Action) => () => onAction(a);
  const hl = (a: Action) => (sameAction(hint, a) ? ' hinted' : '');
  const buttons: ReactElement[] = [];
  const normal = mine !== null;
  const [lying, setLying] = useState(false);
  const declare = normal ? av.declareOptions.filter((n) => n === mine) : av.declareOptions;
  const lies = normal ? av.declareOptions.filter((n) => n !== mine) : [];

  if (lying)
    return (
      <div className="actions">
        <p className="lie-hint">Elegí qué decir. Si ganás con una mentira, al mostrar perdés el envido.</p>
        <div className="declare-grid">
          {lies.map((n) => (
            <button key={n} className="btn btn-num" onClick={go({ type: 'declare', points: n })}>
              {n}
            </button>
          ))}
        </div>
        <div className="buttons">
          <button className="btn btn-mazo" onClick={() => setLying(false)}>
            Volver
          </button>
        </div>
      </div>
    );
  if (av.flor)
    buttons.push(
      <button key="f" className={`btn btn-flor${hl({ type: 'flor' })}`} onClick={go({ type: 'flor' })}>
        Flor
      </button>,
    );
  if (av.quiero)
    buttons.push(
      <button key="q" className={`btn btn-yes${hl({ type: 'quiero' })}`} onClick={go({ type: 'quiero' })}>
        Quiero
      </button>,
    );
  if (av.noQuiero)
    buttons.push(
      <button key="nq" className={`btn btn-no${hl({ type: 'noQuiero' })}`} onClick={go({ type: 'noQuiero' })}>
        No quiero
      </button>,
    );
  for (const n of normal ? declare : [])
    buttons.push(
      <button key="d" className={`btn btn-yes${hl({ type: 'declare', points: n })}`} onClick={go({ type: 'declare', points: n })}>
        Tengo {n}
      </button>,
    );
  if (lies.length > 0)
    buttons.push(
      <button key="lie" className="btn btn-lie" onClick={() => setLying(true)}>
        Mentir
      </button>,
    );
  if (av.sonBuenas)
    buttons.push(
      <button key="sb" className={`btn btn-no${hl({ type: 'sonBuenas' })}`} onClick={go({ type: 'sonBuenas' })}>
        Son buenas
      </button>,
    );
  if (av.noLlego)
    buttons.push(
      <button key="nl" className="btn btn-no" onClick={go({ type: 'noLlego' })}>
        No llego
      </button>,
    );
  for (const c of av.envido) {
    buttons.push(
      <button key={c} className={`btn btn-envido${hl({ type: 'envido', call: c })}`} onClick={go({ type: 'envido', call: c })}>
        {ENVIDO_SHORT[c]}
        {c === 'falta' && <small> {falta}</small>}
      </button>,
    );
  }
  if (av.truco)
    buttons.push(
      <button key="t" className={`btn btn-truco${hl({ type: 'truco' })}`} onClick={go({ type: 'truco' })}>
        {TRUCO_SHORT[av.truco]}
      </button>,
    );

  return (
    <div className="actions">
      {!normal && declare.length > 0 && (
        <div className="declare-grid">
          {declare.map((n) => (
            <button key={n} className="btn btn-num" onClick={go({ type: 'declare', points: n })}>
              {n}
            </button>
          ))}
        </div>
      )}
      {buttons.length > 0 && <div className="buttons">{buttons}</div>}
    </div>
  );
}

interface SummaryProps {
  s: GameState;
  me: PlayerId;
  ready: boolean[] | null;
  dispatch: Props['dispatch'];
  onRematch: () => void;
  onSetup: () => void;
  buttons?: ReactNode;
}

function HandSummary({ s, me, ready, dispatch, onRematch, onSetup, buttons: custom }: SummaryProps) {
  const h = s.hand;
  const rival = nameOf(s, (1 - me) as PlayerId);
  // En red pasan a la siguiente mano cuando tocaron los dos.
  const waiting = !!ready?.[me];
  const rivalReady = !!ready && ready[1 - me] && !waiting;
  const awards = (
    [
      ['flor', h.florAward ?? null],
      ['envido', h.envidoAward],
      ['truco', h.trucoAward],
    ] as const
  ).filter(([, x]) => x !== null) as unknown as ['flor' | 'envido' | 'truco', NonNullable<typeof h.trucoAward>][];
  return (
    <div className="summary">
      <ul>
        {awards.map(([kind, x], i) => (
          <li key={kind} className={`p${x.player} ${h.scored.includes(kind) ? '' : 'not-scored'}`} style={{ animationDelay: `${i * 120}ms` }}>
            <span className="award-pts">+{x.points}</span>
            <span className="award-text">
              <strong>{nameOf(s, x.player)}</strong> ·{' '}
              {kind === 'truco' && x.reason === 'mano'
                ? h.trucoLevel > 0
                  ? `ganó el ${TRUCO_NAMES[h.trucoLevel]}`
                  : 'ganó la mano'
                : x.reason}
              {!h.scored.includes(kind) && ' · no se suma: la partida ya se definió'}
            </span>
          </li>
        ))}
      </ul>
      {h.coin != null && <p className="coin">🪙 Quedaron iguales: se tiró una moneda y salió {nameOf(s, h.coin)}.</p>}
      {rivalReady && <p className="ready-hint">{rival} ya está listo.</p>}
      {custom ? (
        <div className="buttons">{custom}</div>
      ) : (
        <div className="buttons">
          {waiting ? (
            <button className="btn btn-primary" disabled>
              Esperando a {rival}…
            </button>
          ) : s.winner === null ? (
            <button className="btn btn-primary" onClick={() => dispatch(h.mano, { type: 'nextHand' })}>
              Siguiente mano
            </button>
          ) : (
            <button className="btn btn-primary" onClick={onRematch}>
              Revancha
            </button>
          )}
          {s.winner !== null && (
            <button className="btn btn-mazo" onClick={onSetup}>
              {ready ? 'Salir de la sala' : 'Cambiar opciones'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface PoolProps {
  s: GameState;
  me: PlayerId;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  av: ReturnType<typeof available> | null;
  selected: CardId | null;
  onCard: (id: CardId) => void;
  onConfirm: () => void;
  onCancel: () => void;
  hint?: CardId | null;
  /** "Al mazo" (abajo a la izquierda), si ahora se puede. */
  mazo: ReactElement | null;
}

function OrderSeg({ prefs, onPrefs, label }: { prefs: UiPrefs; onPrefs: (p: UiPrefs) => void; label: string }) {
  const byPower = prefs.poolOrder === 'fuerza';
  return (
    <div className="seg" role="group" aria-label={label}>
      <button type="button" className={byPower ? '' : 'on'} onClick={() => onPrefs({ ...prefs, poolOrder: 'palo' })}>
        Por palo
      </button>
      <button type="button" className={byPower ? 'on' : ''} onClick={() => onPrefs({ ...prefs, poolOrder: 'fuerza' })}>
        Por fuerza
      </button>
    </div>
  );
}

function ConfirmBar({ verb = 'Tirar', selected, onConfirm, onCancel }: { verb?: string; selected: CardId; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="confirm-bar">
      <button type="button" className="btn btn-primary" onClick={onConfirm}>
        {verb} el {cardName(selected)}
      </button>
      <button type="button" className="btn btn-mazo" onClick={onCancel} aria-label="Cancelar">
        ✕
      </button>
    </div>
  );
}

/** Elección libre: las 40 cartas a la vista. */
function Pool({ s, prefs, onPrefs, av, selected, onCard, onConfirm, onCancel, mazo }: PoolProps) {
  const h = s.hand;
  const byPower = prefs.poolOrder === 'fuerza';
  const selectable = new Set<CardId>([...(av?.playableCards ?? []), ...(av?.completableCards ?? [])]);
  const choosing = h.phase === 'play' || h.phase === 'complete';
  const inPool = new Set(s.pool);
  return (
    <section className="pool">
      {selected ? (
        <ConfirmBar
          verb={h.phase === 'complete' ? 'Completar con' : 'Tirar'}
          selected={selected}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      ) : (
        <div className="pool-head">
          <h3>
            Pozo <small>{s.pool.length} cartas</small>
          </h3>
          <OrderSeg prefs={prefs} onPrefs={onPrefs} label="Orden del pozo" />
        </div>
      )}
      <div className="pool-body">
        <div className="pool-grid">
          {(byPower ? BY_POWER : BY_SUIT).map((id) => {
            const used = !inPool.has(id);
            return (
              <CardView
                key={id}
                id={id}
                showCost={s.config.budget !== null}
                showPower={byPower}
                used={used}
                chosen={selected === id}
                selectable={selectable.has(id)}
                dimmed={!used && choosing && !selectable.has(id)}
                onClick={() => onCard(id)}
              />
            );
          })}
        </div>
      </div>
      {mazo && <div className="pool-foot">{mazo}</div>}
    </section>
  );
}

/** El mazo del truco normal: qué cartas ya salieron (las tuyas con borde). */
interface TrackerProps {
  pool: CardId[];
  mine: CardId[];
  persistent: boolean;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onClose?: () => void;
}

function Tracker({ pool, mine: mineList, persistent, prefs, onPrefs, onClose }: TrackerProps) {
  const byPower = prefs.poolOrder === 'fuerza';
  const inPool = new Set(pool);
  const mine = new Set(mineList);
  return (
    <div className="tracker">
      <div className="pool-head tracker-head">
        <h3>
          Mazo <small>{persistent ? `quedan ${pool.length}` : `salieron ${40 - pool.length} esta mano`}</small>
        </h3>
        <OrderSeg prefs={prefs} onPrefs={onPrefs} label="Orden del mazo" />
        {onClose && (
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar el mazo">
            ✕
          </button>
        )}
      </div>
      <div className="pool-body">
        <div className="pool-grid">
          {(byPower ? BY_POWER : BY_SUIT).map((id) => (
            <CardView key={id} id={id} showPower={byPower} used={!inPool.has(id)} mine={mine.has(id)} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Truco normal: tus cartas grandes y el mazo (siempre visible o con un botón, según Ajustes). */
function HandPanel(props: PoolProps) {
  const { s, me, prefs, onPrefs, av, selected, onCard, onConfirm, onCancel } = props;
  return (
    <CardsPanel
      hand={s.hand.hands?.[me] ?? []}
      dealt={s.hand.dealt?.[me] ?? []}
      flor={!!s.config.flor}
      pool={s.pool}
      persistent={s.config.persistentDeck}
      playable={av?.playableCards ?? []}
      prefs={prefs}
      onPrefs={onPrefs}
      selected={selected}
      onCard={onCard}
      onConfirm={onConfirm}
      onCancel={onCancel}
      hint={props.hint}
      round={s.hand.number}
      mazo={props.mazo}
    />
  );
}

export interface CardsPanelProps {
  hand: CardId[];
  dealt: CardId[];
  flor: boolean;
  pool: CardId[];
  persistent: boolean;
  playable: CardId[];
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  selected: CardId | null;
  onCard: (id: CardId) => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** Botones extra al pie (señas). */
  extra?: ReactElement | null;
  /** "Al mazo", a la izquierda del pie (lejos de los botones de cantar). */
  mazo?: ReactElement | null;
  /** Carta sugerida (consejos y lecciones). */
  hint?: CardId | null;
  /** Número de mano: con otra mano las cartas se vuelven a repartir aunque repita alguna. */
  round?: number;
}

export function CardsPanel(props: CardsPanelProps) {
  const { hand, dealt, pool, persistent, prefs, onPrefs, selected, onCard, onConfirm, onCancel, extra } = props;
  const [deckOpen, setDeckOpen] = useState(false);
  const playable = new Set(props.playable);
  const flor = props.flor && hasFlor(dealt);
  const visible = prefs.deckView === 'visible';
  const tracker = { pool, mine: hand, persistent, prefs, onPrefs };
  return (
    <section className={`hand-panel ${visible ? 'deck-visible' : ''}`}>
      <div className="hand-body">
        <div className="hand-cards">
          {hand.map((id, i) => (
            <CardView
              key={`${props.round ?? ''}-${id}`}
              id={id}
              size="hand"
              className={`deal${props.hint === id && playable.has(id) ? ' hinted' : ''}`}
              style={{ '--deal': `${i * 80}ms` } as CSSProperties}
              cover
              showPower={prefs.poolOrder === 'fuerza'}
              selectable={playable.has(id)}
              chosen={selected === id}
              onClick={() => onCard(id)}
            />
          ))}
          {hand.length === 0 && <span className="hand-empty">Ya tiraste todas</span>}
        </div>
      </div>
      {selected ? (
        <ConfirmBar selected={selected} onConfirm={onConfirm} onCancel={onCancel} />
      ) : (
        <div className="hand-foot">
          {props.mazo}
          {dealt.length > 0 && (
            <span className="hand-info">
              Envido <b>{envidoOf(dealt)}</b>
              {flor && (
                <>
                  {' '}
                  · Flor <b>{florValue(dealt)}</b>
                </>
              )}
            </span>
          )}
          {extra}
          {!visible && (
            <button type="button" className="deck-btn" onClick={() => setDeckOpen(true)} aria-label={`Ver el mazo (${pool.length})`}>
              <CardBack />
              <span className="deck-word">Mazo</span> <b>{pool.length}</b>
            </button>
          )}
        </div>
      )}
      {visible && <Tracker {...tracker} />}
      {!visible && deckOpen && (
        <div className="sheet-backdrop" onClick={() => setDeckOpen(false)}>
          <div className="sheet deck-sheet" role="dialog" aria-label="Mazo" onClick={(e) => e.stopPropagation()}>
            <Tracker {...tracker} onClose={() => setDeckOpen(false)} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Consejos: qué conviene hacer y por qué (undefined = todavía lo está pensando). */
export function CoachTip({ advice, onOff }: { advice: { label: string; reason: string } | null | undefined; onOff: () => void }) {
  return (
    <>
      <span className="coach-icon" aria-hidden="true">
        💡
      </span>
      <p>
        {advice ? (
          <>
            <b>{advice.label}.</b> {advice.reason}
          </>
        ) : advice === null ? (
          'Esta vez no tengo consejo.'
        ) : (
          <span className="coach-wait">Pensando un consejo…</span>
        )}
      </p>
      <button type="button" className="coach-off" onClick={onOff} aria-label="Apagar consejos" title="Apagar consejos">
        ✕
      </button>
    </>
  );
}
