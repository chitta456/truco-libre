/**
 * Lo que se dice en voz alta. manager.ts arma los cantos con esto; voice.ts busca cada uno en las voces armadas
 * (public/voces, ver docs/VOCES.md) por su id, que es también el nombre del archivo.
 */
import { ENVIDO_VALUES } from '../engine/cards';
import { ENVIDO_NAMES } from '../engine/game';
import type { EnvidoCall } from '../engine/types';

export const TRUCO_PHRASES = ['', '¡Truco!', '¡Quiero retruco!', '¡Quiero vale cuatro!'] as const;
export const envidoPhrase = (call: EnvidoCall): string =>
  `¡${ENVIDO_NAMES[call][0].toUpperCase()}${ENVIDO_NAMES[call].slice(1)}!`;
export const answerPhrase = (yes: boolean): string => (yes ? '¡Quiero!' : 'No quiero');
export const declarePhrase = (points: number | 'buenas'): string => (points === 'buenas' ? 'Son buenas' : `${points}`);
export const FLOR = '¡Flor!';
export const MAZO = 'Me voy al mazo';

const NUMBERS: Record<number, string> = {
  0: 'Cero',
  1: 'Uno',
  2: 'Dos',
  3: 'Tres',
  4: 'Cuatro',
  5: 'Cinco',
  6: 'Seis',
  7: 'Siete',
  20: 'Veinte',
  21: 'Veintiuno',
  22: 'Veintidós',
  23: 'Veintitrés',
  24: 'Veinticuatro',
  25: 'Veinticinco',
  26: 'Veintiséis',
  27: 'Veintisiete',
  28: 'Veintiocho',
  29: 'Veintinueve',
  30: 'Treinta',
  31: 'Treinta y uno',
  32: 'Treinta y dos',
  33: 'Treinta y tres',
};

export interface Canto {
  /** Nombre del archivo en cada voz (sin extensión). */
  id: string;
  /** Lo que manda manager.ts (y lo que lee la voz del celular si falta el audio). */
  text: string;
  /** Lo que se graba. */
  dice: string;
}

/** Todo lo que se puede decir, primero lo que más se oye. */
export const CANTOS: readonly Canto[] = [
  { id: 'truco', text: TRUCO_PHRASES[1], dice: '¡Truco!' },
  { id: 'envido', text: envidoPhrase('envido'), dice: '¡Envido!' },
  { id: 'quiero', text: answerPhrase(true), dice: '¡Quiero!' },
  { id: 'no-quiero', text: answerPhrase(false), dice: 'No quiero' },
  { id: 'retruco', text: TRUCO_PHRASES[2], dice: '¡Quiero retruco!' },
  { id: 'real-envido', text: envidoPhrase('real'), dice: '¡Real envido!' },
  { id: 'falta-envido', text: envidoPhrase('falta'), dice: '¡Falta envido!' },
  { id: 'son-buenas', text: declarePhrase('buenas'), dice: 'Son buenas' },
  { id: 'mazo', text: MAZO, dice: 'Me voy al mazo' },
  { id: 'vale-cuatro', text: TRUCO_PHRASES[3], dice: '¡Quiero vale cuatro!' },
  { id: 'flor', text: FLOR, dice: '¡Flor!' },
  ...ENVIDO_VALUES.map((n) => ({ id: `tantos-${n}`, text: declarePhrase(n), dice: NUMBERS[n] })),
];

const BY_TEXT = new Map(CANTOS.map((c) => [c.text, c.id]));
/** El id de un texto de manager.ts (undefined = no está en la lista: se dice con la voz del celular). */
export const cantoId = (text: string): string | undefined => BY_TEXT.get(text);
