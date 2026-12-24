import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import {
  ENVIDO_NAMES,
  TRUCO_NAMES,
  currentDuel,
  duelPlayer,
  envidoOf,
  seatName,
  seats,
  canAsk,
  canMazo,
  mazoAsked,
  openMazoVote,
  pendingAsk,
  teamActor,
  teamActors,
  teamAvailable,
  teamFaltaPoints,
  teamOf,
  type BazaResult,
  type CardId,
  type GameState,
  SENAS,
  type Seat,
  type SenaId,
  type TeamAction,
  type TeamAnswer,
  type TeamAward,
  type TeamId,
  type TeamState,
} from '../engine';
import { teamEventsBetween } from '../audio/events';
import { CardBack, CardView, EmptySlot } from './CardView';
import { Fosforos } from './Fosforos';
import { fromWatcher, type ReactProps, type ShownReaction } from '../app/useReactions';
import { ReactButton, ReactionPop, WatchBox, WatcherPops, WatchersChip, type WatchProps } from './Reactions';
import { ActionButtons, CardsPanel, ENVIDO_SHORT, MazoButton, TRUCO_SHORT, bubbleOf, chipsOf, type Bubble } from './GameView';
import type { UiPrefs } from './prefs';
import { createPortal } from 'react-dom';
import { SENA_ICON, SENA_LABEL } from './senas';

interface Props {
  s: TeamState;
  /** Tu asiento. */
  me: Seat;
  dispatch: (seat: Seat, a: TeamAction) => void;
  isHuman: (seat: Seat) => boolean;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onRematch: () => void;
  onSetup: () => void;
  onMenu: () => void;
  /** En red: quién ya tocó "Siguiente mano". */
  ready?: boolean[] | null;
  /** Reacciones (en red y contra la compu). */
  react?: ReactProps;
  /** En red: quiénes miran; self = vos solo mirás. */
  watch?: WatchProps;
}

/** Nosotros/Ellos; si solo mirás, por un jugador ("Equipo de Ana"). */
function teamName(s: TeamState, team: TeamId, us: TeamId, watching: boolean): string {
  if (watching) return `Equipo de ${seatName(s, team)}`;
  return team === us ? 'Nosotros' : 'Ellos';
}

export function teamConfigLabel(c: TeamState['config']): string {
  const parts = [`${c.size} contra ${c.size}`, c.flor ? 'con flor' : 'sin flor'];
  if (c.size === 3 && c.picaPica) parts.push('pica-pica');
  if (c.persistentDeck) parts.push('mazo que se gasta');
  parts.push(`a ${c.target}`);
  return parts.join(' · ');
}

/** Posición en la mesa de cada asiento, mirando desde el tuyo (abajo). Se juega hacia la derecha. */
const PLACES: Record<number, string[]> = {
  4: ['bottom', 'right', 'top', 'left'],
  6: ['bottom', 'right-low', 'right-high', 'top', 'left-high', 'left-low'],
};

type Mark = '' | 'won' | 'lost' | 'parda';

/** Lo que muestra la mesa, igual para una mano redonda que para el pica-pica. */
interface Table {
  played: CardId[][];
  marks: Mark[][];
  shown: CardId[][];
  mano: Seat;
  declarations: (number | 'buenas' | null)[];
  flor: boolean[];
  /** Cartas que le quedan a cada uno (0 = no juega ahora). */
  left: number[];
  chips: ReactElement[];
}

function duelMarks(g: GameState, p: 0 | 1): Mark[] {
  return g.hand.played[p].map((_, i) => {
    const r: BazaResult | undefined = g.hand.bazas[i];
    return r === undefined ? '' : r === 'parda' ? 'parda' : r === p ? 'won' : 'lost';
  });
}

