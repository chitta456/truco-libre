import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, applyAction, available, createGame } from '../engine/game';
import { GUEST, HOST, parseCode, parseGuestMsg, parseHostMsg, randomCode, redact } from './protocol';

describe('red: protocolo', () => {
  const s = createGame({ ...DEFAULT_CONFIG, mode: 'normal', persistentDeck: true, flor: true }, 7);

  it('al invitado no le llegan las cartas del anfitrión ni la semilla', () => {
    const r = redact(s, GUEST);
    expect(r.seed).toBe(0);
    expect(r.hand.hands![HOST]).toEqual([]);
    expect(r.hand.dealt![HOST]).toEqual([]);
    expect(r.hand.hands![GUEST]).toEqual(s.hand.hands![GUEST]);
    // El original no se toca.
    expect(s.hand.hands![HOST]).toHaveLength(3);
  });

  it('con el estado recortado el invitado sabe qué puede hacer', () => {
    let t = applyAction(s, HOST, { type: 'play', card: s.hand.hands![HOST][0] });
    t = redact(t, GUEST);
    expect(available(t, GUEST).playableCards.sort()).toEqual([...s.hand.hands![GUEST]].sort());
  });

  it('códigos de sala', () => {
    const code = randomCode();
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(parseCode(` ${code.toLowerCase()} `)).toBe(code);
    expect(parseCode('AB1CD')).toBeNull(); // el 1 no se usa
    expect(parseCode('ABC')).toBeNull();
  });

  it('descarta mensajes mal formados', () => {
    expect(parseGuestMsg('no es json')).toBeNull();
    expect(parseGuestMsg(JSON.stringify({ t: 'action' }))).toBeNull();
    expect(parseGuestMsg(JSON.stringify({ t: 'hello', v: 1, name: 'x'.repeat(40), token: 'abc' }))).toMatchObject({
      name: 'x'.repeat(16),
    });
    expect(parseGuestMsg(JSON.stringify({ t: 'action', action: { type: 'quiero' } }))).toEqual({
      t: 'action',
      action: { type: 'quiero' },
    });
    expect(parseHostMsg(JSON.stringify({ t: 'state', state: 1, ready: [] }))).toBeNull();
    expect(parseHostMsg(JSON.stringify({ t: 'reject', reason: 'version' }))).toEqual({ t: 'reject', reason: 'version' });
  });
});
