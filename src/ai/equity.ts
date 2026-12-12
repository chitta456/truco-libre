/**
 * Cuánto vale un marcador. No alcanza con la diferencia de puntos: llegar a los puntos de la partida vale mucho, pero
 * no infinitamente más que ir 25 a 5 (que es casi ganarla). Se calcula la probabilidad de ganar la partida con un
 * modelo simple: en cada mano uno de los dos (mitad y mitad) se lleva unos puntos (de 1 a 5, más seguido 1 o 2).
 *
 * matchValue devuelve un número en "puntos": al empezar la partida, un punto de diferencia vale más o menos 1. Ganar
 * la partida vale `scale` y perderla `-scale`.
 */
const STEP: readonly [number, number][] = [
  [1, 0.3],
  [2, 0.35],
  [3, 0.2],
  [4, 0.1],
  [5, 0.05],
];

interface Table {
  /** p[a * n + b]: probabilidad de ganar cuando me faltan a puntos y al otro b (1 ≤ a, b ≤ target). */
  p: Float64Array;
  n: number;
  scale: number;
}

const tables = new Map<number, Table>();
// La búsqueda de la elección libre lo llama muchísimas veces seguidas con los mismos puntos de partida.
let last: Table | null = null;
let lastTarget = -1;

function table(target: number): Table {
  if (target === lastTarget) return last!;
  const hit = tables.get(target);
  if (hit) {
    last = hit;
    lastTarget = target;
    return hit;
  }
  const n = target + 1;
  const p = new Float64Array(n * n);
  const get = (a: number, b: number) => (a <= 0 ? 1 : b <= 0 ? 0 : p[a * n + b]);
  for (let a = 1; a <= target; a++)
    for (let b = 1; b <= target; b++) {
      let v = 0;
      for (const [d, w] of STEP) v += 0.5 * w * (get(a - d, b) + get(a, b - d));
      p[a * n + b] = v;
    }
  // Un punto arriba contra un punto abajo al empezar: 2 puntos de diferencia.
  const slope = (get(target - 1, target) - get(target, target - 1)) / 2;
  const t = { p, n, scale: 1 / (2 * slope) };
  tables.set(target, t);
  last = t;
  lastTarget = target;
  return t;
}

/** Probabilidad de ganar la partida con estos puntos. */
export function winChance(mine: number, theirs: number, target: number): number {
  if (mine >= target) return 1;
  if (theirs >= target) return 0;
  const t = table(target);
  return t.p[(target - mine) * t.n + (target - theirs)];
}

/** Valor del marcador para el que tiene `mine` (ver arriba). */
export function matchValue(mine: number, theirs: number, target: number): number {
  const t = table(target);
  if (mine >= target) return t.scale;
  if (theirs >= target) return -t.scale;
  return (2 * t.p[(target - mine) * t.n + (target - theirs)] - 1) * t.scale;
}

/**
 * Cuánto vale un punto ahora comparado con lo que vale al empezar (1), entre 0,02 y 1. Con la partida casi definida
 * (29 a 5) tiende a 0: los márgenes fijos de las IA ("querer solo si conviene por 0,25") se multiplican por esto. Sin
 * eso, al final todas las opciones parecían iguales y la compu decía no quiero teniendo 29 de tantos (reporte dic 2026).
 */
export function pointWeight(mine: number, theirs: number, target: number): number {
  if (mine >= target || theirs >= target) return 1;
  const now = matchValue(mine, theirs, target);
  const up = matchValue(mine + 1, theirs, target) - now;
  const down = now - matchValue(mine, theirs + 1, target);
  return Math.min(1, Math.max(0.02, (up + down) / 2));
}

/** Cuánto mejor (en puntos) tiene que ser querer el envido que no quererlo. */
const ENVIDO_MARGIN = 0.25;

/**
 * Querer un envido: solo si conviene de verdad. Si da casi lo mismo, no se quiere (querer sin tantos no asusta a
 * nadie: después solo queda mostrar). La excepción es cuando no querer ya hace perder la partida. `weight`: ver
 * pointWeight (la IA de equipos no lo pasa).
 */
export function wantsEnvido(quiero: number, noQuiero: number, target: number, weight = 1): boolean {
  const lost = noQuiero <= -table(target).scale + 1e-9;
  return lost ? quiero > noQuiero : quiero > noQuiero + ENVIDO_MARGIN * weight;
}