function tableOf(s: TeamState): Table {
  const h = s.hand;
  const n = seats(s);
  const empty = () => Array.from({ length: n }, () => [] as CardId[]);
  if (h.kind === 'pica') {
    const t: Table = {
      played: empty(),
      marks: Array.from({ length: n }, () => []),
      shown: empty(),
      mano: h.mano,
      declarations: Array(n).fill(null),
      flor: Array(n).fill(false),
      left: Array(n).fill(0),
      chips: [],
    };
    h.duels.forEach((d, k) => {
      const g = d.game;
      if (!g) return;
      const current = k === h.duel;
      ([0, 1] as const).forEach((p) => {
        const q = d.seats[p];
        t.played[q] = g.hand.played[p];
        t.marks[q] = duelMarks(g, p);
        t.shown[q] = g.hand.shown?.[p] ?? [];
        if (current) {
          t.declarations[q] = g.hand.envido.declarations[p];
          t.flor[q] = !!g.hand.florSung?.[p];
          t.left[q] = g.hand.phase === 'over' ? 0 : 3 - g.hand.played[p].length;
        }
      });
      if (current) {
        t.mano = d.seats[g.hand.mano];
        t.chips = chipsOf(g.hand);
      }
    });
    return t;
  }
  return {
    played: h.played,
    marks: h.played.map((cards, q) =>
      cards.map((_, i) => {
        const r = h.bazas[i];
        if (r === undefined) return '';
        if (r === 'parda') return 'parda';
        return h.bazaSeats[i] === q ? 'won' : 'lost';
      }),
    ),
    shown: h.shown,
    mano: h.mano,
    declarations: h.envido.declarations,
    flor: h.florSung,
    left: h.played.map((p) => (h.phase === 'over' ? 0 : 3 - p.length)),
    chips: chipsOf(h),
  };
}

/**
 * Globo de un asiento: centrado sobre el jugador, pero sin salirse de la mesa. En 3 contra 3 los de los costados se
 * salían de la pantalla (24/12/2026; en el A06, "¡Quiero vale cuatro!" 19 px). Se mide una vez, al aparecer.
 */
function keepInTable(el: HTMLElement | null): void {
  const seat = el?.parentElement;
  const table = el?.closest('.team-table');
  if (!el || !seat || !table) return;
  el.style.marginLeft = '';
  const t = table.getBoundingClientRect();
  const w = el.offsetWidth;
  const center = seat.getBoundingClientRect().left + seat.clientLeft + el.offsetLeft;
  const lo = t.left + 2;
  const hi = t.right - 2;
  const shift =
    w >= hi - lo ? (lo + hi) / 2 - center : Math.max(0, lo - (center - w / 2)) + Math.min(0, hi - (center + w / 2));
  if (Math.abs(shift) >= 0.5) el.style.marginLeft = `${Math.round(shift)}px`;
  // Canto y respuesta de asientos vecinos se pueden pisar: el más nuevo, arriba (debajo de las reacciones, z 6).
  table.querySelectorAll<HTMLElement>('.seat .bubble').forEach((b) => (b.style.zIndex = b === el ? '' : '4'));
}

