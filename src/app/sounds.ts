import { eventsBetween, teamEventsBetween } from '../audio/events';
import { audio } from '../audio/manager';
import { teamOf, type GameState, type PlayerId, type Seat, type TeamState } from '../engine';

/** Sonidos de una jugada de 1 contra 1. me: quién escucha (null = los dos, en el mismo celular). */
export function playEvents(prev: GameState, next: GameState, p: PlayerId, me: PlayerId | null) {
  audio.play(eventsBetween(prev, next, p), (q) => (me === null ? true : q === me));
}

/** Sonidos de una jugada en equipos, para el que está en el lugar mySeat. */
export function playTeamEvents(prev: TeamState, next: TeamState, seat: Seat, mySeat: Seat) {
  const us = teamOf(mySeat);
  audio.play(teamEventsBetween(prev, next, seat), (t) => t === us);
}
