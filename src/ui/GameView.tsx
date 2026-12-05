import {
  ENVIDO_NAMES,
  FULL_DECK,
  SUITS,
  TRUCO_NAMES,
  actor,
  available,
  currentTantos,
  faltaPoints,
  nameOf,
  trucoValue,
  type Action,
  type CardId,
  type GameState,
  type PlayerId,
} from '../engine';
import type { ReactElement } from 'react';
import { CardView, EmptySlot } from './CardView';

interface Props {
  s: GameState;
  dispatch: (p: PlayerId, a: Action) => void;
  /** false para el jugador que maneja la computadora. */
  isHuman: (p: PlayerId) => boolean;
  thinking: boolean;
}

const PLAYERS: PlayerId[] = [0, 1];

export function variantLabel(s: GameState): string {
  const c = s.config;
  const parts: string[] = [];
  if (c.budget) parts.push(c.budget.mode === 'fixed' ? `Fichas (${c.budget.perHand} por mano)` : `Fichas con recarga (+${c.budget.recharge}, tope ${c.budget.cap})`);
  if (c.persistentDeck) parts.push('Mazo que se gasta');
  if (parts.length === 0) parts.push('Original');
  parts.push(c.exact ? `a ${c.target} exacto` : `a ${c.target}`);
  return parts.join(' · ');
}

function statusText(s: GameState, isHuman: (p: PlayerId) => boolean): string {
  const h = s.hand;
  const a = actor(s);
  if (s.winner !== null) return `¡Ganó ${nameOf(s, s.winner)}!`;
  if (a === null) return 'Terminó la mano';
  const n = nameOf(s, a);
  if (!isHuman(a)) {
    switch (h.phase) {
      case 'respondTruco':
        return `${nameOf(s, h.pendingTruco!.caller)} canta ${TRUCO_NAMES[h.pendingTruco!.level]}. ${n} está pensando…`;
      case 'respondEnvido':
        return `${nameOf(s, h.envido.lastCaller!)} canta ${h.envido.calls.map((c) => ENVIDO_NAMES[c]).join(' + ')}. ${n} está pensando…`;
      case 'declare':
        return `${n} está pensando sus tantos…`;
      case 'complete':
        return `${n} está completando sus tantos…`;
      default:
        return `${n} está pensando…`;
    }
  }
  switch (h.phase) {
    case 'play':
      return `${n}: elegí una carta del pozo`;
    case 'respondTruco':
      return `${nameOf(s, h.pendingTruco!.caller)} canta ${TRUCO_NAMES[h.pendingTruco!.level]}. Responde ${n}`;
    case 'respondEnvido':
      return `${nameOf(s, h.envido.lastCaller!)} canta ${h.envido.calls.map((c) => ENVIDO_NAMES[c]).join(' + ')}. Responde ${n}`;
    case 'declare':
      if (a === h.mano) return `${n}: declará tus tantos`;
      return `${nameOf(s, h.mano)} dice ${h.envido.declarations[h.mano]}. ${n}: ¿más o son buenas?`;
    case 'complete':
      return `${n} tiene ${currentTantos(s, a)} y declaró ${h.envido.declared}: completá con cartas del pozo`;
    case 'over':
      return 'Terminó la mano';
  }
}

