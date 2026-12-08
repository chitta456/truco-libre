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
  type CardId,
  type EnvidoCall,
  type GameState,
  type PlayerId,
} from '../engine';
import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { eventsBetween, type GameEvent } from '../audio/events';
import { CardBack, CardView, EmptySlot } from './CardView';
import { Fosforos } from './Fosforos';
import type { UiPrefs } from './prefs';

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
  ready?: [boolean, boolean] | null;
}

const BY_SUIT: CardId[] = SUITS.flatMap((suit) => FULL_DECK.filter((id) => suitOf(id) === suit));
const BY_POWER: CardId[] = [...FULL_DECK].sort(
  (a, b) => power(b) - power(a) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)),
);

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Nombres cortos para botones y fichas. */
const TRUCO_SHORT = ['', 'Truco', 'Retruco', 'Vale 4'] as const;
const ENVIDO_SHORT: Record<EnvidoCall, string> = { envido: 'Envido', real: 'Real', falta: 'Falta' };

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
interface Bubble {
  id: number;
  player: PlayerId;
  text: string;
  kind: 'truco' | 'envido' | 'flor' | 'yes' | 'no' | 'tantos' | 'mazo';
}

function bubbleOf(e: GameEvent): Omit<Bubble, 'id'> | null {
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

export function GameView({ s, dispatch, isHuman, prefs, onPrefs, onRematch, onSetup, onMenu, onUndo, canUndo, me: local, ready }: Props) {
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const av = canAct ? available(s, a) : null;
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
  };

  return (
    <div className={`game ${isNormal(s) ? 'mode-normal' : 'mode-libre'}`}>
      <Mesa s={s} me={me} isHuman={isHuman} bubbles={bubbles} />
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
      />
      {isNormal(s) ? <HandPanel {...cards} /> : <Pool {...cards} />}
    </div>
  );
}

/** La mesa: abajo vos (o el jugador 1 si juegan los dos en el mismo dispositivo), arriba el rival; a la derecha, el tanteador. */
function Mesa({ s, me, isHuman, bubbles }: { s: GameState; me: PlayerId; isHuman: (p: PlayerId) => boolean; bubbles: Bubble[] }) {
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
  return (
    <section className="mesa">
      <div className="mesa-cards">
        <div className="mesa-grid" style={{ '--cols': hasComp ? 4 : 3 } as CSSProperties}>
          {row(rival, 'top')}
          {[0, 1, 2].map(result)}
          {hasComp && <div className="baza-result baza-label">{isNormal(s) ? 'mostró' : 'completó'}</div>}
          {row(me, 'bottom')}
        </div>
        {bubble(rival, 'top')}
        {bubble(me, 'bottom')}
      </div>
      <ScorePanel s={s} me={me} isHuman={isHuman} />
    </section>
  );
}

