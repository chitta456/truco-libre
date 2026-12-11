import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { GameState, PlayerId, Seat, TeamState } from '../engine';
import { applyFacts, gameFacts, loadProgress, saveProgress, teamFacts, today, type Facts, type Gain, type Progress } from '../rewards';
import { addCoins, type Inventory } from '../shop';
import { loadDone } from '../ui/lessons';

export interface Toast extends Gain {
  id: number;
}

let toastId = 0;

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
) {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const progressRef = useRef(progress);
  const prevGame = useRef(game);
  const prevTeam = useRef(team);

  function run(facts: Facts[]) {
    const { progress: next, gains } = applyFacts(progressRef.current, facts, today(), loadDone().length);
    if (JSON.stringify(next) === JSON.stringify(progressRef.current)) return;
    progressRef.current = next;
    setProgress(next);
    saveProgress(next);
    const coins = gains.reduce((a, g) => a + g.coins, 0);
    if (coins > 0) setInventory((inv) => addCoins(inv, coins));
    if (gains.length) setToasts((t) => [...t, ...gains.map((g) => ({ ...g, id: ++toastId }))]);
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

  return { progress, toasts };
}
