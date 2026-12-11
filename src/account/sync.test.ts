import { describe, expect, it } from 'vitest';
import { handleAccount } from '../../server/src/cuentas';
import { fakeGoogle, memoryD1 } from '../../server/src/testing';
import { EMPTY_PROGRESS, applyFacts, type Facts } from '../rewards';
import { START_COINS } from '../shop';
import { createApi, type AccountState } from './api';
import { afterSync, queue, sync, withPending, type SavedAccount } from './sync';

const NOW = Date.parse('2026-12-11T15:00:00Z');
const DAY = '2026-12-11';

/** La app hablando con el Worker de verdad (en memoria), con tokens firmados por un "Google" propio. */
async function world() {
  const g = await fakeGoogle();
  const db = memoryD1();
  let online = true;
  const send: typeof fetch = async (url, init) => {
    if (!online) throw new TypeError('Failed to fetch');
    return handleAccount(new Request(url as string, init), { DB: db, REGALO_FUNDADOR: 'no' }, ['https://localhost'], { keys: g.keys, now: () => NOW });
  };
  const device = (uid: string) => createApi('https://srv.example/cuenta', () => g.token(uid, NOW / 1000), send);
  return { device, setOnline: (v: boolean) => (online = v) };
}

const win = (key: string): Facts => ({ type: 'match', key, won: true, target: 15, exact: false, size: 1, rival: 'calculadora', mine: 15, theirs: 4 });

/** Un celular: su copia local y su cuenta guardada. */
function phone(local: AccountState, acc: SavedAccount) {
  const s = { local, acc };
  return {
    s,
    async sync(api: ReturnType<Awaited<ReturnType<typeof world>>['device']>) {
      const r = await sync(() => s.acc, () => s.local, api, () => DAY, () => 0);
      s.acc = afterSync(s.acc, r);
      if (r.state) s.local = withPending(r.state, s.acc.pending, DAY, 0);
      return r;
    },
    /** Termina una partida: se suma en el celular y queda para mandar. */
    play(f: Facts) {
      const { progress, gains } = applyFacts(s.local.progress, [f], DAY, 0);
      s.local = { ...s.local, coins: s.local.coins + gains.reduce((a, x) => a + x.coins, 0), progress };
      s.acc = queue(s.acc, [f]);
    },
  };
}

describe('cuenta: celular y servidor', () => {
  it('lo que manda un servidor más viejo (sin el pase) se completa y no rompe la app', () => {
    const { pass: _, ...old } = EMPTY_PROGRESS;
    const state = { coins: 345, owned: ['dorso:azul', 'cosa:rara'], progress: old } as unknown as AccountState;
    const v = withPending(state, [], DAY, 0);
    expect(v.progress.pass).toEqual(EMPTY_PROGRESS.pass);
    expect(v.owned).toEqual(['dorso:azul']);
    const win: Facts = { type: 'match', key: 'm1', won: true, target: 30, exact: false, size: 1, rival: 'calculadora', mine: 30, theirs: 10 };
    expect(withPending(state, [win], DAY, 0).progress.pass.xp).toBeGreaterThan(0);
  });

  it('entrar por primera vez sube lo del celular; otro celular trae lo mismo', async () => {
    const w = await world();
    const a = phone({ coins: 450, owned: ['dorso:azul'], progress: EMPTY_PROGRESS }, { uid: 'ana', name: 'Ana', synced: false, pending: [] });
    const r = await a.sync(w.device('ana'));
    expect(r.created).toBe(true);
    expect(a.s.local).toMatchObject({ coins: 450, owned: ['dorso:azul'] });
    // En otro celular, con lo de arranque: gana lo de la cuenta.
    const b = phone({ coins: START_COINS, owned: [], progress: EMPTY_PROGRESS }, { uid: 'ana', name: 'Ana', synced: false, pending: [] });
    const rb = await b.sync(w.device('ana'));
    expect(rb.created).toBe(false);
    expect(b.s.local).toMatchObject({ coins: 450, owned: ['dorso:azul'] });
  });

  it('al abrir la app trae lo que cambió en otro celular', async () => {
    const w = await world();
    const a = phone({ coins: 900, owned: [], progress: EMPTY_PROGRESS }, { uid: 'eva', name: 'Eva', synced: false, pending: [] });
    const b = phone({ coins: START_COINS, owned: [], progress: EMPTY_PROGRESS }, { uid: 'eva', name: 'Eva', synced: false, pending: [] });
    await a.sync(w.device('eva'));
    await b.sync(w.device('eva'));
    expect((await w.device('eva').buy('dorso', 'azul')).ok).toBe(true);
    // Sin nada pendiente, sync no pregunta nada; con poke (lo que hace la app al abrir) trae lo nuevo.
    await b.sync(w.device('eva'));
    expect(b.s.local.coins).toBe(900);
    b.s.acc = { ...b.s.acc, poke: true };
    await b.sync(w.device('eva'));
    expect(b.s.local).toMatchObject({ coins: 600, owned: ['dorso:azul'] });
    expect(b.s.acc.poke).toBe(false);
  });

  it('sin internet se juega igual y al volver se cobra lo pendiente, una sola vez', async () => {
    const w = await world();
    const api = w.device('beto');
    const p = phone({ coins: START_COINS, owned: [], progress: EMPTY_PROGRESS }, { uid: 'beto', name: '', synced: false, pending: [] });
    await p.sync(api);
    w.setOnline(false);
    p.play(win('m1'));
    const shown = p.s.local.coins;
    expect(shown).toBe(START_COINS + 20 + 50);
    const off = await p.sync(api);
    expect(off.offline).toBe(true);
    expect(p.s.acc.pending).toHaveLength(1);
    w.setOnline(true);
    await p.sync(api);
    expect(p.s.acc.pending).toHaveLength(0);
    expect(p.s.local.coins).toBe(shown);
    // Mandarlo de nuevo no paga de nuevo.
    p.s.acc = queue(p.s.acc, [win('m1')]);
    await p.sync(api);
    expect(p.s.local.coins).toBe(shown);
  });

  it('si la cuenta ya existía, lo jugado antes de poder entrar se suma a la cuenta', async () => {
    const w = await world();
    const first = phone({ coins: 900, owned: [], progress: EMPTY_PROGRESS }, { uid: 'caro', name: '', synced: false, pending: [] });
    await first.sync(w.device('caro'));
    // Otro celular: entró con Google pero sin internet; juega y recién después llega al servidor.
    w.setOnline(false);
    const second = phone({ coins: START_COINS, owned: [], progress: EMPTY_PROGRESS }, { uid: 'caro', name: '', synced: false, pending: [] });
    second.play(win('x1'));
    await second.sync(w.device('caro'));
    w.setOnline(true);
    await second.sync(w.device('caro'));
    expect(second.s.local.coins).toBe(900 + 20 + 50);
    expect(second.s.acc).toMatchObject({ synced: true, pending: [] });
  });
});
