import { describe, expect, it } from 'vitest';
import { validLook } from './looks';
import { DAILY_XP, PASS_LEVELS, levelFor, matchXp, seasonAt } from './pass';
import { EMPTY_PROGRESS, applyFacts, cleanPass, type Facts } from './rewards';
import { SEASONS } from './seasons';
import { CATALOG, buy, forSale, itemByKey, keyOf, owns } from './shop';

const win = (key: string, target = 15): Facts => ({ type: 'match', key, won: true, target, exact: false, size: 1, rival: 'calculadora', mine: target, theirs: 3 });
const loss = (key: string): Facts => ({ type: 'match', key, won: false, target: 15, exact: false, size: 1, rival: 'calculadora', mine: 5, theirs: 15 });

describe('temporadas: los datos (lo que revisar al armar una nueva)', () => {
  it('fechas en orden, sin superponerse, de unos 2 meses', () => {
    const date = /^\d{4}-\d{2}-\d{2}$/;
    SEASONS.forEach((s, i) => {
      expect(s.start).toMatch(date);
      expect(s.end).toMatch(date);
      const days = (Date.parse(s.end) - Date.parse(s.start)) / 86_400_000;
      expect(days, s.id).toBeGreaterThanOrEqual(42);
      expect(days, s.id).toBeLessThanOrEqual(75);
      if (i > 0) expect(s.start >= SEASONS[i - 1].end, `${s.id} empieza antes de que termine la anterior`).toBe(true);
    });
    expect(new Set(SEASONS.map((s) => s.id)).size).toBe(SEASONS.length);
  });

  it('30 niveles con premio, artículos que existen y se pueden conseguir, colores válidos', () => {
    for (const s of SEASONS) {
      expect(s.free, s.id).toHaveLength(PASS_LEVELS);
      if (s.premium) expect(s.premium, s.id).toHaveLength(PASS_LEVELS);
      for (const r of [...s.free, ...(s.premium ?? [])]) {
        expect(!!r.coins !== !!r.item, `${s.id}: cada nivel da monedas o un artículo`).toBe(true);
        if (r.item) expect(itemByKey(r.item), r.item).toBeDefined();
      }
      if (s.star) expect(itemByKey(s.star.item), s.star.item).toBeDefined();
      const reachable = new Set([...s.free, ...(s.premium ?? [])].flatMap((r) => (r.item ? [r.item] : [])).concat(s.star ? [s.star.item] : []));
      for (const item of s.items) {
        expect(validLook(item.kind, item.look), `${s.id} ${item.kind}:${item.id}`).toBe(true);
        expect(reachable.has(`${item.kind}:${item.id}`), `${item.kind}:${item.id} no se consigue en ningún nivel`).toBe(true);
      }
    }
    expect(new Set(CATALOG.map(keyOf)).size).toBe(CATALOG.length);
  });

  it('el ritmo: jugando ~30 min por día se completa con margen; jugando poco, más o menos la mitad', () => {
    for (const s of SEASONS) {
      const days = (Date.parse(s.end) - Date.parse(s.start)) / 86_400_000;
      const total = PASS_LEVELS * s.levelXp;
      // 30 min: 3 o 4 partidas a 15 (la mitad ganadas), el desafío fácil y el medio, y el difícil 1 de cada 3 días.
      const daily = 3.5 * ((matchXp({ won: true, target: 15, exact: false }) + matchXp({ won: false, target: 15, exact: false })) / 2) + DAILY_XP[0] + DAILY_XP[1] + DAILY_XP[2] / 3;
      const finish = total / daily;
      expect(finish, `${s.id}: se termina en ${finish.toFixed(0)} días`).toBeGreaterThan(days * 0.55);
      expect(finish, `${s.id}: se termina en ${finish.toFixed(0)} días`).toBeLessThan(days * 0.9);
      // Poco: 3 días por semana a ese ritmo.
      const casual = levelFor(s, ((daily * 3) / 7) * days);
      expect(casual, s.id).toBeGreaterThanOrEqual(10);
      expect(casual, s.id).toBeLessThanOrEqual(22);
    }
  });
});