/** Globos de lo que se canta; las señas, solo las de tu equipo. */
function useTeamBubbles(s: TeamState, me: Seat): Bubble[] {
  const prev = useRef(s);
  const next = useRef(1);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = s;
    // Deshacer o mano nueva: no se canta nada.
    if (p === s || s.hand.number !== p.hand.number || s.log.length < p.log.length || s.hand.senas.length < p.hand.senas.length)
      return;
    const who = teamActor(p) ?? -1;
    const add = teamEventsBetween(p, s, who)
      // Señas y preguntas de tantos: solo las de tu equipo.
      .filter((e) => !(e.type === 'sena' || e.type === 'ask' || e.type === 'tell') || teamOf(e.player) === teamOf(me))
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

export function TeamView(props: Props) {
  const { s, me, dispatch, prefs, onPrefs, watch } = props;
  const h = s.hand;
  const watching = !!watch?.self;
  const av = !watching && teamActors(s).includes(me) ? teamAvailable(s, me) : null;
  const [selected, setSelected] = useState<CardId | null>(null);
  const bubbles = useTeamBubbles(s, me);
  const [senasOpen, setSenasOpen] = useState(false);
  const mySenas = h.senas.filter((x) => x.seat === me);
  const canSign = !watching && h.kind === 'redondo' && h.phase !== 'over' && s.winner === null && mySenas.length < 6;
  useEffect(() => setSelected(null), [s.log.length, h.number, h.phase, h.duel, s.winner]);

  // Tus cartas: en el pica-pica, las del duelo (si ya jugaste o estás jugando).
  const duel = currentDuel(s);
  const myDuel = h.kind === 'pica' ? h.duels.find((d) => d.seats.includes(me)) : undefined;
  const myIdx = myDuel ? (myDuel.seats[0] === me ? 0 : 1) : null;
  const hand = myDuel?.game && myIdx !== null ? (myDuel.game.hand.hands?.[myIdx] ?? []) : h.hands[me];
  const pool = duel?.game ? duel.game.pool : s.pool;

  function play(id: CardId) {
    if (av?.playableCards.includes(id)) dispatch(me, { type: 'play', card: id });
  }

  return (
    <div className={`game mode-normal mode-team ${prefs.deckView === 'visible' ? 'deck-on' : ''}`}>
      <TeamMesa s={s} me={me} isHuman={props.isHuman} bubbles={bubbles} reactions={props.react?.shown ?? []} watching={watching} />
      <TeamTurn {...props} />
      {watching ? (
        <WatchBox onLeave={watch!.onLeave} />
      ) : (
        <CardsPanel
          hand={hand}
          round={h.number}
          dealt={h.dealt[me] ?? []}
          flor={s.config.flor}
          pool={pool}
          persistent={s.config.persistentDeck}
          playable={av?.playableCards ?? []}
          prefs={prefs}
          onPrefs={onPrefs}
          selected={selected}
          onCard={(id) => (!prefs.confirmPlay || selected === id ? play(id) : setSelected(id))}
          onConfirm={() => selected && play(selected)}
          onCancel={() => setSelected(null)}
          mazo={canMazo(s, me) && !mazoAsked(s, me) ? <MazoButton key={h.number} team onMazo={() => dispatch(me, { type: 'mazo' })} /> : null}
          extra={
            canSign || canAsk(s, me) ? (
              <>
                {canSign && (
                  <button type="button" className="deck-btn sena-btn" onClick={() => setSenasOpen(true)}>
                    🤫 Señas
                  </button>
                )}
                {canAsk(s, me) && (
                  <button
                    type="button"
                    className="deck-btn sena-btn"
                    onClick={() => dispatch(me, { type: 'ask' })}
                    title="Preguntarles a tus compañeros si tienen tantos"
                  >
                    🗣️ Tantos
                  </button>
                )}
              </>
            ) : null
          }
        />
      )}
      {senasOpen && (
        <SenasSheet
          sent={mySenas.map((x) => x.sign as SenaId)}
          onSign={(sign) => {
            dispatch(me, { type: 'sena', sign });
            setSenasOpen(false);
          }}
          onClose={() => setSenasOpen(false)}
        />
      )}
    </div>
  );
}

/** Todas las señas: elegís el gesto (lo que quiere decir lo tenés que saber). */
function SenasSheet({ sent, onSign, onClose }: { sent: SenaId[]; onSign: (s: SenaId) => void; onClose: () => void }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet senas-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Señas">
        <div className="pool-head">
          <h3>
            Señas <small>las ven solo tus compañeros</small>
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="senas-grid">
          {SENAS.map((x) => (
            <button key={x} type="button" className={`sena-option ${sent.includes(x) ? 'sent' : ''}`} onClick={() => onSign(x)}>
              <span className="sena-icon">{SENA_ICON[x]}</span>
              {SENA_LABEL[x]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TeamMesa({
  s,
  me,
  isHuman,
  bubbles,
  reactions,
  watching,
}: {
  s: TeamState;
  me: Seat;
  isHuman: (q: Seat) => boolean;
  bubbles: Bubble[];
  reactions: ShownReaction[];
  watching: boolean;
}) {
  const n = seats(s);
  const places = PLACES[n];
  const t = tableOf(s);
  const actors = teamActors(s);
  const us = teamOf(me);
  const h = s.hand;
  const duel = currentDuel(s);
  const voting = answeringTeam(s);
  // La seña que se tocó para leer qué es.
  const [peek, setPeek] = useState<{ key: string; text: string; anchor: DOMRect } | null>(null);
  useEffect(() => {
    if (!peek) return;
    const timer = window.setTimeout(() => setPeek(null), 2500);
    return () => clearTimeout(timer);
  }, [peek]);

  const seat = (q: Seat) => {
    const place = places[(q - me + n) % n];
    const side = teamOf(q) === us ? 'p0' : 'p1';
    const d = t.declarations[q];
    const active = actors.includes(q) && s.winner === null;
    // La votación es privada: ves solo lo que contestaron los de tu equipo.
    const ans = voting !== null && teamOf(q) === voting && teamOf(q) === us ? (h.answers?.[q] ?? null) : null;
    // Lo último que contestó a una pregunta de tantos de tu equipo.
    const told =
      teamOf(q) === us
        ? [...(h.asks ?? [])].reverse().find((x) => teamOf(x.seat) === us && x.replies[q] != null)?.replies[q]
        : undefined;
    const idle = h.kind === 'pica' && duel !== null && !duel.seats.includes(q);
    const cards = [...t.played[q]];
    return (
      <div
        key={q}
        className={`seat seat-${place} ${side} ${active ? 'active' : ''} ${idle ? 'idle' : ''}`}
        style={{ gridArea: place } as CSSProperties}
      >
        <div className="seat-name">
          <span className="ellipsis">{q === me && !watching ? 'Vos' : seatName(s, q)}</span>
          {t.mano === q && <span className="badge">mano</span>}
        </div>
        <div className="seat-cards">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`slot ${place === 'bottom' ? 'from-bottom' : 'from-top'} ${t.marks[q][i] ?? ''}`}>
              {cards[i] ? (
                <CardView id={cards[i]} size="table" />
              ) : (q !== me || watching) && i < cards.length + t.left[q] ? (
                <CardBack className="slot-back" style={{ '--deal': `${i * 80}ms` } as CSSProperties} />
              ) : (
                <EmptySlot />
              )}
            </div>
          ))}
        </div>
        <div className="seat-tags">
          {active && !isHuman(q) ? (
            <span className="thinking">
              pensando<i>.</i>
              <i>.</i>
              <i>.</i>
            </span>
          ) : (
            <>
              {teamOf(q) === us &&
                h.senas
                  .filter((x) => x.seat === q)
                  .map((x, i) => {
                    const key = `${h.number}-${q}-${i}`;
                    const text = `${SENA_ICON[x.sign as SenaId]} ${SENA_LABEL[x.sign as SenaId]}`;
                    return (
                      <button
                        key={`s${i}`}
                        type="button"
                        className="tag tag-sena"
                        aria-label={SENA_LABEL[x.sign as SenaId]}
                        onClick={(e) =>
                          setPeek(peek?.key === key ? null : { key, text, anchor: e.currentTarget.getBoundingClientRect() })
                        }
                      >
                        {SENA_ICON[x.sign as SenaId]}
                        {x.sign === 'boca-izq' ? '←' : x.sign === 'boca-der' ? '→' : ''}
                      </button>
                    );
                  })}
              {ans && <span className={`tag tag-answer ${ans.type === 'noQuiero' ? 'no' : ''}`}>{answerText(s, ans)}</span>}
              {told != null && <span className="tag tag-tell">{told === 'poco' ? 'poco' : `tiene ${told}`}</span>}
              {t.flor[q] && <span className="tag tag-flor">flor</span>}
              {d !== null && <span className="tag">{d === 'buenas' ? 'son buenas' : `dijo ${d}`}</span>}
              {t.shown[q].length > 0 && (
                <span className="tag">mostró {envidoOf([...t.shown[q], ...t.played[q]])}</span>
              )}
            </>
          )}
        </div>
        {bubbles
          .filter((b) => b.player === q)
          .map((b) => (
            <div
              key={b.id}
              ref={keepInTable}
              className={`bubble ${place === 'bottom' ? 'bubble-bottom' : 'bubble-top'} bubble-${b.kind}`}
              role="status"
            >
              {b.text}
            </div>
          ))}
        {reactions
          .filter((x) => x.seat === q && !fromWatcher(x))
          .map((x) => (
            <ReactionPop key={x.id} x={x} where={place === 'bottom' ? 'bottom' : 'top'} />
          ))}
      </div>
    );
  };

  return (
    <section className="mesa team-mesa">
      <TeamScore s={s} us={us} watching={watching}>
        {h.kind === 'pica' && duel && (
          <span className="pica-label">
            Pica-pica <b>{h.duel + 1}</b>/3
          </span>
        )}
        {t.chips}
      </TeamScore>
      <div className={`team-table seats-${n}`}>
        {Array.from({ length: n }, (_, q) => seat(q))}
        <WatcherPops shown={reactions} />
      </div>
      {peek && <SenaPeek key={peek.key} text={peek.text} anchor={peek.anchor} />}
    </section>
  );
}

/** Cartel con el nombre de la seña que se tocó: arriba de la seña (o abajo si no entra), sin salirse de la pantalla. */
function SenaPeek({ text, anchor }: { text: string; anchor: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const hgt = el.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - w / 2), vw - 8 - w);
    const top = anchor.top - hgt - 6 >= 8 ? anchor.top - hgt - 6 : anchor.bottom + 6;
    setPos({ left, top });
  }, [anchor]);
  return createPortal(
    <div ref={ref} className="sena-peek" role="tooltip" style={pos}>
      {text}
    </div>,
    document.body,
  );
}

