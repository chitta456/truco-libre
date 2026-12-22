import { APP_VERSION, isNewer } from './compat';

/**
 * "¿Qué hay de nuevo?" (pedido de Adriano, 18/12/2026: "cuando se actualiza, quiero que salte una ventana emergente
 * con los cambios nuevos, para que sepan qué se añadió"). Una entrada por versión lanzada, la más nueva PRIMERO, con
 * la misma versión que package.json de ese lanzamiento (si no coinciden, no sale). Los textos los aprueba Adriano
 * antes de lanzar. Va dentro de la app: la web y la app del mismo commit muestran lo mismo, sin pedir nada al servidor.
 */
export interface Novedad {
  version: string;
  /** Frases cortas, en lenguaje de jugador. */
  items: string[];
}

export const NOVEDADES: Novedad[] = [
  {
    // BORRADOR: falta que Adriano apruebe los textos antes de lanzar.
    version: '0.3.0',
    items: [
      '📶 Con amigos anda mejor con datos móviles: si los celulares no se pueden conectar directo, los conectamos nosotros.',
      '🛰️ Las salas usan un servidor propio, con otro de respaldo por si falla.',
      '🤝 Podés seguir jugando en red con quien todavía no actualizó.',
    ],
  },
  {
    // Aprobados por Adriano el 18/12/2026 ("confirmo ambas": textos y número 0.2.0).
    version: '0.2.0',
    items: [
      '👥 Amigos: agregalos con tu código o buscándolos por nombre, y retalos a una partida.',
      '👀 Mirar partidas: entrá con el código de la sala o desde tu lista de amigos.',
      '😄 Reacciones: emojis, frases y stickers durante la partida (y podés silenciar al rival).',
      '🃏 "Al mazo" ahora está abajo a la izquierda y te pregunta antes de irte.',
      '🔗 Los links de sala que mandás desde la app ya abren bien.',
      '🔔 Te avisamos cuando haya una versión nueva.',
      '🛠️ Arreglos que nos mandaron por "¿Algo que debamos mejorar?". ¡Gracias!',
    ],
  },
];

/** La última versión que salió sin esta ventana (la 50 de Play): el que viene de ahí ve lo de después. */
export const BEFORE_NOVEDADES = '0.1.0';

/** Lo guardado: la última versión cuyas novedades ya vio. */
export type NovedadesSeen = { visto?: string };

/** Hasta cuántas versiones juntas se muestran si se saltó varias. */
const MAX = 3;

/**
 * Qué mostrar al abrir. seen = lo guardado (undefined si nunca se guardó); played = ya había usado la app antes
 * (hay otras cosas guardadas). Instalación nueva: nada (y se marca como visto). Sin entradas para mostrar: nada.
 */
export function pendingNovedades(seen: NovedadesSeen | undefined, played: boolean, mine = APP_VERSION, list = NOVEDADES): Novedad[] {
  const from = typeof seen?.visto === 'string' ? seen.visto : played ? BEFORE_NOVEDADES : null;
  if (from === null) return [];
  return list.filter((n) => isNewer(n.version, from) && !isNewer(n.version, mine)).slice(0, MAX);
}

/** Para "Novedades" en Personalizar: las de esta versión y anteriores (en la de prueba, también el borrador). */
export function allNovedades(mine = APP_VERSION, list = NOVEDADES, dev = false): Novedad[] {
  return dev ? list : list.filter((n) => !isNewer(n.version, mine));
}
