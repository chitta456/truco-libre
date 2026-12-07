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
  type GameState,
  type PlayerId,
} from '../engine';
import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { CardView, EmptySlot } from './CardView';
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
  /** El jugador de este dispositivo cuando hay uno solo (contra la compu o en red); null = los dos en el mismo. */
  me: PlayerId | null;
  /** En red: quién ya tocó "Siguiente mano" / "Revancha". */
  ready?: [boolean, boolean] | null;
}

const PLAYERS: PlayerId[] = [0, 1];
const BY_SUIT: CardId[] = SUITS.flatMap((suit) => FULL_DECK.filter((id) => suitOf(id) === suit));
const BY_POWER: CardId[] = [...FULL_DECK].sort(
  (a, b) => power(b) - power(a) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)),
);

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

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

function shortVariant(s: GameState): string {
  const c = s.config;
  if (isNormal(s)) return `Normal${c.flor ? ' con flor' : ''} · a ${c.target}${c.exact ? ' exacto' : ''}`;
  const v = c.budget && c.persistentDeck ? 'A+C' : c.budget ? 'A' : c.persistentDeck ? 'C' : 'Original';
  return `${v} · a ${c.target}${c.exact ? ' exacto' : ''}`;
}

function statusText(s: GameState, isHuman: (p: PlayerId) => boolean, single: boolean): string {
  const h = s.hand;
  const a = actor(s);
  if (s.winner !== null) return `¡Ganó ${nameOf(s, s.winner)}!`;
  if (a === null) return `Fin de la mano ${h.number}`;
  const n = nameOf(s, a);
  const truco = h.pendingTruco && `${nameOf(s, h.pendingTruco.caller)} canta ${TRUCO_NAMES[h.pendingTruco.level]}`;
  const envido =
    h.envido.lastCaller !== null &&
    `${nameOf(s, h.envido.lastCaller)} canta ${h.envido.calls.map((c) => ENVIDO_NAMES[c]).join(' + ')}`;
  if (!isHuman(a)) {
    switch (h.phase) {
      case 'respondTruco':
        return `${truco}. ${n} está pensando…`;
      case 'respondEnvido':
        return `${envido}. ${n} está pensando…`;
      case 'declare':
        return `${n} está pensando sus tantos…`;
      case 'complete':
        return `${n} está completando sus tantos…`;
      default:
        return `${n} está pensando…`;
    }
  }
  // Si hay una sola persona en el dispositivo no hace falta decir a quién le toca.
  const vsAi = single;
  const you = vsAi ? '' : `${n}: `;
  const normal = isNormal(s);
  switch (h.phase) {
    case 'play':
      if (normal) return 'Te toca: tirá una carta';
      return vsAi ? 'Te toca: elegí una carta del pozo' : `${n}: elegí una carta del pozo`;
    case 'respondTruco':
      return `${truco}. ${you}¿Querés?`;
    case 'respondEnvido':
      return `${envido}. ${you}¿Querés?`;
    case 'declare':
      if (a === h.mano)
        return normal ? 'Decí tus tantos (se muestran al final)' : `${you}Declará tus tantos (después los tenés que demostrar)`;
      return `${nameOf(s, h.mano)} dice ${h.envido.declarations[h.mano]}. ${you}¿Más o son buenas?`;
    case 'complete':
      return `${you}Tenés ${currentTantos(s, a)} y dijiste ${h.envido.declared}: completá con cartas del pozo`;
    case 'over':
      return `Fin de la mano ${h.number}`;
  }
}

export function GameView({ s, dispatch, isHuman, prefs, onPrefs, onRematch, onSetup, me: local, ready }: Props) {
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const av = canAct ? available(s, a) : null;
  const [selected, setSelected] = useState<CardId | null>(null);
  const me: PlayerId = local ?? 0;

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
    <div className="game">
      <Scoreboard s={s} me={me} />
      <Mesa s={s} me={me} />
      <TurnPanel
        s={s}
        isHuman={isHuman}
        single={local !== null}
        me={me}
        ready={ready ?? null}
        dispatch={dispatch}
        onRematch={onRematch}
        onSetup={onSetup}
      />
      {isNormal(s) ? <HandPanel {...cards} /> : <Pool {...cards} />}
    </div>
  );
}