export function GameView({ s, dispatch, isHuman }: Props) {
  const h = s.hand;
  const a = actor(s);
  const canAct = a !== null && isHuman(a);
  const av = canAct ? available(s, a) : null;
  const showCost = s.config.budget !== null;
  const selectable = new Set<CardId>([...(av?.playableCards ?? []), ...(av?.completableCards ?? [])]);
  const choosing = h.phase === 'play' || h.phase === 'complete';

  function onCard(id: CardId) {
    if (a === null || !av || !canAct) return;
    if (av.playableCards.includes(id)) dispatch(a, { type: 'play', card: id });
    else if (av.completableCards.includes(id)) dispatch(a, { type: 'complete', card: id });
  }

  return (
    <div className="game">
      <div className="side">
      <Scoreboard s={s} />

      <div className={`status ${a !== null ? `p${a}` : ''}`}>
        {statusText(s, isHuman)}
        {s.log.length > 1 && h.phase === 'play' && <div className="last-action">{s.log[s.log.length - 1]}</div>}
      </div>

      <Mesa s={s} />

      <Bets s={s} />

      {canAct && av && <Actions s={s} p={a} dispatch={dispatch} />}

      {h.phase === 'over' && <HandSummary s={s} dispatch={dispatch} />}
      </div>

      <section className="pool">
        <div className="pool-head">
          <h3>Pozo</h3>
          <span>{s.pool.length} cartas disponibles</span>
        </div>
        {SUITS.map((suit) => (
          <div className="pool-row" key={suit}>
            {FULL_DECK.filter((id) => id.endsWith(suit)).map((id) => {
              const used = !s.pool.includes(id);
              return (
                <CardView
                  key={id}
                  id={id}
                  showCost={showCost}
                  used={used}
                  selectable={selectable.has(id)}
                  dimmed={!used && choosing && !selectable.has(id)}
                  onClick={() => onCard(id)}
                />
              );
            })}
          </div>
        ))}
      </section>

      <details className="log">
        <summary>Historial</summary>
        <ol>
          {[...s.log].reverse().map((line, i) => (
            <li key={s.log.length - i}>{line}</li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function Scoreboard({ s }: { s: GameState }) {
  const h = s.hand;
  const b = s.config.budget;
  return (
    <section className="scoreboard">
      {PLAYERS.map((p) => (
        <div key={p} className={`player p${p} ${actor(s) === p ? 'active' : ''}`}>
          <div className="player-name">
            {nameOf(s, p)}
            {h.mano === p && <span className="badge">mano</span>}
          </div>
          <div className="player-score">
            {s.scores[p]}
            <small>/{s.config.target}</small>
          </div>
          {b && (
            <div className="player-fichas" title="Fichas">
              🔸 {s.fichas[p]}
              {b.mode === 'recharge' && <small> (tope {b.cap})</small>}
            </div>
          )}
        </div>
      ))}
      <div className="meta">
        Mano {h.number} · {variantLabel(s)}
      </div>
    </section>
  );
}

function Mesa({ s }: { s: GameState }) {
  const h = s.hand;
  const completion = h.envido.completion;
  return (
    <section className="mesa">
      {[0, 1, 2].map((i) => {
        const r = h.bazas[i];
        return (
          <div key={i} className="baza">
            <div className="baza-title">{i + 1}ª</div>
            {PLAYERS.map((p) => {
              const id = h.played[p][i];
              return (
                <div key={p} className={`baza-slot p${p} ${r === p ? 'won' : ''}`}>
                  {id ? <CardView id={id} size="table" /> : <EmptySlot />}
                </div>
              );
            })}
            <div className="baza-result">
              {r === undefined ? '' : r === 'parda' ? 'Parda' : `Gana ${nameOf(s, r)}`}
            </div>
          </div>
        );
      })}
      {completion.length > 0 && (
        <div className="baza completion">
          <div className="baza-title">Completó</div>
          <div className="completion-cards">
            {completion.map((id) => (
              <CardView key={id} id={id} size="table" />
            ))}
          </div>
          <div className="baza-result">{nameOf(s, h.envido.winner!)}</div>
        </div>
      )}
    </section>
  );
}

function Bets({ s }: { s: GameState }) {
  const h = s.hand;
  const e = h.envido;
  const truco =
    h.trucoLevel === 0
      ? 'Sin truco · la mano vale 1'
      : `${TRUCO_NAMES[h.trucoLevel][0].toUpperCase()}${TRUCO_NAMES[h.trucoLevel].slice(1)} querido · la mano vale ${trucoValue(h.trucoLevel)}` +
        (h.trucoHolder !== null && h.trucoLevel < 3 ? ` · puede subir ${nameOf(s, h.trucoHolder)}` : '');

  let envido: string | null = null;
  if (e.status !== 'none') {
    const calls = e.calls.map((c) => ENVIDO_NAMES[c]).join(' + ');
    if (e.status === 'pending') envido = `${calls}: esperando respuesta`;
    else if (e.status === 'rejected') envido = `${calls}: no querido`;
    else {
      const decl = PLAYERS.filter((p) => e.declarations[p] !== null)
        .map((p) => `${nameOf(s, p)}: ${e.declarations[p] === 'buenas' ? 'son buenas' : e.declarations[p]}`)
        .join(' · ');
      envido = `${calls} querido por ${e.points}` + (decl ? ` · ${decl}` : '');
      if (e.winner !== null) envido += ` · ${nameOf(s, e.winner)} tiene que demostrar ${e.declared}`;
    }
  }

  return (
    <section className="bets">
      <div>🃏 {truco}</div>
      {envido && <div>🗣️ {envido}</div>}
      {e.status !== 'none' && (
        <div className="tantos">
          Tantos con lo tirado: {PLAYERS.map((p) => `${nameOf(s, p)} ${currentTantos(s, p)}`).join(' · ')}
        </div>
      )}
    </section>
  );
}

function Actions({ s, p, dispatch }: { s: GameState; p: PlayerId; dispatch: Props['dispatch'] }) {
  const av = available(s, p);
  const h = s.hand;
  const go = (a: Action) => () => dispatch(p, a);
  const buttons: ReactElement[] = [];

  if (av.quiero) buttons.push(<button key="q" className="yes" onClick={go({ type: 'quiero' })}>Quiero</button>);
  if (av.noQuiero) buttons.push(<button key="nq" className="no" onClick={go({ type: 'noQuiero' })}>No quiero</button>);
  if (av.truco) {
    const label = TRUCO_NAMES[av.truco];
    buttons.push(
      <button key="t" className="call" onClick={go({ type: 'truco' })}>
        {label[0].toUpperCase() + label.slice(1)}
      </button>,
    );
  }
  for (const c of av.envido) {
    const label = ENVIDO_NAMES[c];
    buttons.push(
      <button key={c} className="call envido" onClick={go({ type: 'envido', call: c })}>
        {label[0].toUpperCase() + label.slice(1)}
        {c === 'falta' && ` (${faltaPoints(s)})`}
      </button>,
    );
  }
  if (av.noLlego) buttons.push(<button key="nl" className="no" onClick={go({ type: 'noLlego' })}>No llego</button>);
  if (av.mazo) buttons.push(<button key="m" className="mazo" onClick={go({ type: 'mazo' })}>Irse al mazo</button>);

  return (
    <section className={`actions p${p}`}>
      {av.declareOptions.length > 0 && (
        <div className="declare">
          <div className="declare-title">
            {p === h.mano ? 'Tus tantos (después los tenés que demostrar):' : 'Declará más o decí son buenas:'}
          </div>
          <div className="declare-grid">
            {av.declareOptions.map((n) => (
              <button key={n} onClick={go({ type: 'declare', points: n })}>
                {n}
              </button>
            ))}
            {av.sonBuenas && (
              <button className="no wide" onClick={go({ type: 'sonBuenas' })}>
                Son buenas
              </button>
            )}
          </div>
        </div>
      )}
      {av.declareOptions.length === 0 && av.sonBuenas && (
        <div className="declare">
          <button className="no wide" onClick={go({ type: 'sonBuenas' })}>Son buenas</button>
        </div>
      )}
      {buttons.length > 0 && <div className="buttons">{buttons}</div>}
    </section>
  );
}

function HandSummary({ s, dispatch }: { s: GameState; dispatch: Props['dispatch'] }) {
  const h = s.hand;
  const awards = (
    [
      ['envido', h.envidoAward],
      ['truco', h.trucoAward],
    ] as const
  ).filter(([, x]) => x !== null) as unknown as ['envido' | 'truco', NonNullable<typeof h.trucoAward>][];
  return (
    <section className="summary">
      <h3>{s.winner !== null ? `¡Ganó ${nameOf(s, s.winner)}!` : `Fin de la mano ${h.number}`}</h3>
      <ul>
        {awards.map(([kind, x]) => (
          <li key={kind} className={h.scored.includes(kind) ? '' : 'not-scored'}>
            <strong>{nameOf(s, x.player)}</strong> +{x.points} · {x.reason}
            {!h.scored.includes(kind) && ' · no se suma: la partida ya se definió'}
          </li>
        ))}
      </ul>
      {h.coin != null && (
        <p className="coin">🪙 Quedaron iguales: se tiró una moneda y salió {nameOf(s, h.coin)}.</p>
      )}
      {s.winner === null && (
        <button className="primary" onClick={() => dispatch(h.mano, { type: 'nextHand' })}>
          Siguiente mano
        </button>
      )}
    </section>
  );
}