function TeamScore({ s, us, watching, children }: { s: TeamState; us: TeamId; watching: boolean; children: ReactNode }) {
  const block = (team: TeamId) => (
    <div className={`team-score-side ${team === us ? 'p0' : 'p1'}`}>
      <span className="team-score-name">{teamName(s, team, us, watching)}</span>
      <span key={s.scores[team]} className="score-pts">
        {s.scores[team]}
      </span>
      <Fosforos points={s.scores[team]} target={s.config.target} />
    </div>
  );
  return (
    <div className="team-score" aria-label="Tanteador">
      {block(us)}
      <div className="score-chips">{children}</div>
      {block((1 - us) as TeamId)}
    </div>
  );
}

/** El equipo al que le cantaron y está contestando (null = nadie). */
function answeringTeam(s: TeamState): TeamId | null {
  const h = s.hand;
  if (s.winner !== null || h.kind !== 'redondo') return null;
  if (h.phase === 'respondTruco') return teamOf(h.pendingTruco!.responder);
  if (h.phase === 'respondEnvido') return teamOf(h.envido.responder!);
  return null;
}

function answerText(s: TeamState, a: TeamAnswer): string {
  switch (a.type) {
    case 'quiero':
      return 'quiero';
    case 'noQuiero':
      return 'no quiero';
    case 'truco':
      return TRUCO_SHORT[Math.min(3, (s.hand.pendingTruco?.level ?? 0) + 1)];
    case 'envido':
      return ENVIDO_SHORT[a.call];
  }
}

