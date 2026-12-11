import type { Suit } from './engine';

/**
 * Cosméticos definidos con datos (dic 2026): los mazos, dorsos y manteles de cada temporada (y los regalos) se
 * describen con colores y un dibujo de una lista fija. Así una temporada nueva es un archivo de datos, sin CSS ni
 * SVG nuevos (ver PASES.md). Los colores llegan a la pantalla como variables CSS (reglas .deck-data, .back-data y
 * [data-mantel-data] en styles/shop.css). Este archivo no depende de React: lo usa también el servidor.
 */

/** Colores de un palo en el naipe dibujado. */
export interface SuitInk {
  /** Relleno de las pintas y las figuras. */
  pip: string;
  /** Contorno de las pintas. */
  pipInk: string;
  /** Números y filete. */
  ink: string;
}

/** Un mazo: el naipe dibujado con otros colores y, si se quiere, un sello chico en cada carta. */
export interface DeckLook {
  /** Fondo de la carta. */
  paper: string;
  /** Fondo de las de oro (si no, el mismo). */
  paperOro?: string;
  /** Borde de la carta. */
  edge: string;
  /** Recuadro de las figuras (sota, caballo, rey). */
  panel: string;
  /** Dorados (empuñaduras, coronas, bordes de copas). */
  gold?: string;
  suits: Record<Suit, SuitInk>;
  /** Texto chico abajo de cada carta (hasta 16 letras), por ejemplo "FUNDADOR". */
  seal?: string;
  sealInk?: string;
}

/** Dibujos de dorso disponibles. */
export const DORSO_PATTERNS = ['aspas', 'rombos', 'franja', 'gema', 'sello'] as const;
export type DorsoPattern = (typeof DORSO_PATTERNS)[number];

/** Un dorso: tres colores y un dibujo de la lista. */
export interface DorsoLook {
  bg: string;
  inner: string;
  /** Líneas del dibujo. */
  line: string;
  /** Franja, gema o sol (según el dibujo). */
  accent: string;
  pattern: DorsoPattern;
  /** Solo para 'sello': hasta 4 letras en el medio. */
  text?: string;
}

export const MANTEL_TEXTURES = ['pano', 'cuero'] as const;
export const MANTEL_PATTERNS = ['liso', 'cuadros', 'rayas'] as const;

/** Un mantel: tres tonos de la mesa, la textura y un dibujo opcional encima. */
export interface MantelLook {
  /** Tono claro (centro de la mesa). */
  hi: string;
  mid: string;
  /** Tono oscuro (bordes). */
  dark: string;
  texture: (typeof MANTEL_TEXTURES)[number];
  pattern: (typeof MANTEL_PATTERNS)[number];
}

/** Variables CSS de un mazo (van en el style de la carta). */
export function deckVars(l: DeckLook): Record<string, string> {
  const v: Record<string, string> = {
    '--d-paper': l.paper,
    '--d-paper-oro': l.paperOro ?? l.paper,
    '--d-edge': l.edge,
    '--d-panel': l.panel,
    '--d-gold': l.gold ?? '#e8b923',
    '--d-seal': l.sealInk ?? l.edge,
  };
  for (const s of ['espada', 'basto', 'oro', 'copa'] as const) {
    v[`--d-${s}-pip`] = l.suits[s].pip;
    v[`--d-${s}-pipink`] = l.suits[s].pipInk;
    v[`--d-${s}-ink`] = l.suits[s].ink;
  }
  return v;
}

/** Variables CSS de un dorso (van en el SVG del dorso). */
export function dorsoVars(l: DorsoLook): Record<string, string> {
  return { '--b-bg': l.bg, '--b-inner': l.inner, '--b-line': l.line, '--b-accent': l.accent };
}

const CUERO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='c'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.035' numOctaves='4' seed='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.1 0 0 0 0 0.05 0 0 0 0 0.02 0 0 0 1.4 -0.55'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23c)'/%3E%3C/svg%3E\")";

const PATTERN: Record<MantelLook['pattern'], string> = {
  liso: 'none',
  cuadros:
    'linear-gradient(90deg, rgba(255, 244, 230, 0.13) 50%, transparent 0) 0 0 / 36px 36px, linear-gradient(rgba(255, 244, 230, 0.13) 50%, transparent 0) 0 0 / 36px 36px',
  rayas: 'repeating-linear-gradient(90deg, rgba(255, 244, 230, 0.1) 0 14px, transparent 14px 42px)',
};

/** Las variables que pone un mantel (para sacarlas al cambiar a uno dibujado). */
export const MANTEL_VARS = ['--mesa-hi', '--mesa', '--mesa-dark', '--mesa-texture', '--mesa-pattern'] as const;

/** Variables CSS de un mantel (van en <html> para la mesa, o en la muestra de la tienda). */
export function mantelVars(l: MantelLook): Record<string, string> {
  return {
    '--mesa-hi': l.hi,
    '--mesa': l.mid,
    '--mesa-dark': l.dark,
    '--mesa-texture': l.texture === 'cuero' ? CUERO : 'var(--felt-fuzz)',
    '--mesa-pattern': PATTERN[l.pattern],
  };
}

const COLOR = /^#[0-9a-f]{6}$/i;

/** ¿Los datos de un cosmético son válidos? (los de temporadas que llegan del servidor se revisan con esto). */
export function validLook(kind: 'mazo' | 'dorso' | 'mantel', look: unknown): boolean {
  if (!look || typeof look !== 'object') return false;
  const l = look as Record<string, unknown>;
  const colors = (...keys: string[]) => keys.every((k) => typeof l[k] === 'string' && COLOR.test(l[k] as string));
  const optColor = (k: string) => l[k] === undefined || colors(k);
  if (kind === 'mazo') {
    const suits = l.suits as Record<string, Record<string, unknown>> | undefined;
    const suitOk = (s: string) =>
      !!suits?.[s] && ['pip', 'pipInk', 'ink'].every((k) => typeof suits[s][k] === 'string' && COLOR.test(suits[s][k] as string));
    const sealOk = l.seal === undefined || (typeof l.seal === 'string' && l.seal.length <= 16);
    return colors('paper', 'edge', 'panel') && optColor('paperOro') && optColor('gold') && optColor('sealInk') && sealOk && ['espada', 'basto', 'oro', 'copa'].every(suitOk);
  }
  if (kind === 'dorso')
    return (
      colors('bg', 'inner', 'line', 'accent') &&
      DORSO_PATTERNS.includes(l.pattern as DorsoPattern) &&
      (l.text === undefined || (typeof l.text === 'string' && l.text.length <= 4))
    );
  return (
    colors('hi', 'mid', 'dark') &&
    (MANTEL_TEXTURES as readonly unknown[]).includes(l.texture) &&
    (MANTEL_PATTERNS as readonly unknown[]).includes(l.pattern)
  );
}
