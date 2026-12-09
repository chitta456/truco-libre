/** Preferencias de la interfaz (se guardan en el navegador). */
export type PoolOrder = 'palo' | 'fuerza';
/** dibujado: estilo naipe español (pintas, figuras). moderno: limpio, número grande. */
export type CardStyle = 'dibujado' | 'moderno';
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
}

export const DEFAULT_PREFS: UiPrefs = {
  confirmPlay: true,
  poolOrder: 'palo',
  cardStyle: 'dibujado',
  deckView: 'boton',
  name: '',
  tips: false,
};

const KEY = 'truco-libre/v1/prefs';

export function loadPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UiPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: UiPrefs): void {
  localStorage.setItem(KEY, JSON.stringify(p));
}
