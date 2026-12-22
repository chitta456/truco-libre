import { useEffect, useRef, useState } from 'react';
import {
  actor,
  envidoOf,
  mazoAsked,
  pendingAsk,
  teamActors,
  teamApply,
  teamOf,
  type Action,
  type PlayerId,
  type Seat,
  type TeamAction,
} from '../engine';
import { aiMazoVote, aiSenas } from '../ai/team';
import { recordAi } from '../perf';
import type { Match } from './useMatch';

/** Pausa mínima antes de que juegue la computadora, para que se vea qué hizo. */
const AI_DELAY = 700;

/** Cuánto espera la compu que le contesten los tantos que preguntó. */
const ASK_WAIT = 8000;

/**
 * En equipos juegan muchas compus seguidas: si todas tardan lo mismo y poco, la ronda pasa volando. Cada una tarda un
 * rato al azar, como una persona: tirar una carta o cantar lleva más que contestar o decir los tantos.
 */
function teamPace(action: TeamAction | null, teamVoted: boolean): number {
  const [lo, hi] =
    action === null
      ? [AI_DELAY, AI_DELAY]
      : action.type === 'play' || action.type === 'complete'
        ? [1300, 2600]
        : // Cuando le cantan a un equipo contestan todos casi a la vez: después del primero, los demás enseguida.
          (action.type === 'quiero' || action.type === 'noQuiero') && teamVoted
          ? [300, 700]
          : action.type === 'quiero' || action.type === 'noQuiero' || action.type === 'declare' || action.type === 'sonBuenas'
            ? [900, 1700]
            : [1100, 2000];
  return lo + Math.random() * (hi - lo);
}

/** Lo que tarda una compu en contestar si tiene tantos (a veces enseguida, a veces se hace esperar). */
const tellPace = () => 900 + Math.random() * 1100;

/** Un worker de IA (Vite necesita ver el `new Worker(new URL(...))` tal cual). */
export function newAiWorker(): Worker {
  return new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' });
}

/**
 * La computadora: juega su turno (1 contra 1 y los asientos de la compu en equipos; en red, solo en el anfitrión),
 * hace señas al empezar la mano y contesta si le preguntan los tantos. Devuelve si está pensando.
 */
export function useComputer(
  m: Match,
  dispatch: (p: PlayerId, a: Action) => void,
  dispatchTeam: (seat: Seat, a: TeamAction) => void,
  setError: (msg: string | null) => void,
): boolean {
  const { game, team, netRef, teamRef, commitTeam } = m;
  const [thinking, setThinking] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const teamRequestRef = useRef(0);

  useEffect(() => {
    const w = newAiWorker();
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
      recordAi(performance.now() - started);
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

  // Equipos: juegan los asientos de la compu (en red, solo en el anfitrión).
  useEffect(() => {
    const id = ++teamRequestRef.current;
    if (!team || netRef.current?.role === 'guest' || netRef.current?.role === 'watch') return;
    // Cuando le cantan a un equipo contestan todos: la compu contesta por sus lugares sin esperar a las personas.
    const a = teamActors(team).find((q) => team.config.ai[q] !== null) ?? null;
    const w = workerRef.current;
    const style = a === null ? null : team.config.ai[a];
    if (a === null || !style || !w) return;
    setThinking(true);
    const started = performance.now();
    const teamVoted = team.hand.answers.some((x, q) => x !== null && teamOf(q) === teamOf(a));
    let timer = 0;
    const onMessage = (e: MessageEvent<{ id: number; action: TeamAction | null }>) => {
      if (e.data.id !== -id) return;
      recordAi(performance.now() - sent);
      const wait = Math.max(0, teamPace(e.data.action, teamVoted) - (performance.now() - started));
      timer = window.setTimeout(() => {
        if (teamRequestRef.current !== id) return;
        setThinking(false);
        if (e.data.action) dispatchTeam(a, e.data.action);
        else setError('La computadora no encontró jugada');
      }, wait);
    };
    w.addEventListener('message', onMessage);
    // Si preguntó los tantos, espera a que le contesten (un rato: si alguien no contesta, sigue sin saberlo).
    const asked = (team.hand.asks ?? []).find((x) => x.seat === a);
    const waiting = !!asked && asked.replies.some((r, q) => r === null && q !== a && teamOf(q) === teamOf(a));
    // Ids negativos: no se cruzan con los del 1 contra 1.
    // Para medir lo que piensa (sin la espera de los tantos).
    let sent = performance.now();
    const askTimer = window.setTimeout(() => {
      sent = performance.now();
      w.postMessage({ id: -id, state: team, me: a, style });
    }, waiting ? ASK_WAIT : 0);
    return () => {
      w.removeEventListener('message', onMessage);
      clearTimeout(askTimer);
      clearTimeout(timer);
      setThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  // Equipos: al empezar la mano, la compu les hace las señas a sus compañeros.
  useEffect(() => {
    if (!team || netRef.current?.role === 'guest' || netRef.current?.role === 'watch') return;
    if (team.hand.kind === 'pica' || team.hand.phase === 'over' || team.winner !== null) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  // Equipos: si un compañero pregunta si tienen tantos, la compu le contesta (la verdad).
  useEffect(() => {
    if (!team || netRef.current?.role === 'guest' || netRef.current?.role === 'watch') return;
    const waiting = team.config.ai.some((style, q) => style !== null && pendingAsk(team, q));
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      let t = teamRef.current;
      if (!t || t.hand.number !== team.hand.number) return;
      t.config.ai.forEach((style, q) => {
        while (style !== null && t && pendingAsk(t, q)) t = teamApply(t, q, { type: 'tell', points: envidoOf(t.hand.dealt[q]) });
      });
      commitTeam(t);
    }, tellPace());
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  // Equipos: si un compañero propone irse al mazo, la compu vota (sí, o "seguimos" si todavía hay partido).
  useEffect(() => {
    if (!team || netRef.current?.role === 'guest' || netRef.current?.role === 'watch') return;
    const waiting = team.config.ai.some((style, q) => style !== null && mazoAsked(team, q));
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      let t = teamRef.current;
      if (!t || t.hand.number !== team.hand.number) return;
      for (let q = 0; q < t.config.ai.length; q++) {
        if (t.config.ai[q] === null || !mazoAsked(t, q)) continue;
        try {
          t = teamApply(t, q, aiMazoVote(t, q) ? { type: 'mazo' } : { type: 'mazoNo' });
        } catch {
          // ya no se puede votar (terminó la baza o la mano): no importa
        }
      }
      commitTeam(t);
    }, tellPace());
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);

  return thinking;
}