/** "Ana", "Ana y Beto", "Ana, Beto y Caro". */
function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

function statusText(s: TeamState, me: Seat, isHuman: (q: Seat) => boolean, watching = false): string {
  const h = s.hand;
  const a = teamActor(s);
  const actors = teamActors(s);
  const us = teamOf(me);
  if (s.winner !== null && watching) return `¡Ganó el equipo de ${seatName(s, s.winner)}!`;
  if (s.winner !== null) return s.winner === us ? '¡Ganaron la partida!' : 'Ganaron ellos';
  if (h.phase === 'duelOver') return `Terminó el pica-pica ${h.duel + 1} de 3`;
  if (a === null) return 'Fin de la mano';
  const duel = currentDuel(s);
  const g = duel?.game;
  const name = seatName(s, a);
  if (watching || !actors.includes(me)) {
    if (g && duel && (watching || !duel.seats.includes(me))) {
      return `Pica-pica: ${seatName(s, duel.seats[0])} contra ${seatName(s, duel.seats[1])}`;
    }
    if (answeringTeam(s) !== null) {
      return `Esperando que ${actors.length > 1 ? 'contesten' : 'conteste'} ${joinNames(actors.map((q) => seatName(s, q)))}…`;
    }
    return isHuman(a) ? `Esperando a ${name}…` : `Turno de ${name}…`;
  }
  const phase = g ? g.hand.phase : h.phase;
  const pending = g ? g.hand.pendingTruco : h.pendingTruco;
  const calls = g ? g.hand.envido.calls : h.envido.calls;
  const best = g ? null : h.envido.best;
  switch (phase) {
    case 'play':
      return g ? `Tu turno · contra ${seatName(s, duel!.seats[duelPlayer(s, me) === 0 ? 1 : 0])}` : 'Tu turno';
    case 'respondTruco':
      return `¿Querés el ${TRUCO_NAMES[pending!.level]}?`;
    case 'respondEnvido':
      return `¿Querés el ${ENVIDO_NAMES[calls[calls.length - 1]]}?`;
    case 'declare':
      if (g) return g.hand.mano === duelPlayer(s, me) ? 'Decí tus tantos' : '¿Más o son buenas?';
      return best === null ? 'Decí tus tantos' : `¿Más que ${h.envido.declarations[best]} o son buenas?`;
    default:
      return '';
  }
}

