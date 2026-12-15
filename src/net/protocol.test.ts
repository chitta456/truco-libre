import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, applyAction, available, createGame } from '../engine/game';
import { createTeamGame, redactTeam, teamApply, teamAvailable, type TeamConfig } from '../engine/team';
import { GUEST, HOST, NET_VERSION, parseCode, parseGuestMsg, parseHostMsg, randomCode, redact, redactWatch, versionClash } from './protocol';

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
    expect(parseHostMsg(JSON.stringify({ t: 'reject', reason: 'version', v: 9 }))).toEqual({ t: 'reject', reason: 'version', v: 9 });
    expect(parseHostMsg(JSON.stringify({ t: 'reject', reason: 'version', v: 'x' }))).toEqual({ t: 'reject', reason: 'version' });
  });

  it('reacciones: solo las de la lista fija', () => {
    expect(parseGuestMsg(JSON.stringify({ t: 'react', r: 'e:risa' }))).toEqual({ t: 'react', r: 'e:risa' });
    expect(parseGuestMsg(JSON.stringify({ t: 'react', r: 'cualquier texto' }))).toBeNull();
    expect(parseGuestMsg(JSON.stringify({ t: 'react', r: 'toString' }))).toBeNull();
    expect(parseHostMsg(JSON.stringify({ t: 'react', seat: 3, r: 's:mate' }))).toEqual({ t: 'react', seat: 3, r: 's:mate' });
    expect(parseHostMsg(JSON.stringify({ t: 'react', seat: 10, r: 's:mate' }))).toBeNull();
    expect(parseHostMsg(JSON.stringify({ t: 'react', seat: 1, r: 'hola' }))).toBeNull();
    // Un mensaje que esta versión no conoce se ignora (así la 50 ignora las reacciones).
    expect(parseHostMsg(JSON.stringify({ t: 'mirar', algo: 1 }))).toBeNull();
  });

  it('mirar: pedido, quiénes miran y lo que ve el que mira', () => {
    expect(parseGuestMsg(JSON.stringify({ t: 'watch', v: NET_VERSION, name: 'Caro', token: 'k' }))).toEqual({
      t: 'watch',
      v: NET_VERSION,
      name: 'Caro',
      token: 'k',
    });
    expect(parseHostMsg(JSON.stringify({ t: 'reject', reason: 'nowatch' }))).toEqual({ t: 'reject', reason: 'nowatch' });
    const g = createGame({ ...DEFAULT_CONFIG, mode: 'normal' });
    const state = (extra: object) => parseHostMsg(JSON.stringify({ t: 'state', state: g, ready: [false, false], seat: -1, ...extra }));
    // Salas de antes no mandan "watchers": no se puede mirar.
    expect(state({})).toMatchObject({ seat: -1, watchers: null });
    expect(state({ watchers: ['Caro', 7, 'Dani'] })).toMatchObject({ watchers: ['Caro', 'Dani'] });
    // El que mira no ve la mano de nadie ni la semilla, pero sí lo de la mesa.
    const w = redactWatch(applyAction(g, g.hand.mano, { type: 'play', card: g.hand.hands![g.hand.mano][0] }));
    expect(w.seed).toBe(0);
    expect(w.hand.hands).toEqual([[], []]);
    expect(w.hand.dealt).toEqual([[], []]);
    expect(w.hand.played[g.hand.mano]).toHaveLength(1);
    // Equipos: con "lugar" -1 no queda ninguna mano ni seña.
    const config: TeamConfig = {
      size: 2,
      flor: false,
      persistentDeck: false,
      target: 30,
      picaPica: false,
      names: ['A', 'B', 'C', 'D'],
      ai: [null, null, null, null],
    };
    const t0 = teamApply(createTeamGame(config, 5), 1, { type: 'sena', sign: 'cejas' });
    const t = redactTeam(t0, -1);
    expect(t.hand.hands.every((h) => h.length === 0)).toBe(true);
    expect(t.hand.dealt.every((h) => h.length === 0)).toBe(true);
    expect(t.hand.senas).toEqual([]);
  });

  it('versiones distintas: dice quién tiene que actualizar', () => {
    const newer = versionClash(NET_VERSION + 1, 'guest');
    expect(newer.newer).toBe(true);
    expect(newer.text).toContain('actualizá la tuya');
    const older = versionClash(NET_VERSION - 1, 'guest');
    expect(older).toEqual({ newer: false, text: expect.stringContaining('El que creó la sala tiene una versión vieja') });
    expect(versionClash(NET_VERSION - 1, 'host', 'Ana').text).toContain('Ana quiso entrar con una versión vieja');
    expect(versionClash(NET_VERSION + 1, 'host', 'Ana')).toEqual({ newer: true, text: expect.stringContaining('Ana tiene una versión más nueva') });
    // Un anfitrión viejo no manda su versión: no se sabe quién está atrasado.
    expect(versionClash(undefined, 'guest')).toEqual({ newer: false, text: expect.stringContaining('versiones distintas') });
  });

  it('equipos: cada uno ve solo sus cartas y las señas de su equipo', () => {
    const config: TeamConfig = {
      size: 2,
      flor: false,
      persistentDeck: true,
      target: 30,
      picaPica: false,
      names: ['A', 'B', 'C', 'D'],
      ai: [null, null, 'calculadora', null],
    };
    let t = createTeamGame(config, 11);
    t = teamApply(t, 2, { type: 'sena', sign: 'cejas' });
    t = teamApply(t, 1, { type: 'sena', sign: 'guiño' });
    const r = redactTeam(t, 3);
    expect(r.seed).toBe(0);
    for (const q of [0, 1, 2]) expect(r.hand.hands[q]).toEqual([]);
    expect(r.hand.hands[3]).toEqual(t.hand.hands[3]);
    // El 3 es del equipo del 1: ve su seña, no la del 2.
    expect(r.hand.senas.map((x) => x.seat)).toEqual([1]);
    // Con lo que ve sabe qué puede hacer cuando le toca.
    const order = [0, 1, 2];
    for (const q of order) t = teamApply(t, q, { type: 'play', card: t.hand.hands[q][0] });
    expect(teamAvailable(redactTeam(t, 3), 3).playableCards.sort()).toEqual([...t.hand.hands[3]].sort());
    // El original no se toca.
    expect(t.hand.hands[0]).toHaveLength(2);
  });

  it('mensajes de la sala de equipos', () => {
    expect(
      parseHostMsg(JSON.stringify({ t: 'lobby', lobby: { seats: ['Ana', null, 'Beto', 7], you: 2, summary: '2 contra 2' } })),
    ).toEqual({ t: 'lobby', lobby: { seats: ['Ana', null, 'Beto', null], you: 2, summary: '2 contra 2' } });
    expect(parseHostMsg(JSON.stringify({ t: 'lobby', lobby: { seats: 'x', you: 1 } }))).toBeNull();
    // Un estado viejo (sin lugar) es del invitado de 1 contra 1.
    expect(parseHostMsg(JSON.stringify({ t: 'state', state: { hand: {} }, ready: [1, 0] }))).toMatchObject({
      seat: GUEST,
      ready: [true, false],
      away: [],
    });
    expect(parseHostMsg(JSON.stringify({ t: 'state', state: { hand: {} }, ready: [], seat: 3, away: [1, 'x'] }))).toMatchObject({
      seat: 3,
      away: [1],
    });
    expect(parseGuestMsg(JSON.stringify({ t: 'action', action: { type: 'sena', sign: 'cejas' } }))).toEqual({
      t: 'action',
      action: { type: 'sena', sign: 'cejas' },
    });
  });
});