/** Vos siempre a la izquierda. */
function Scoreboard({ s, me }: { s: GameState; me: PlayerId }) {
  const h = s.hand;
  const b = s.config.budget;
  const player = (p: PlayerId) => (
    <div className={`player p${p} ${actor(s) === p ? 'active' : ''}`}>
      <div className="player-name">
        <span className="ellipsis">{nameOf(s, p)}</span>
        {h.mano === p && <span className="badge">mano</span>}
      </div>
      <div className="player-score">
        {s.scores[p]}
        <small>/{s.config.target}</small>
        {b && (
          <span className="player-fichas" title={b.mode === 'recharge' ? `Fichas (tope ${b.cap})` : 'Fichas'}>
            🔸{s.fichas[p]}
          </span>
        )}
      </div>
    </div>
  );
  return (
    <section className="scoreboard">
      {player(me)}
      <div className="meta" title={variantLabel(s)}>
        <strong>Mano {h.number}</strong>
        <span>{shortVariant(s)}</span>
      </div>
      {player((1 - me) as PlayerId)}
    </section>
  );
}

/** La mesa: abajo vos (o el jugador 1 si juegan los dos en el mismo dispositivo), arriba el rival. */
function Mesa({ s, me }: { s: GameState; me: PlayerId }) {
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
    if (r === 'parda') return <div key={i} className="baza-result">parda</div>;
    return (
      <div key={i} className={`baza-result p${r}`}>
        {r === me ? '▼' : '▲'}
      </div>
    );
  };
  const row = (p: PlayerId) => (
    <>
      <div className={`mesa-name p${p} ${actor(s) === p ? 'active' : ''}`}>
        <span className="ellipsis">{nameOf(s, p)}</span>
      </div>
      {[0, 1, 2].map((i) => {
        const id = h.played[p][i];
        return (
          <div key={i} className={`slot ${h.bazas[i] === p ? `won p${p}` : ''}`}>
            {id ? <CardView id={id} size="table" /> : <EmptySlot />}
          </div>
        );
      })}
      {hasComp && (
        <div className="slot completion">
          {extra(p).map((id) => <CardView key={id} id={id} size="table" />)}
        </div>
      )}
    </>
  );
  return (
    <section className="mesa">
      <div className="mesa-grid" style={{ '--cols': hasComp ? 4 : 3 } as CSSProperties}>
        {row(rival)}
        <div />
        {[0, 1, 2].map(result)}
        {hasComp && <div className="baza-result">{isNormal(s) ? 'mostró' : 'completó'}</div>}
        {row(me)}
      </div>
      <Bets s={s} />
    </section>
  );
}

