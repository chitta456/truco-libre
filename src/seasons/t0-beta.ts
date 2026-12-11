import type { Season } from '../pass';
import { track } from './tools';

/** El regalo para los que entran con Google durante la beta (lo da el servidor; ver server/src/cuentas.ts). */
export const BETA_GIFT = 'mazo:fundador';

/**
 * Temporada 0: la beta (dic 2026 – feb 2027). Es la de prueba: sirve de modelo para las siguientes (ver PASES.md).
 * Premio estrella: el mazo Fundador, que se regala a todos los que entran con Google mientras dura la beta (el
 * servidor lo deja de dar cuando se apaga REGALO_FUNDADOR). Sin camino premium.
 */
export const T0: Season = {
  id: 't0',
  name: 'Temporada 0: la beta',
  short: 'Temporada 0',
  theme: 'Para los primeros que se sentaron a la mesa.',
  start: '2026-12-01',
  end: '2027-02-01',
  levelXp: 300,
  free: track(50, {
    5: { coins: 100 },
    10: { coins: 100 },
    15: { item: 'dorso:beta' },
    20: { coins: 150 },
    25: { coins: 200 },
    30: { item: 'mantel:beta' },
  }),
  star: { item: BETA_GIFT, how: 'Regalo por entrar con Google durante la beta' },
  items: [
    {
      kind: 'mazo',
      id: 'fundador',
      name: 'Fundador',
      text: 'Para los que probaron el juego antes que nadie. ¡Gracias!',
      look: {
        paper: '#fbf5e4',
        paperOro: '#fbedc4',
        edge: '#b8860b',
        panel: '#fff8e3',
        gold: '#d9a521',
        seal: 'FUNDADOR',
        sealInk: '#9a7414',
        suits: {
          espada: { pip: '#2f5fb8', pipInk: '#0f2a5c', ink: '#1e3a8a' },
          basto: { pip: '#2f7d3a', pipInk: '#0f3d18', ink: '#14532d' },
          oro: { pip: '#e3aa1c', pipInk: '#7a5300', ink: '#8a5300' },
          copa: { pip: '#c0392b', pipInk: '#5c0f0f', ink: '#991b1b' },
        },
      },
    },
    {
      kind: 'dorso',
      id: 'beta',
      name: 'Sello beta',
      text: 'Verde botella y dorado, con la β de la primera temporada.',
      look: { bg: '#0f3d24', inner: '#14532d', line: '#e8c66a', accent: '#e8c66a', pattern: 'sello', text: 'β' },
    },
    {
      kind: 'mantel',
      id: 'beta',
      name: 'Paño de la beta',
      text: 'Verde botella con rayas finas: el de la primera temporada.',
      look: { hi: '#2a6b4f', mid: '#1c4d38', dark: '#0f2e21', texture: 'pano', pattern: 'rayas' },
    },
  ],
};
