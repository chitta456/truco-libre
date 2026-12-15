import { useEffect, useRef, useState } from 'react';
import { teamOf } from '../engine';
import type { GameState, PlayerId } from '../engine';
import type { TeamState } from '../engine/team';
import { WATCH_SEAT0 } from '../net/protocol';
import { REACTIONS, REACT_GAP_MS, aiReaction, aiReply, reactShowMs, type ReactionId } from '../reactions';
import type { Match } from './useMatch';
import type { NetApi } from './useNet';

/** Una reacción que se está viendo en la mesa (seat: el lugar; en 1 contra 1, el jugador; name: uno que mira). */
export interface ShownReaction {
  id: number;
  seat: number;
  r: ReactionId;
  name?: string;
}

/** Lugar de "vos" cuando solo mirás (los que miran del anfitrión van de WATCH_SEAT0 en adelante). */
export const WATCH_SELF = -1;

/** Si la reacción es de uno que mira (va al costado de la mesa, con su nombre). */
export function fromWatcher(x: ShownReaction): boolean {
  return x.seat < 0 || x.seat >= WATCH_SEAT0;
}

/** Lo que necesitan GameView / TeamView para mostrarlas y abrir la hoja. */
export interface ReactProps {
  shown: ShownReaction[];
  onOpen: () => void;
  cooling: boolean;
}

/**
 * Reacciones fijas en la partida (Adriano, 15/12/2026): en red y contra la compu (que reacciona de vez en cuando),
 * no en el mismo celular ni en las lecciones. Una cada 3 s; "Silenciar" esconde las del rival (o de los rivales).
 */
export function useReactions(m: Match, netApi: NetApi, inLesson: boolean) {
  const { game, team, net } = m;
  const [shown, setShown] = useState<ShownReaction[]>([]);
  const [open, setOpen] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [cooling, setCooling] = useState(false);
  const mutedRef = useRef(false);
  const nextId = useRef(1);
  const coolUntil = useRef(0);
  const aiCoolUntil = useRef(0);
  const timers = useRef<number[]>([]);

  const playing = !!(game || team) && !inLesson;
  const watching = m.watching;
  const me: number | null = watching ? WATCH_SELF : team ? m.mySeat : m.me;
  const available = playing && me !== null && (!!net || !!team || !!game?.config.ai);

  // Lo que miran los temporizadores y los mensajes de red (pueden ser de un render viejo).
  const live = useRef({ game, team, me, watchers: netApi.watchers });
  live.current = { game, team, me, watchers: netApi.watchers };

  function later(f: () => void, ms: number) {
    timers.current.push(window.setTimeout(f, ms));
  }

  function isRival(seat: number): boolean {
    const { team: t, me: mine } = live.current;
    if (mine === null || mine < 0 || seat < 0 || seat >= WATCH_SEAT0) return false;
    return t ? teamOf(seat) !== teamOf(mine) : seat !== mine;
  }

  function show(seat: number, r: ReactionId) {
    if (mutedRef.current && isRival(seat)) return;
    const id = nextId.current++;
    const name = seat === WATCH_SELF ? 'Vos' : seat >= WATCH_SEAT0 ? live.current.watchers?.[seat - WATCH_SEAT0] : undefined;
    setShown((old) => [...old.filter((x) => x.seat !== seat), { id, seat, r, ...(name ? { name } : {}) }]);
    later(() => setShown((old) => old.filter((x) => x.id !== id)), reactShowMs(r));
  }
  netApi.reactSink.current = show;

  /** Lugares de la compu (sin red). */
  function aiSeats(): number[] {
    const { game: g, team: t } = live.current;
    if (net) return [];
    if (t) return t.config.ai.flatMap((x, q) => (x ? [q] : []));
    return g?.config.ai ? [g.config.ai.player] : [];
  }

  function aiSay(seat: number, r: ReactionId | null, delay: number) {
    if (!r) return;
    const now = Date.now();
    if (now < aiCoolUntil.current) return;
    aiCoolUntil.current = now + delay + REACT_GAP_MS;
    later(() => {
      if (live.current.game || live.current.team) show(seat, r);
    }, delay);
  }

  function send(r: ReactionId) {
    const now = Date.now();
    if (me === null || now < coolUntil.current) return;
    // Los que miran mandan solo emojis.
    if (watching && REACTIONS[r].kind !== 'emoji') return;
    coolUntil.current = now + REACT_GAP_MS;
    setCooling(true);
    later(() => setCooling(false), REACT_GAP_MS);
    setOpen(false);
    show(me, r);
    if (net) {
      netApi.sendReact(r);
      return;
    }
    // Contra la compu: a veces contesta uno de los rivales.
    const rivals = aiSeats().filter(isRival);
    if (rivals.length > 0) aiSay(rivals[Math.floor(Math.random() * rivals.length)], aiReply(r, Math.random), 1200 + Math.random() * 1000);
  }

  function setMuted(v: boolean) {
    mutedRef.current = v;
    setMutedState(v);
    if (v) setShown((old) => old.filter((x) => !isRival(x.seat)));
  }

  // La compu reacciona al empezar y al terminar cada mano (de vez en cuando).
  const prev = useRef<{ game: GameState | null; team: TeamState | null }>({ game, team });
  useEffect(() => {
    const p = prev.current;
    prev.current = { game, team };
    if (net || inLesson) return;
    const seats = aiSeats();
    if (seats.length === 0) return;
    const q = seats[Math.floor(Math.random() * seats.length)];
    const delay = 900 + Math.random() * 700;
    if (game && game.config.ai) {
      const ai = game.config.ai.player;
      const human = (1 - ai) as PlayerId;
      const g0 = p.game;
      if ((!g0 || g0.hand.number > game.hand.number) && game.hand.number === 1 && game.hand.played[0].length + game.hand.played[1].length === 0) {
        if (Math.random() < 0.35) aiSay(ai, 'f:suerte', delay);
      } else if (g0 && g0.hand.number === game.hand.number && g0.hand.phase !== 'over' && game.hand.phase === 'over') {
        const won = game.winner === null ? null : game.winner === ai;
        aiSay(ai, aiReaction({ mine: game.scores[ai] - g0.scores[ai], theirs: game.scores[human] - g0.scores[human], won }, Math.random), delay);
      }
    } else if (team) {
      const t0 = p.team;
      const side = teamOf(q);
      if (t0 && t0.hand.number === team.hand.number && t0.hand.phase !== 'over' && team.hand.phase === 'over') {
        const won = team.winner === null ? null : team.winner === side;
        const gain = (t: 0 | 1) => team.scores[t] - t0.scores[t];
        aiSay(q, aiReaction({ mine: gain(side), theirs: gain((1 - side) as 0 | 1), won }, Math.random), delay);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, team]);

  // Terminó la partida (o se salió): se limpia todo, también el silencio.
  useEffect(() => {
    if (playing) return;
    setShown([]);
    setOpen(false);
    mutedRef.current = false;
    setMutedState(false);
  }, [playing]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const props: ReactProps | undefined = available
    ? { shown, onOpen: () => setOpen(true), cooling }
    : undefined;

  return {
    available,
    props,
    open: open && available,
    close: () => setOpen(false),
    send,
    muted,
    setMuted,
    /** Solo mirás: solo emojis y nada que silenciar. */
    watching,
    /** "al rival" en 1 contra 1, "a los rivales" en equipos. */
    rivals: team ? 'a los rivales' : 'al rival',
  };
}
