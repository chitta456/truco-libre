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

/**
 * libre: las 40 cartas a la vista y cada uno elige cuál tirar (modos Original, A y C).
 * normal: truco de siempre, con cartas repartidas y ocultas (contra la computadora).
 */
export type GameMode = 'libre' | 'normal';

export interface GameConfig {
  /** Ausente = 'libre' (partidas guardadas antes del modo normal). */
  mode?: GameMode;
  /** Modo normal: se juega con flor. */
  flor?: boolean;
  playerNames: [string, string];
  /** Rival computadora (null o ausente = dos personas en el mismo dispositivo). */
  ai?: { player: PlayerId; style: AiStyle } | null;
  /** Variante A (null = sin fichas). */
  budget: BudgetConfig | null;
  /**
   * Mazo que se gasta. Libre (variante C): las cartas tiradas no vuelven. Normal: salen las cartas que se mostraron
   * (tiradas o mostradas para el envido o la flor); las que nadie vio vuelven. Con menos de 6 se rearma.
   */
  persistentDeck: boolean;
  /** Puntos para ganar (15, 30) o el número exacto (6). */
  target: number;
  /** Modo "a 6 exacto": pasarse = perder, sin falta envido. */
  exact: boolean;
  /** Ya no se usa (12/12/2026: el mazo en primera es regla fija). Queda por partidas guardadas viejas. */
  mazoEnvido?: boolean;
  /**
   * Partida guiada de Aprender: es la única con deshacer y no da monedas, desafíos ni pase (Adriano 14/12/2026:
   * "Sacarla, dejarla solo en el tutorial, y que no de monedas eso"). Nunca va en red.
   */
  guided?: boolean;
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
  scored: ('flor' | 'envido' | 'truco')[];
  /** A 6 exacto: si los dos quedan a 6 (o los dos pasados), se tira una moneda; acá queda quién la ganó. */
  coin?: PlayerId | null;
  /** Modo normal: las 3 cartas que le tocaron a cada uno. */
  dealt?: [CardId[], CardId[]];
  /** Modo normal: las cartas que cada uno todavía tiene en la mano. */
  hands?: [CardId[], CardId[]];
  /** Modo normal: cartas mostradas al final (para demostrar el envido o la flor). */
  shown?: [CardId[], CardId[]];
  /** Modo normal con flor: quién cantó flor. */
  florSung?: [boolean, boolean];
  florAward?: Award | null;
}

export interface GameState {
  config: GameConfig;
  scores: [number, number];
  /** Libre: cartas disponibles para elegir. Normal: el mazo (todas las que todavía no se mostraron). */
  pool: CardId[];
  /** Estado del generador al azar del reparto (modo normal). */
  seed?: number;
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
  | { type: 'flor' }
  | { type: 'nextHand' };
