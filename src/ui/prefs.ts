/** Preferencias de la interfaz (se guardan en el navegador). */
export type PoolOrder = 'palo' | 'fuerza';

export interface UiPrefs {
  /** true: el primer toque marca la carta y hay que confirmar. false: se tira con un toque. */
  confirmPlay: boolean;
  poolOrder: PoolOrder;
}

export const DEFAULT_PREFS: UiPrefs = { confirmPlay: true, poolOrder: 'palo' };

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