function TeamTurn({ s, me, isHuman, dispatch, onRematch, onSetup, onMenu, ready, react, watch }: Props) {
  const h = s.hand;
  const watching = !!watch?.self;
  const text = statusText(s, me, isHuman, watching);
  const mine = !watching && teamActors(s).includes(me);
  const over = h.phase === 'over' || h.phase === 'duelOver';
  const won = s.winner !== null && s.winner === teamOf(me);
  const av = mine && !over ? teamAvailable(s, me) : null;
  const key = `${h.phase}-${s.log.length}`;
  return (
    <section className={`turn ${mine || over ? 'mine' : 'waiting'}`}>
      <div className="turn-head">
        <button type="button" className="icon-btn" onClick={onMenu} aria-label="Menú" title="Menú">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div key={text} className={`prompt ${s.winner !== null ? (won ? 'prompt-win' : 'prompt-lose') : ''}`}>
          {text}
        </div>
        {watch?.names && <WatchersChip names={watch.names} />}
        {react && <ReactButton onOpen={react.onOpen} cooling={react.cooling} />}
      </div>
      <AskBar s={s} me={me} dispatch={dispatch} />
      {!over && <MazoBar s={s} me={me} dispatch={dispatch} />}
      {over ? (
        <TeamSummary s={s} me={me} ready={ready ?? null} dispatch={dispatch} onRematch={onRematch} onSetup={onSetup} watch={watch} />
      ) : (
        av && (
          <ActionButtons
            key={key}
            av={av}
            mine={envidoOf(h.dealt[me])}
            falta={teamFaltaPoints(s)}
            onAction={(x) => dispatch(me, x)}
          />
        )
      )}
    </section>
  );
}

/** Un compañero te preguntó si tenés tantos: le contestás en privado (la verdad, o "poco"). */
function AskBar({ s, me, dispatch }: { s: TeamState; me: Seat; dispatch: (seat: Seat, a: TeamAction) => void }) {
  const ask = pendingAsk(s, me);
  if (!ask) return null;
  const mine = envidoOf(s.hand.dealt[me]);
  return (
    <div className="ask-bar" role="status">
      <span>
        <strong>{seatName(s, ask.seat)}</strong> pregunta si tenés tantos
      </span>
      <div className="ask-buttons">
        <button type="button" className="btn-yes" onClick={() => dispatch(me, { type: 'tell', points: mine })}>
          Tengo {mine}
        </button>
        <button type="button" onClick={() => dispatch(me, { type: 'tell', points: null })}>
          Poco
        </button>
      </div>
    </div>
  );
}

/**
 * Mazo por votación: un compañero propuso irse ("Me voy también" / "Seguimos"), o esperás a que contesten los tuyos,
 * o alguien dijo que siguen. Solo lo ve tu equipo.
 */
function MazoBar({ s, me, dispatch }: { s: TeamState; me: Seat; dispatch: (seat: Seat, a: TeamAction) => void }) {
  const h = s.hand;
  const asked = mazoAsked(s, me);
  if (asked)
    return (
      <div className="ask-bar mazo-bar" role="status">
        <span>
          <strong>{seatName(s, asked.by)}</strong> quiere irse al mazo
        </span>
        <div className="ask-buttons">
          <button type="button" className="btn-no" onClick={() => dispatch(me, { type: 'mazo' })}>
            Me voy también
          </button>
          <button type="button" onClick={() => dispatch(me, { type: 'mazoNo' })}>
            Seguimos
          </button>
        </div>
      </div>
    );
  const open = openMazoVote(s, me);
  if (open) {
    const missing = open.votes.flatMap((v, q) => (teamOf(q) === teamOf(me) && v === null ? [seatName(s, q)] : []));
    return (
      <div className="ask-bar mazo-bar" role="status">
        <span>
          Al mazo: esperando a <strong>{missing.join(' y ')}</strong>
        </span>
      </div>
    );
  }
  const v = h.mazoVote;
  if (v && v.team === teamOf(me) && v.no !== null && v.baza === h.bazas.length && v.no !== me)
    return (
      <div className="ask-bar mazo-bar" role="status">
        <span>
          <strong>{seatName(s, v.no)}</strong> dijo: seguimos
        </span>
      </div>
    );
  return null;
}

