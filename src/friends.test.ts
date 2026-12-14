import { describe, expect, it } from 'vitest';
import { cleanName, cleanRules, parseFriendCode, randomFriendCode, searchKey } from './friends';

describe('amigos: nombres y códigos', () => {
  it('el nombre se limpia y tiene que tener de 2 a 20', () => {
    expect(cleanName('  Ana   María ')).toBe('Ana María');
    expect(cleanName('José <b>')).toBe('José b');
    expect(cleanName("O'Higgins_2.0-x")).toBe("O'Higgins_2.0-x");
    expect(cleanName('A')).toBeNull();
    expect(cleanName('...')).toBeNull();
    expect(cleanName('x'.repeat(21))).toBeNull();
    expect(cleanName(42)).toBeNull();
  });

  it('buscar sin tildes ni mayúsculas', () => {
    expect(searchKey('  José  PÉREZ ')).toBe('jose perez');
    expect(searchKey('Ñandú')).toBe('nandu');
  });

  it('el código de amigo: 6 letras sin I, O, 0 ni 1', () => {
    for (let i = 0; i < 50; i++) expect(parseFriendCode(randomFriendCode())).not.toBeNull();
    expect(parseFriendCode('abc-dEf')).toBe('ABCDEF');
    expect(parseFriendCode('ABCDE')).toBeNull();
    expect(parseFriendCode('ABCDE1')).toBeNull();
    expect(parseFriendCode(null)).toBeNull();
  });

  it('las opciones de un reto', () => {
    expect(cleanRules({ points: 30, flor: true })).toEqual({ points: 30, flor: true });
    expect(cleanRules({ points: 6, flor: true })).toBeNull();
    expect(cleanRules({ points: 15 })).toBeNull();
  });
});
