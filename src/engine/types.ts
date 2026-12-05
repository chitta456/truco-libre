import type { CardId } from './cards';

export type PlayerId = 0 | 1;

export function other(p: PlayerId): PlayerId {
  return (1 - p) as PlayerId;
}

/** Variante A: fichas. */
export interface BudgetConfig {
  /** fixed: se reinician cada mano. recharge: se acumulan y se recargan cada mano. */
  mode: 'fixed' | 'recharge';
  /** Modo fixed: fichas por mano. */
  perHand: number;
  /** Modo recharge: fichas iniciales, recarga por mano y tope. */
  start: number;
  recharge: number;
  cap: number;
}

/** Estilo de la IA: calculadora (no miente) o pícara (a veces miente). */
export type AiStyle = 'calculadora' | 'picara';

export interface GameConfig {
  playerNames: [string, string];
  /** Rival computadora (null o ausente = dos personas en el mismo dispositivo). */
  ai?: { player: PlayerId; style: AiStyle } | null;
  /** Variante A (null = sin fichas). */
  budget: BudgetConfig | null;
  /** Variante C: las cartas tiradas no vuelven en las manos siguientes. */
  persistentDeck: boolean;
  /** Puntos para ganar (15, 30) o el número exacto (6). */
  target: number;
  /** Modo "a 6 exacto": pasarse = perder, sin falta envido. */
  exact: boolean;
}

/** 0 = no se cantó, 1 = truco, 2 = retruco, 3 = vale cuatro. */
export type TrucoLevel = 0 | 1 | 2 | 3;
export type EnvidoCall = 'envido' | 'real' | 'falta';
export type BazaResult = PlayerId | 'parda';

export interface Award {
  player: PlayerId;
  points: number;
  reason: string;
}

export interface EnvidoState {
  calls: EnvidoCall[];
  lastCaller: PlayerId | null;
  /** none → pending (esperando respuesta) → declaring (se quiso) → accepted (declarado) | rejected (no quiero). */
  status: 'none' | 'pending' | 'declaring' | 'accepted' | 'rejected';
  /** Puntos en juego si se quiso. */
  points: number;
  /** Lo que declaró cada jugador ('buenas' = son buenas). */
  declarations: [number | 'buenas' | null, number | 'buenas' | null];
  /** Ganador por declaración: es el único que tiene que demostrar. */
  winner: PlayerId | null;
  /** Lo que tiene que demostrar el ganador. */
  declared: number;
  /** Cartas que el ganador completó del pozo al final de la mano. */
  completion: CardId[];
}

export type HandPhase = 'play' | 'respondTruco' | 'respondEnvido' | 'declare' | 'complete' | 'over';

export interface HandState {
  number: number;
  mano: PlayerId;
  /** Quién tira la próxima carta. */
  turn: PlayerId;
  played: [CardId[], CardId[]];
  bazas: BazaResult[];
  /** Nivel de truco aceptado. */
  trucoLevel: TrucoLevel;
  /** Quién puede subir la apuesta (el último que dijo quiero). null = cualquiera. */
  trucoHolder: PlayerId | null;
  pendingTruco: { caller: PlayerId; level: 1 | 2 | 3 } | null;
  envido: EnvidoState;
  phase: HandPhase;
  /** Ganador de la parte del truco. */
  winner: PlayerId | null;
  endReason: 'bazas' | 'noquiero' | 'mazo' | null;
  trucoAward: Award | null;
  envidoAward: Award | null;
  /** Premios que efectivamente se sumaron (si el envido define la partida, el truco no se suma). */
  scored: ('envido' | 'truco')[];
  /** A 6 exacto: si los dos quedan a 6 (o los dos pasados), se tira una moneda; acá queda quién la ganó. */
  coin?: PlayerId | null;
}

export interface GameState {
  config: GameConfig;
  scores: [number, number];
  /** Cartas disponibles para elegir. */
  pool: CardId[];
  fichas: [number, number];
  hand: HandState;
  winner: PlayerId | null;
  log: string[];
}

export type Action =
  | { type: 'play'; card: CardId }
  | { type: 'truco' }
  | { type: 'envido'; call: EnvidoCall }
  | { type: 'quiero' }
  | { type: 'noQuiero' }
  | { type: 'declare'; points: number }
  | { type: 'sonBuenas' }
  | { type: 'complete'; card: CardId }
  | { type: 'noLlego' }
  | { type: 'mazo' }
  | { type: 'nextHand' };
