import { readWith, write } from '../storage';

/** Preferencias de la interfaz (se guardan en el dispositivo). */
export type PoolOrder = 'palo' | 'fuerza';
/**
 * Mazo (de la tienda, ver shop.ts). dibujado: naipe español (pintas, figuras); moderno: limpio, número grande. Los
 * demás son el dibujado con otros colores.
 */
export type CardStyle = 'dibujado' | 'moderno' | 'antiguo' | 'acuarela' | 'noche' | 'lujo';
/** visible: el mazo (qué cartas ya salieron) siempre en pantalla. boton: se abre con un botón. */
export type DeckView = 'visible' | 'boton';

export interface UiPrefs {
  /** true: el primer toque marca la carta y hay que confirmar. false: se tira con un toque. */
  confirmPlay: boolean;
  poolOrder: PoolOrder;
  cardStyle: CardStyle;
  deckView: DeckView;
  /** Tu nombre (vacío = "Jugador 1"). */
  name: string;
  /** Consejos: contra la compu (truco normal 1 contra 1) sugiere qué hacer y por qué. */
  tips: boolean;
  /** Dorso de las cartas y mantel de la mesa (de la tienda). */
  dorso: string;
  mantel: string;
}

export const DEFAULT_PREFS: UiPrefs = {
  confirmPlay: true,
  poolOrder: 'palo',
  cardStyle: 'dibujado',
  deckView: 'boton',
  name: '',
  tips: false,
  dorso: 'rojo',
  mantel: 'verde',
};

export const loadPrefs = (): UiPrefs => readWith('prefs', DEFAULT_PREFS);

export const savePrefs = (p: UiPrefs): void => write('prefs', p);