/** Tanteador: puntos grandes, fósforos, quién es mano, a quién le toca y lo que se cantó. */
function ScorePanel({ s, me, isHuman }: { s: GameState; me: PlayerId; isHuman: (p: PlayerId) => boolean }) {
  const h = s.hand;
  const e = h.envido;
  const a = actor(s);
  const b = s.config.budget;
  const normal = isNormal(s);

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

  const block = (p: PlayerId, where: 'top' | 'bottom') => {
    const active = a === p && s.winner === null;
    const d = e.declarations[p];
    const tags: ReactElement[] = [];
    if (h.florSung?.[p]) tags.push(<span key="f" className="tag tag-flor">flor</span>);
    if (d !== null) tags.push(<span key="d" className="tag">{d === 'buenas' ? 'son buenas' : `dijo ${d}`}</span>);
    if (!normal && (e.status === 'accepted' || e.status === 'declaring'))
      tags.push(<span key="tt" className="tag">tiene {currentTantos(s, p)}</span>);
    if (b) tags.push(<span key="b" className="tag" title={b.mode === 'recharge' ? `Fichas (tope ${b.cap})` : 'Fichas'}>🔸{s.fichas[p]}</span>);
    const left = normal && p !== me && h.phase !== 'over' ? 3 - h.played[p].length : 0;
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
          {left > 0 && (
            <span className="backs" aria-label={`Le quedan ${left} cartas`}>
              {Array.from({ length: left }, (_, i) => (
                <CardBack key={i} />
              ))}
            </span>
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
  ready: [boolean, boolean] | null;
  dispatch: Props['dispatch'];
  onRematch: () => void;
  onSetup: () => void;
  onMenu: () => void;
  onUndo: (() => void) | null;
  canUndo: boolean;
}

/** Qué pasa y qué podés hacer, todo junto. */
function TurnPanel({ s, isHuman, single, me, ready, dispatch, onRematch, onSetup, onMenu, onUndo, canUndo }: PanelProps) {
  const h = s.hand;
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const who = s.winner ?? a;
  const text = statusText(s, isHuman, single, me);
  const won = s.winner !== null && (!single || s.winner === me);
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
      </div>
      {h.phase === 'over' ? (
        <HandSummary s={s} me={me} ready={ready} dispatch={dispatch} onRematch={onRematch} onSetup={onSetup} />
      ) : (
        canAct && <Actions key={`${h.phase}-${s.log.length}`} s={s} p={a} dispatch={dispatch} />
      )}
    </section>
  );
}

function Actions({ s, p, dispatch }: { s: GameState; p: PlayerId; dispatch: Props['dispatch'] }) {
  const av = available(s, p);
  const go = (a: Action) => () => dispatch(p, a);
  const buttons: ReactElement[] = [];
  const normal = isNormal(s);
  const [lying, setLying] = useState(false);
  // Truco normal: "Tengo N" dice la verdad; "Mentir" deja elegir otro número (si ganás con una mentira, al mostrar
  // perdés el envido, pero le da información falsa al rival para el truco).
  const mine = normal ? envidoOf(s.hand.dealt![p]) : null;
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
      <button key="f" className="btn btn-flor" onClick={go({ type: 'flor' })}>
        Flor
      </button>,
    );
  for (const n of normal ? declare : [])
    buttons.push(
      <button key="d" className="btn btn-yes" onClick={go({ type: 'declare', points: n })}>
        Tengo {n}
      </button>,
    );
  if (lies.length > 0)
    buttons.push(
      <button key="lie" className="btn btn-lie" onClick={() => setLying(true)}>
        Mentir
      </button>,
    );
  if (av.quiero)
    buttons.push(
      <button key="q" className="btn btn-yes" onClick={go({ type: 'quiero' })}>
        Quiero
      </button>,
    );
  if (av.noQuiero)
    buttons.push(
      <button key="nq" className="btn btn-no" onClick={go({ type: 'noQuiero' })}>
        No quiero
      </button>,
    );
  if (av.sonBuenas)
    buttons.push(
      <button key="sb" className="btn btn-no" onClick={go({ type: 'sonBuenas' })}>
        Son buenas
      </button>,
    );
  if (av.noLlego)
    buttons.push(
      <button key="nl" className="btn btn-no" onClick={go({ type: 'noLlego' })}>
        No llego
      </button>,
    );
  if (av.truco)
    buttons.push(
      <button key="t" className="btn btn-truco" onClick={go({ type: 'truco' })}>
        {TRUCO_SHORT[av.truco]}
      </button>,
    );
  for (const c of av.envido) {
    buttons.push(
      <button key={c} className="btn btn-envido" onClick={go({ type: 'envido', call: c })}>
        {ENVIDO_SHORT[c]}
        {c === 'falta' && <small> {faltaPoints(s)}</small>}
      </button>,
    );
  }
  if (av.mazo)
    buttons.push(
      <button key="m" className="btn btn-mazo" onClick={go({ type: 'mazo' })}>
        Al mazo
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
  ready: [boolean, boolean] | null;
  dispatch: Props['dispatch'];
  onRematch: () => void;
  onSetup: () => void;
}

function HandSummary({ s, me, ready, dispatch, onRematch, onSetup }: SummaryProps) {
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

function ConfirmBar({ s, selected, onConfirm, onCancel }: { s: GameState; selected: CardId; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="confirm-bar">
      <button type="button" className="btn btn-primary" onClick={onConfirm}>
        {s.hand.phase === 'complete' ? 'Completar con' : 'Tirar'} el {cardName(selected)}
      </button>
      <button type="button" className="btn btn-mazo" onClick={onCancel} aria-label="Cancelar">
        ✕
      </button>
    </div>
  );
}

/** Elección libre: las 40 cartas a la vista. */
function Pool({ s, prefs, onPrefs, av, selected, onCard, onConfirm, onCancel }: PoolProps) {
  const h = s.hand;
  const byPower = prefs.poolOrder === 'fuerza';
  const selectable = new Set<CardId>([...(av?.playableCards ?? []), ...(av?.completableCards ?? [])]);
  const choosing = h.phase === 'play' || h.phase === 'complete';
  const inPool = new Set(s.pool);
  return (
    <section className="pool">
      {selected ? (
        <ConfirmBar s={s} selected={selected} onConfirm={onConfirm} onCancel={onCancel} />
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
    </section>
  );
}

/** El mazo del truco normal: qué cartas ya salieron (las tuyas con borde). */
function Tracker({ s, me, prefs, onPrefs, onClose }: Pick<PoolProps, 's' | 'me' | 'prefs' | 'onPrefs'> & { onClose?: () => void }) {
  const byPower = prefs.poolOrder === 'fuerza';
  const inPool = new Set(s.pool);
  const mine = new Set(s.hand.hands?.[me] ?? []);
  return (
    <div className="tracker">
      <div className="pool-head tracker-head">
        <h3>
          Mazo <small>{s.config.persistentDeck ? `quedan ${s.pool.length}` : `salieron ${40 - s.pool.length} esta mano`}</small>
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
  const { s, me, prefs, av, selected, onCard, onConfirm, onCancel } = props;
  const [deckOpen, setDeckOpen] = useState(false);
  const h = s.hand;
  const hand = h.hands?.[me] ?? [];
  const dealt = h.dealt?.[me] ?? [];
  const playable = new Set(av?.playableCards ?? []);
  const flor = s.config.flor && hasFlor(dealt);
  const visible = prefs.deckView === 'visible';
  return (
    <section className={`hand-panel ${visible ? 'deck-visible' : ''}`}>
      <div className="hand-body">
        <div className="hand-cards">
          {hand.map((id, i) => (
            <CardView
              key={id}
              id={id}
              size="hand"
              className="deal"
              style={{ animationDelay: `${i * 90}ms` }}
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
        <ConfirmBar s={s} selected={selected} onConfirm={onConfirm} onCancel={onCancel} />
      ) : (
        <div className="hand-foot">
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
          {!visible && (
            <button type="button" className="deck-btn" onClick={() => setDeckOpen(true)}>
              <CardBack />
              Mazo <b>{s.pool.length}</b>
            </button>
          )}
        </div>
      )}
      {visible && <Tracker {...props} />}
      {!visible && deckOpen && (
        <div className="sheet-backdrop" onClick={() => setDeckOpen(false)}>
          <div className="sheet deck-sheet" onClick={(e) => e.stopPropagation()}>
            <Tracker {...props} onClose={() => setDeckOpen(false)} />
          </div>
        </div>
      )}
    </section>
  );
}
