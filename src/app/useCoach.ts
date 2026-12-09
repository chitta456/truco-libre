import { useEffect, useRef, useState } from 'react';
import { actor, isNormal, type GameState } from '../engine';
import type { Advice } from '../ai/coach';
import { markDone } from '../ui/lessons';
import type { Net } from './net';
import { newAiWorker } from './useComputer';

/**
 * Consejos: en tu turno le pregunta a la IA qué haría y por qué (en un worker aparte, para no demorar a la compu).
 * Solo contra la compu en truco normal 1 contra 1. advice: undefined = pensándolo, null = no hay.
 */
export function useCoach(game: GameState | null, net: Net | null, tips: boolean) {
  const [advice, setAdvice] = useState<Advice | null | undefined>(undefined);
  const coachRef = useRef<Worker | null>(null);
  const coachIdRef = useRef(0);

  useEffect(
    () => () => {
      coachRef.current?.terminate();
      coachRef.current = null;
    },
    [],
  );

  const coachOn = !!game && !net && !!game.config.ai && isNormal(game) && tips;
  const coachTurn = coachOn && game!.winner === null && actor(game!) !== null && actor(game!) !== game!.config.ai!.player;
  useEffect(() => {
    setAdvice(undefined);
    if (!coachTurn || !game) return;
    const w = (coachRef.current ??= newAiWorker());
    const id = ++coachIdRef.current;
    const onMessage = (e: MessageEvent<{ id: number; advice: Advice | null }>) => {
      if (e.data.id === id) setAdvice(e.data.advice);
    };
    w.addEventListener('message', onMessage);
    w.postMessage({ kind: 'coach', id, state: game, me: actor(game) });
    return () => w.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, coachTurn]);

  // La partida guiada cuenta como hecha al terminar una partida con consejos.
  useEffect(() => {
    if (coachOn && game!.winner !== null) markDone('partida');
  }, [coachOn, game]);

  return { coachTurn, advice };
}
