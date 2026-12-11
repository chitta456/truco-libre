import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { GameState, PlayerId, Seat, TeamState } from '../engine';
import { applyFacts, gameFacts, loadProgress, saveProgress, teamFacts, today, type Facts, type Gain, type Progress } from '../rewards';
import { addCoins, grant, itemByKey, type Inventory } from '../shop';
import { loadDone } from '../ui/lessons';

export interface Toast {
  id: number;
  coins: number;
  /** Nombre del artículo ganado (niveles del pase). */
  item?: string;
  text: string;
}

let toastId = 0;

/** A quién avisarle lo que pasó (la cuenta, para mandarlo al servidor). gained: hubo premio aunque no haya hechos. */
export type FactsSink = MutableRefObject<((facts: Facts[], gained: boolean) => void) | null>;

/**
 * Mira la partida en curso y paga lo que se gana: al terminar cada mano y cada partida (sin deshacer dos veces: se
 * recuerdan las manos ya contadas). Las lecciones se revisan al salir de una. Devuelve el progreso y los avisos.
 */
export function useRewards(
  game: GameState | null,
  team: TeamState | null,
  me: PlayerId | null,
  mySeat: Seat,
  net: boolean,
  inLesson: boolean,
  setInventory: Dispatch<SetStateAction<Inventory>>,
  sink: FactsSink,
) {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const progressRef = useRef(progress);
  const prevGame = useRef(game);
  const prevTeam = useRef(team);

  function replaceProgress(p: Progress) {
    progressRef.current = p;
    setProgress(p);
    saveProgress(p);
  }

  function run(facts: Facts[]) {
    const fresh = facts.filter((f) => !progressRef.current.seen.includes(f.key));
    const { progress: next, gains } = applyFacts(progressRef.current, fresh, today(), loadDone().length);
    if (JSON.stringify(next) === JSON.stringify(progressRef.current)) return;
    replaceProgress(next);
    const coins = gains.reduce((a, g) => a + g.coins, 0);
    const items = gains.flatMap((g) => (g.item ? [g.item] : []));
    if (coins > 0 || items.length) setInventory((inv) => grant(addCoins(inv, coins), items));
    if (gains.length)
      setToasts((t) => [
        ...t,
        ...gains.map((g: Gain) => ({ coins: g.coins, item: g.item && itemByKey(g.item)?.name, text: g.text, id: ++toastId })),
      ]);
    if (fresh.length || gains.length) sink.current?.(fresh, gains.length > 0);
  }

  useEffect(() => {
    const facts: Facts[] = [];
    if (game && game !== prevGame.current) facts.push(...gameFacts(prevGame.current, game, me, net));
    if (team && team !== prevTeam.current) facts.push(...teamFacts(prevTeam.current, team, mySeat, net));
    prevGame.current = game;
    prevTeam.current = team;
    if (facts.length) run(facts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, team]);

  // Al abrir la app y al salir de una lección (también cambia el día de los desafíos).
  useEffect(() => {
    if (!inLesson) run([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inLesson]);

  // Cada aviso se va solo.
  useEffect(() => {
    if (!toasts.length) return;
    const t = window.setTimeout(() => setToasts((all) => all.slice(1)), 3200);
    return () => clearTimeout(t);
  }, [toasts]);

  return { progress, progressRef, replaceProgress, toasts };
}
