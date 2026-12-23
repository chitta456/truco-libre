import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENVIDO_VALUES } from '../engine/cards';
import { answerPhrase, cantoId, CANTOS, declarePhrase, envidoPhrase, FLOR, MAZO, TRUCO_PHRASES } from './cantos';

describe('cantos', () => {
  it('todo lo que manager.ts puede decir tiene su audio en la lista (docs/VOCES.md), una sola vez', () => {
    const all = [
      ...TRUCO_PHRASES.slice(1),
      ...(['envido', 'real', 'falta'] as const).map(envidoPhrase),
      answerPhrase(true),
      answerPhrase(false),
      declarePhrase('buenas'),
      ...ENVIDO_VALUES.map(declarePhrase),
      FLOR,
      MAZO,
    ];
    expect(CANTOS.map((c) => c.text).sort()).toEqual([...new Set(all)].sort());
    for (const t of all) expect(cantoId(t)).toBeDefined();
    expect(new Set(CANTOS.map((c) => c.id)).size).toBe(CANTOS.length);
    // Los ids son nombres de archivo: minúsculas, números y guiones.
    for (const c of CANTOS) expect(c.id).toMatch(/^[a-z0-9-]+$/);
    expect(CANTOS.find((c) => c.text === '27')?.dice).toBe('Veintisiete');
    expect(envidoPhrase('real')).toBe('¡Real envido!');
  });

  it('la tabla de docs/VOCES.md (la que se pasa para grabar) es la misma lista', () => {
    const doc = readFileSync(new URL('../../docs/VOCES.md', import.meta.url), 'utf8');
    const rows = [...doc.matchAll(/^\| `([a-z0-9-]+)\.mp3` \| (.+) \|$/gm)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual(CANTOS.map((c) => [c.id, c.dice]));
  });
});