function Bets({ s }: { s: GameState }) {
  const h = s.hand;
  const e = h.envido;
  const truco =
    h.trucoLevel === 0
      ? 'Sin cantar · vale 1'
      : `${cap(TRUCO_NAMES[h.trucoLevel])} · vale ${trucoValue(h.trucoLevel)}` +
        (h.trucoHolder !== null && h.trucoLevel < 3 ? ` · puede subir ${nameOf(s, h.trucoHolder)}` : '');

  const lines: string[] = [];
  if (e.status !== 'none') {
    const calls = cap(e.calls.map((c) => ENVIDO_NAMES[c]).join(' + '));
    if (e.status === 'pending') lines.push(`${calls}: esperando respuesta`);
    else if (e.status === 'rejected') lines.push(`${calls}: no querido`);
    else {
      lines.push(`${calls} · vale ${e.points}`);
      for (const p of [h.mano, 1 - h.mano] as PlayerId[]) {
        const d = e.declarations[p];
        if (d !== null) lines.push(`${nameOf(s, p)}: ${d === 'buenas' ? 'son buenas' : d}`);
      }
      if (e.winner !== null)
        lines.push(
          isNormal(s)
            ? `${nameOf(s, e.winner)} lo muestra al final`
            : `${nameOf(s, e.winner)} tiene que llegar a ${e.declared}`,
        );
    }
  }

  return (
    <aside className="bets">
      <div className="bet">
        <span className="bet-kind">Truco</span>
        {truco}
      </div>
      <div className="bet">
        <span className="bet-kind">Envido</span>
        {lines.length === 0 ? 'Sin cantar' : lines.map((l) => <div key={l}>{l}</div>)}
      </div>
      {s.config.flor && isNormal(s) && (
        <div className="bet">
          <span className="bet-kind">Flor</span>
          {PLAYERS.filter((p) => h.florSung?.[p])
            .map((p) => `${nameOf(s, p)} cantó flor`)
            .join(' · ') || 'Nadie cantó'}
        </div>
      )}
      {!isNormal(s) && (e.status === 'accepted' || e.status === 'declaring') && (
        <div className="bet">
          <span className="bet-kind">Tantos con lo tirado</span>
          {PLAYERS.map((p) => `${nameOf(s, p)} ${currentTantos(s, p)}`).join(' · ')}
        </div>
      )}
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
}

/** Qué pasa y qué podés hacer, todo junto. */
function TurnPanel({ s, isHuman, single, me, ready, dispatch, onRematch, onSetup }: PanelProps) {
  const h = s.hand;
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const who = s.winner ?? a;
  const last = s.log[s.log.length - 1];
  // Lo último que pasó (por ejemplo, qué tiró el rival), salvo que ya lo diga el mensaje principal.
  const showLast = (h.phase === 'play' || h.phase === 'complete') && s.log.length > 1 && !last.startsWith('Mano ');
  return (
    <section className={`turn ${who !== null ? `p${who}` : ''} ${canAct || h.phase === 'over' ? 'mine' : 'waiting'}`}>
      <div className="prompt">{statusText(s, isHuman, single)}</div>
      {showLast && <div className="last-action">{last}</div>}
      {h.phase === 'over' ? (
        <HandSummary s={s} me={me} ready={ready} dispatch={dispatch} onRematch={onRematch} onSetup={onSetup} />
      ) : (
        canAct && <Actions s={s} p={a} dispatch={dispatch} />
      )}
    </section>
  );
}

function Actions({ s, p, dispatch }: { s: GameState; p: PlayerId; dispatch: Props['dispatch'] }) {
  const av = available(s, p);
  const go = (a: Action) => () => dispatch(p, a);
  const buttons: ReactElement[] = [];
  const normal = isNormal(s);
  // En el truco normal se dice lo que se tiene (si no, al mostrar se pierde el envido).
  const mine = normal ? envidoOf(s.hand.dealt![p]) : null;
  const declare = normal ? av.declareOptions.filter((n) => n === mine) : av.declareOptions;
  if (av.flor)
    buttons.push(
      <button key="f" className="call flor" onClick={go({ type: 'flor' })}>
        Flor
      </button>,
    );
  for (const n of normal ? declare : [])
    buttons.push(
      <button key="d" className="yes" onClick={go({ type: 'declare', points: n })}>
        Tengo {n}
      </button>,
    );
  if (av.quiero) buttons.push(<button key="q" className="yes" onClick={go({ type: 'quiero' })}>Quiero</button>);
  if (av.noQuiero) buttons.push(<button key="nq" className="no" onClick={go({ type: 'noQuiero' })}>No quiero</button>);
  if (av.truco)
    buttons.push(
      <button key="t" className="call" onClick={go({ type: 'truco' })}>
        {cap(TRUCO_NAMES[av.truco])}
      </button>,
    );
  for (const c of av.envido) {
    buttons.push(
      <button key={c} className="call envido" onClick={go({ type: 'envido', call: c })}>
        {cap(ENVIDO_NAMES[c])}
        {c === 'falta' && ` (${faltaPoints(s)})`}
      </button>,
    );
  }
  if (av.sonBuenas) buttons.push(<button key="sb" className="no" onClick={go({ type: 'sonBuenas' })}>Son buenas</button>);
  if (av.noLlego) buttons.push(<button key="nl" className="no" onClick={go({ type: 'noLlego' })}>No llego</button>);
  if (av.mazo) buttons.push(<button key="m" className="mazo" onClick={go({ type: 'mazo' })}>Irse al mazo</button>);

  return (
    <div className="actions">
      {!normal && declare.length > 0 && (
        <div className="declare-grid">
          {declare.map((n) => (
            <button key={n} onClick={go({ type: 'declare', points: n })}>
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
        {awards.map(([kind, x]) => (
          <li key={kind} className={h.scored.includes(kind) ? '' : 'not-scored'}>
            <strong>{nameOf(s, x.player)}</strong> +{x.points} · {x.reason}
            {!h.scored.includes(kind) && ' · no se suma: la partida ya se definió'}
          </li>
        ))}
      </ul>
      {h.coin != null && <p className="coin">🪙 Quedaron iguales: se tiró una moneda y salió {nameOf(s, h.coin)}.</p>}
      {rivalReady && <p className="ready-hint">{rival} ya está listo.</p>}
      <div className="buttons">
        {waiting ? (
          <button className="primary" disabled>
            Esperando a {rival}…
          </button>
        ) : s.winner === null ? (
          <button className="primary" onClick={() => dispatch(h.mano, { type: 'nextHand' })}>
            Siguiente mano
          </button>
        ) : (
          <button className="primary" onClick={onRematch}>
            Revancha
          </button>
        )}
        {s.winner !== null && <button onClick={onSetup}>{ready ? 'Salir de la sala' : 'Cambiar opciones'}</button>}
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

function Pool({ s, prefs, onPrefs, av, selected, onCard, onConfirm, onCancel }: PoolProps) {
  const h = s.hand;
  const byPower = prefs.poolOrder === 'fuerza';
  const selectable = new Set<CardId>([...(av?.playableCards ?? []), ...(av?.completableCards ?? [])]);
  const choosing = h.phase === 'play' || h.phase === 'complete';
  const inPool = new Set(s.pool);
  return (
    <section className="pool">
      {selected ? (
        <div className="pool-head confirm-bar">
          <button className="primary" onClick={onConfirm}>
            {h.phase === 'complete' ? 'Completar con' : 'Tirar'} el {cardName(selected)}
          </button>
          <button onClick={onCancel} aria-label="Cancelar">
            ✕
          </button>
        </div>
      ) : (
      <div className="pool-head">
        <h3>
          Pozo <small>{s.pool.length} cartas</small>
        </h3>
        <div className="seg" role="group" aria-label="Orden del pozo">
          <button className={byPower ? '' : 'on'} onClick={() => onPrefs({ ...prefs, poolOrder: 'palo' })}>
            Por palo
          </button>
          <button className={byPower ? 'on' : ''} onClick={() => onPrefs({ ...prefs, poolOrder: 'fuerza' })}>
            Por fuerza
          </button>
        </div>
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

/** Truco normal: tus cartas grandes arriba y, abajo, el mazo para ver qué cartas ya salieron. */
function HandPanel({ s, me, prefs, onPrefs, av, selected, onCard, onConfirm, onCancel }: PoolProps) {
  const h = s.hand;
  const hand = h.hands?.[me] ?? [];
  const dealt = h.dealt?.[me] ?? [];
  const playable = new Set(av?.playableCards ?? []);
  const byPower = prefs.poolOrder === 'fuerza';
  const inPool = new Set(s.pool);
  const mine = new Set(hand);
  const flor = s.config.flor && hasFlor(dealt);
  return (
    <section className="pool normal">
      {selected ? (
        <div className="pool-head confirm-bar">
          <button className="primary" onClick={onConfirm}>
            Tirar el {cardName(selected)}
          </button>
          <button onClick={onCancel} aria-label="Cancelar">
            ✕
          </button>
        </div>
      ) : (
        <div className="pool-head">
          <h3>
            Tus cartas{' '}
            {dealt.length > 0 && (
              <small>
                envido {envidoOf(dealt)}
                {flor && ` · flor ${florValue(dealt)}`}
              </small>
            )}
          </h3>
        </div>
      )}
      <div className="hand-body">
        <div className="hand-cards">
          {hand.map((id) => (
            <CardView
              key={id}
              id={id}
              size="hand"
              showPower={byPower}
              selectable={playable.has(id)}
              chosen={selected === id}
              onClick={() => onCard(id)}
            />
          ))}
          {hand.length === 0 && <span className="hand-empty">Ya tiraste todas</span>}
        </div>
      </div>
      <div className="pool-head tracker-head">
        <h3>
          Mazo{' '}
          <small>
            {s.config.persistentDeck ? `quedan ${s.pool.length}` : `salieron ${40 - s.pool.length} esta mano`}
          </small>
        </h3>
        <div className="seg" role="group" aria-label="Orden del mazo">
          <button className={byPower ? '' : 'on'} onClick={() => onPrefs({ ...prefs, poolOrder: 'palo' })}>
            Por palo
          </button>
          <button className={byPower ? 'on' : ''} onClick={() => onPrefs({ ...prefs, poolOrder: 'fuerza' })}>
            Por fuerza
          </button>
        </div>
      </div>
      <div className="pool-body tracker">
        <div className="pool-grid">
          {(byPower ? BY_POWER : BY_SUIT).map((id) => (
            <CardView key={id} id={id} showPower={byPower} used={!inPool.has(id)} mine={mine.has(id)} />
          ))}
        </div>
      </div>
    </section>
  );
}
