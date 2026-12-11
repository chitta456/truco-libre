import { PASS_LEVELS, type PassReward } from '../pass';

/**
 * Arma un camino de 30 niveles: `base` monedas en cada nivel, salvo los que se indican (nivel -> premio).
 * Ejemplo: track(50, { 5: { coins: 100 }, 15: { item: 'dorso:beta' } }).
 */
export function track(base: number, special: Record<number, PassReward>): PassReward[] {
  return Array.from({ length: PASS_LEVELS }, (_, i) => special[i + 1] ?? { coins: base });
}
