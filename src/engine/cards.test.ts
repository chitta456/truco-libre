import { describe, expect, it } from 'vitest';
import { FULL_DECK, envidoOf, power } from './cards';

describe('cartas', () => {
  it('el mazo tiene 40 cartas distintas', () => {
    expect(FULL_DECK).toHaveLength(40);
    expect(new Set(FULL_DECK).size).toBe(40);
  });

  it('respeta la jerarquía del truco', () => {
    const order = ['1-espada', '1-basto', '7-espada', '7-oro', '3-copa', '2-oro', '1-copa', '12-basto', '11-oro', '10-copa', '7-copa', '6-espada', '5-oro', '4-basto'] as const;
    const powers = order.map(power);
    expect(powers).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(power('1-oro')).toBe(power('1-copa'));
    expect(power('7-basto')).toBe(power('7-copa'));
  });

  it('calcula los tantos', () => {
    expect(envidoOf(['7-copa', '6-copa'])).toBe(33);
    expect(envidoOf(['1-espada', '12-espada'])).toBe(21);
    expect(envidoOf(['10-oro', '11-oro'])).toBe(20);
    expect(envidoOf(['4-oro', '5-copa'])).toBe(5);
    expect(envidoOf(['10-oro', '11-copa'])).toBe(0);
    expect(envidoOf(['7-oro', '6-oro', '5-oro'])).toBe(33);
    expect(envidoOf(['7-oro', '1-copa', '2-copa'])).toBe(23);
    expect(envidoOf([])).toBe(0);
  });
});
