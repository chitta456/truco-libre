import { describe, expect, it } from 'vitest';
import { isNewer } from './compat';
import { allNovedades, NOVEDADES, pendingNovedades, type Novedad } from './novedades';

const list: Novedad[] = [
  { version: '0.4.0', items: ['d'] },
  { version: '0.3.0', items: ['c'] },
  { version: '0.2.0', items: ['b'] },
];

describe('novedades', () => {
  it('instalación nueva: no muestra nada', () => {
    expect(pendingNovedades(undefined, false, '0.3.0', list)).toEqual([]);
  });

  it('viene de la 50 (jugó, nunca vio novedades): lo de después de 0.1.0 hasta su versión', () => {
    expect(pendingNovedades(undefined, true, '0.3.0', list).map((n) => n.version)).toEqual(['0.3.0', '0.2.0']);
  });

  it('una sola vez por versión', () => {
    expect(pendingNovedades({ visto: '0.3.0' }, true, '0.3.0', list)).toEqual([]);
    expect(pendingNovedades({ visto: '0.2.0' }, true, '0.3.0', list).map((n) => n.version)).toEqual(['0.3.0']);
  });

  it('nunca muestra versiones más nuevas que la app (borradores) y como mucho 3', () => {
    expect(pendingNovedades({ visto: '0.1.0' }, true, '0.1.0', list)).toEqual([]);
    const many = Array.from({ length: 6 }, (_, i) => ({ version: `0.${9 - i}.0`, items: ['x'] }));
    expect(pendingNovedades({ visto: '0.1.0' }, true, '0.9.0', many)).toHaveLength(3);
  });

  it('versión subida sin entrada: nada', () => {
    expect(pendingNovedades({ visto: '0.4.0' }, true, '0.4.1', list)).toEqual([]);
  });

  it('Personalizar: lo lanzado; en la de prueba también el borrador', () => {
    expect(allNovedades('0.3.0', list).map((n) => n.version)).toEqual(['0.3.0', '0.2.0']);
    expect(allNovedades('0.1.0', list, true)).toHaveLength(3);
  });

  it('la lista va de la más nueva a la más vieja, sin repetir y con texto', () => {
    for (let i = 1; i < NOVEDADES.length; i++) expect(isNewer(NOVEDADES[i - 1].version, NOVEDADES[i].version)).toBe(true);
    for (const n of NOVEDADES) {
      expect(n.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(n.items.length).toBeGreaterThan(0);
    }
  });
});