describe('pase', () => {
  const T0 = SEASONS[0];
  const day = T0.start;

  it('las partidas dan experiencia y cada nivel paga una vez', () => {
    expect(matchXp({ won: true, target: 30, exact: false })).toBe(60);
    expect(matchXp({ won: false, target: 15, exact: false })).toBe(15);
    let p = EMPTY_PROGRESS;
    // 5 a 30 ganadas = 300 = nivel 1.
    const r = applyFacts(p, Array.from({ length: 5 }, (_, i) => win(`a${i}`, 30)), day, 0);
    p = r.progress;
    // 300 de las partidas (+ algún desafío del día que se haya cumplido).
    expect(p.pass).toMatchObject({ season: T0.id, level: 1 });
    expect(p.pass.xp).toBeGreaterThanOrEqual(300);
    expect(p.pass.xp).toBeLessThan(600);
    expect(r.gains.filter((g) => g.source === 'pass')).toEqual([{ coins: 50, text: 'Pase: nivel 1', source: 'pass' }]);
    // Lo mismo otra vez no cuenta (ya visto) y no se vuelve a pagar el nivel.
    const again = applyFacts(p, Array.from({ length: 5 }, (_, i) => win(`a${i}`, 30)), day, 0);
    expect(again.gains).toEqual([]);
  });

  it('un nivel con artículo lo da (en el 15, el dorso de la temporada)', () => {
    let p = { ...EMPTY_PROGRESS, pass: { season: T0.id, xp: 14 * T0.levelXp, level: 14 } };
    const r = applyFacts(p, [win('x', 30), win('y', 30), win('z', 30), win('w', 30), win('v', 30)], day, 0);
    p = r.progress;
    expect(p.pass.level).toBe(15);
    expect(r.gains.find((g) => g.source === 'pass')).toMatchObject({ item: 'dorso:beta', coins: 0 });
  });

  it('perder también suma, y los desafíos del día suman experiencia', () => {
    const r = applyFacts(EMPTY_PROGRESS, [loss('l1'), loss('l2'), loss('l3')], day, 0);
    // 3 perdidas = 45 + el desafío fácil "Terminá 3 partidas" si es el de hoy.
    expect(r.progress.pass.xp).toBeGreaterThanOrEqual(45);
  });

  it('fuera de temporada no hay pase; con temporada nueva arranca de cero', () => {
    expect(seasonAt(SEASONS, '2020-01-01')).toBeNull();
    const old = { ...EMPTY_PROGRESS, pass: { season: 'vieja', xp: 5000, level: 16 } };
    expect(applyFacts(old, [], day, 0).progress.pass).toEqual({ season: T0.id, xp: 0, level: 0 });
    expect(applyFacts(old, [win('q')], '2020-01-01', 0).progress.pass).toEqual({ season: '', xp: 0, level: 0 });
  });

  it('lo guardado se limpia: temporada que no existe, nivel mayor que la XP', () => {
    expect(cleanPass({ season: 'nada', xp: 10, level: 1 })).toEqual({ season: '', xp: 0, level: 0 });
    expect(cleanPass({ season: T0.id, xp: 650, level: 30 })).toEqual({ season: T0.id, xp: 650, level: 2 });
    expect(cleanPass({ season: T0.id, xp: 9e9, level: 3 }, 3000)).toEqual({ season: T0.id, xp: 3000, level: 3 });
  });

  it('lo de temporada no se vende: solo se tiene si se ganó', () => {
    const fundador = itemByKey('mazo:fundador')!;
    expect(forSale(fundador)).toBe(false);
    expect(owns({ coins: 0, owned: [] }, fundador)).toBe(false);
    expect(buy({ coins: 99_999, owned: [] }, fundador)).toBeNull();
    expect(owns({ coins: 0, owned: ['mazo:fundador'] }, fundador)).toBe(true);
    expect(fundador.unlock).toMatch(/beta/);
    expect(itemByKey('dorso:beta')!.unlock).toBe('Temporada 0 · pase, nivel 15');
  });
});