function awardText(kind: 'flor' | 'envido' | 'truco', x: { reason: string }, trucoLevel: number, one: boolean): string {
  const won = one ? 'ganó' : 'ganaron';
  if (kind === 'truco' && x.reason === 'mano') return trucoLevel > 0 ? `${won} el ${TRUCO_NAMES[trucoLevel]}` : `${won} la mano`;
  return x.reason;
}

function TeamSummary({
  s,
  me,
  ready,
  dispatch,
  onRematch,
  onSetup,
  watch,
}: {
  s: TeamState;
  me: Seat;
  ready: boolean[] | null;
  dispatch: Props['dispatch'];
  onRematch: () => void;
  onSetup: () => void;
  watch?: WatchProps;
}) {
  const h = s.hand;
  const us = teamOf(me);
  const watching = !!watch?.self;
  const who = (t: TeamId) => teamName(s, t, us, watching);
  const rows: { key: string; team: TeamId; points: number; text: string; scored: boolean }[] = [];
  const duel = currentDuel(s);
  if (h.kind === 'pica' && duel?.game) {
    const g = duel.game.hand;
    for (const [kind, x] of [
      ['flor', g.florAward ?? null],
      ['envido', g.envidoAward],
      ['truco', g.trucoAward],
    ] as const) {
      if (!x) continue;
      rows.push({
        key: kind,
        team: x.player,
        points: x.points,
        text: `${duel.seats[x.player] === me && !watching ? 'Vos' : seatName(s, duel.seats[x.player])} · ${awardText(kind, x, g.trucoLevel, true)}`,
        scored: g.scored.includes(kind),
      });
    }
  } else {
    for (const [kind, x] of [
      ['flor', h.florAward],
      ['envido', h.envidoAward],
      ['truco', h.trucoAward],
    ] as [string, TeamAward | null][]) {
      if (!x) continue;
      rows.push({
        key: kind,
        team: x.team,
        points: x.points,
        text: `${who(x.team)} · ${awardText(kind as 'truco', x, h.trucoLevel, false)}`,
        scored: h.scored.includes(kind as 'truco'),
      });
    }
  }
  const waiting = !!ready?.[me];
  const nextLabel = h.phase === 'duelOver' ? 'Siguiente duelo' : 'Siguiente mano';
  return (
    <div className="summary">
      <ul>
        {rows.map((r, i) => (
          <li key={r.key} className={`${r.team === us ? 'p0' : 'p1'} ${r.scored ? '' : 'not-scored'}`} style={{ animationDelay: `${i * 120}ms` }}>
            <span className="award-pts">+{r.points}</span>
            <span className="award-text">
              {r.text}
              {!r.scored && ' · no se suma: la partida ya se definió'}
            </span>
          </li>
        ))}
      </ul>
      <div className="buttons">
        {watching ? (
          <button className="btn btn-mazo" onClick={watch!.onLeave}>
            Dejar de mirar
          </button>
        ) : waiting ? (
          <button className="btn btn-primary" disabled>
            Esperando a los demás…
          </button>
        ) : s.winner === null ? (
          <button className="btn btn-primary" onClick={() => dispatch(me, { type: 'nextHand' })}>
            {nextLabel}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={onRematch}>
            Revancha
          </button>
        )}
        {!watching && s.winner !== null && (
          <button className="btn btn-mazo" onClick={onSetup}>
            {ready ? 'Salir de la sala' : 'Cambiar opciones'}
          </button>
        )}
      </div>
    </div>
  );
}

