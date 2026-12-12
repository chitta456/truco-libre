/**
 * Cómo contesta un rival que NO ve mis cartas, para la IA de equipos (la 1v1 usa su propio modelo, medido aparte:
 * ver BLUFF_ACCEPT_* en normal.ts).
 */

/** Probabilidad de que el rival quiera el truco (por nivel) cuando va a perder la mano (no lo sabe) y cuando va a ganar. */
export const ACCEPT_LOSING = [0, 0.45, 0.35, 0.25];
export const ACCEPT_WINNING = 0.9;

/** Tantos con los que el rival quiere un envido por tantos puntos. */
export function envidoThreshold(points: number, falta: boolean): number {
  if (falta) return 31;
  if (points <= 2) return 25;
  if (points <= 3) return 27;
  if (points <= 5) return 28;
  if (points <= 7) return 29;
  return 30;
}

/** Si es una subida, el rival ya había cantado (tiene tantos y ya arriesga lo cantado): quiere con 3 menos. */
export const RAISE_DISCOUNT = 3;
