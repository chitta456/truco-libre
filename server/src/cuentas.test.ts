import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, type Facts } from '../../src/rewards';
import { START_COINS } from '../../src/shop';
import { BETA_GIFT, IMPORT_MAX_COINS, IMPORT_MAX_PASS_XP, MAX_MATCH_COINS_PER_DAY, challengeDay, handleAccount } from './cuentas';
import worker from './index';
import { fakeGoogle, memoryD1 } from './testing';

const ORIGINS = ['https://chitta456.github.io', 'https://localhost'];
const NOW = Date.parse('2026-12-11T15:00:00Z');

/** Por defecto sin el regalo de la beta (tiene su propia prueba). */
async function setup(env: { REGALO_FUNDADOR?: string } = { REGALO_FUNDADOR: 'no' }) {
  const g = await fakeGoogle();
  const db = memoryD1();
  const deps = { keys: g.keys, now: () => NOW };
  const call = async (method: string, path: string, body?: unknown, uid = 'uid-ana', opts: { token?: string | null; origin?: string } = {}) => {
    const token = opts.token === undefined ? await g.token(uid, NOW / 1000) : opts.token;
    const req = new Request(`https://srv.example${path}`, {
      method,
      headers: {
        Origin: opts.origin ?? 'https://localhost',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const res = await handleAccount(req, { DB: db, ...env }, ORIGINS, deps);
    return { status: res.status, data: (await res.json().catch(() => null)) as any, headers: res.headers };
  };
  return { g, db, call };
}

const win = (key: string, target = 30): Facts => ({ type: 'match', key, won: true, target, exact: false, size: 1, rival: 'calculadora', mine: target, theirs: 10 });

describe('cuentas', () => {
  it('sin token o con origen desconocido no entra; el preflight responde', async () => {
    const { call } = await setup();
    expect((await call('POST', '/cuenta', {}, 'x', { token: null })).status).toBe(401);
    expect((await call('POST', '/cuenta', {}, 'x', { token: 'basura' })).status).toBe(401);
    expect((await call('POST', '/cuenta', {}, 'x', { origin: 'https://malo.example' })).status).toBe(403);
    const pre = await call('OPTIONS', '/cuenta', undefined, 'x', { token: null });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
  });

  it('sin base de datos avisa', async () => {
    const g = await fakeGoogle();
    const req = new Request('https://srv.example/cuenta', { method: 'POST', headers: { Authorization: `Bearer ${await g.token('a', NOW / 1000)}` } });
    expect((await handleAccount(req, {}, ORIGINS, { keys: g.keys, now: () => NOW })).status).toBe(503);
  });

  it('si la base falla responde 500 con CORS (la app no lo confunde con falta de internet)', async () => {
    const g = await fakeGoogle();
    const broken = { prepare: () => { throw new Error('D1 caída'); } } as never;
    const req = new Request('https://srv.example/cuenta', {
      method: 'POST',
      headers: { Origin: 'https://localhost', Authorization: `Bearer ${await g.token('a', NOW / 1000)}` },
      body: '{}',
    });
    const err = console.error;
    console.error = () => {};
    const res = await handleAccount(req, { DB: broken }, ORIGINS, { keys: g.keys, now: () => NOW });
    console.error = err;
    expect(res.status).toBe(500);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
  });

  it('la primera vez crea la cuenta con lo del celular (con tope); después devuelve la misma', async () => {
    const { call } = await setup();
    const local = { coins: 99_999, owned: ['mantel:azul', 'mantel:no-existe', 7], progress: { stats: { wins: 4 }, claimed: ['win1'] } };
    const first = await call('POST', '/cuenta', { local });
    expect(first.status).toBe(200);
    expect(first.data.created).toBe(true);
    expect(first.data.state.coins).toBe(IMPORT_MAX_COINS);
    expect(first.data.state.owned).toEqual(['mantel:azul']);
    expect(first.data.state.progress.stats.wins).toBe(4);
    const again = await call('POST', '/cuenta', { local: { coins: 5, owned: [] } });
    expect(again.data.created).toBe(false);
    expect(again.data.state.coins).toBe(IMPORT_MAX_COINS);
    // Otro jugador, sin nada en el celular: las de arranque.
    const other = await call('POST', '/cuenta', {}, 'uid-beto');
    expect(other.data.state).toEqual({ coins: START_COINS, owned: [], progress: EMPTY_PROGRESS });
  });

  it('premios: se cuentan una vez, con tope diario por partidas, y lo inventado no pasa', async () => {
    const { call } = await setup();
    await call('POST', '/cuenta', {});
    const r = await call('POST', '/cuenta/hechos', { facts: [win('a')], date: '2026-12-11', lessons: 0 });
    expect(r.status).toBe(200);
    // 35 por ganar a 30 + 50 del logro "Primera victoria".
    expect(r.data.state.coins).toBe(START_COINS + 35 + 50);
    expect(r.data.gains.map((x: any) => x.text)).toEqual(['Ganaste la partida', 'Logro: Primera victoria']);
    const again = await call('POST', '/cuenta/hechos', { facts: [win('a')], date: '2026-12-11' });
    expect(again.data.state.coins).toBe(r.data.state.coins);
    // Una partida "ganada" sin llegar a los puntos no vale.
    const fake = await call('POST', '/cuenta/hechos', { facts: [{ ...win('z'), mine: 3 }], date: '2026-12-11' });
    expect(fake.data.accepted).toBe(0);
    // Muchas partidas en un día: no pasa del tope.
    const many = Array.from({ length: 40 }, (_, i) => win(`m${i}`));
    const capped = await call('POST', '/cuenta/hechos', { facts: many, date: '2026-12-11' });
    const fromMatches = capped.data.gains.filter((x: any) => x.text === 'Ganaste la partida').reduce((a: number, x: any) => a + x.coins, 0);
    expect(fromMatches).toBe(MAX_MATCH_COINS_PER_DAY - 35);
  });

  it('la fecha de los desafíos no vuelve para atrás ni se va lejos', () => {
    expect(challengeDay('2026-12-11', '', NOW)).toBe('2026-12-11');
    expect(challengeDay('2026-12-10', '', NOW)).toBe('2026-12-10');
    expect(challengeDay('2026-12-10', '2026-12-11', NOW)).toBe('2026-12-11');
    expect(challengeDay('2027-05-01', '', NOW)).toBe('2026-12-11');
    expect(challengeDay('cualquiera', '', NOW)).toBe('2026-12-11');
  });

  it('comprar: descuenta, no alcanza o no existe; comprar dos veces no cobra dos veces', async () => {
    const { call } = await setup();
    await call('POST', '/cuenta', {});
    const ok = await call('POST', '/cuenta/compra', { kind: 'dorso', id: 'azul' });
    expect(ok.status).toBe(200);
    expect(ok.data.state).toMatchObject({ coins: START_COINS - 300, owned: ['dorso:azul'] });
    expect((await call('POST', '/cuenta/compra', { kind: 'dorso', id: 'azul' })).data.state.coins).toBe(START_COINS - 300);
    const short = await call('POST', '/cuenta/compra', { kind: 'mazo', id: 'lujo' });
    expect(short.status).toBe(409);
    expect(short.data.state.owned).toEqual(['dorso:azul']);
    expect((await call('POST', '/cuenta/compra', { kind: 'mazo', id: 'trucho' })).status).toBe(400);
  });

  it('borrar la cuenta borra todo', async () => {
    const { call, db } = await setup();
    await call('POST', '/cuenta', { local: { coins: 800, owned: ['dorso:oro'] } });
    expect((await call('DELETE', '/cuenta')).data).toEqual({ ok: true });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM cuentas').get()).toEqual({ n: 0 });
    expect((await call('POST', '/cuenta/compra', { kind: 'dorso', id: 'azul' })).status).toBe(404);
  });

  it('regalo de la beta: el mazo Fundador al entrar (nuevas y existentes) hasta que se apaga', async () => {
    const on = await setup({});
    expect((await on.call('POST', '/cuenta', {})).data.state.owned).toContain(BETA_GIFT);
    // Una cuenta que ya existía sin el regalo lo recibe al volver a entrar o al sincronizar.
    const off = await setup();
    await off.call('POST', '/cuenta', {}, 'beto');
    expect((await off.call('POST', '/cuenta', {}, 'beto')).data.state.owned).not.toContain(BETA_GIFT);
    const later = await setup({});
    await later.call('POST', '/cuenta', {}, 'caro');
    expect((await later.call('POST', '/cuenta/hechos', { facts: [], date: '2026-12-11' }, 'caro')).data.state.owned).toContain(BETA_GIFT);
    // Con REGALO_FUNDADOR = no ya no se da.
    const ended = await setup({ REGALO_FUNDADOR: ' No ' });
    expect((await ended.call('POST', '/cuenta', {})).data.state.owned).toEqual([]);
  });

  it('lo de temporada no se compra ni se trae del celular sin el nivel del pase', async () => {
    const { call } = await setup();
    expect((await call('POST', '/cuenta/compra', { kind: 'mazo', id: 'fundador' })).status).toBe(400);
    // Trae un dorso de la tienda y uno del pase (nivel 15) diciendo que está en el nivel 20 con mucha XP.
    const local = {
      coins: 100,
      owned: ['dorso:azul', 'dorso:beta', 'mazo:fundador', 'mantel:beta'],
      progress: { ...EMPTY_PROGRESS, pass: { season: 't0', xp: 99_999, level: 30 } },
    };
    const r = (await call('POST', '/cuenta', { local })).data.state;
    // La XP se trae con tope (10 niveles): no alcanza para el dorso del nivel 15 ni el mantel del 30.
    expect(r.progress.pass).toEqual({ season: 't0', xp: IMPORT_MAX_PASS_XP, level: 10 });
    expect(r.owned).toEqual(['dorso:azul']);
  });

  it('subir de nivel en el pase da el premio (monedas o artículo) en el servidor', async () => {
    const { call } = await setup();
    await call('POST', '/cuenta', { local: { coins: 0, owned: [], progress: EMPTY_PROGRESS } });
    // 10 partidas ganadas a 30 = 600 XP = nivel 2 (50 + 50 monedas del pase).
    const facts = Array.from({ length: 10 }, (_, i) => win(`p${i}`));
    const r = (await call('POST', '/cuenta/hechos', { facts, date: '2026-12-11' })).data;
    // 600 de las partidas (+ los desafíos del día que se cumplan con eso).
    expect(r.state.progress.pass).toMatchObject({ season: 't0', level: 2 });
    expect(r.gains.filter((g: { text: string }) => g.text.startsWith('Pase'))).toHaveLength(2);
    // Llegar al 15 (4500 XP) da el dorso de la temporada.
    await call('POST', '/cuenta/hechos', { facts: Array.from({ length: 50 }, (_, i) => win(`q${i}`)), date: '2026-12-12' });
    const r2 = (await call('POST', '/cuenta/hechos', { facts: Array.from({ length: 15 }, (_, i) => win(`r${i}`)), date: '2026-12-12' })).data;
    expect(r2.state.progress.pass.level).toBe(15);
    expect(r2.state.owned).toContain('dorso:beta');
  });

  it('traspaso del login: sin sesión, se retira una sola vez y vence a los 10 minutos', async () => {
    const g = await fakeGoogle();
    const db = memoryD1();
    let now = NOW;
    const post = async (path: string, body: unknown) => {
      const req = new Request(`https://srv.example${path}`, { method: 'POST', headers: { Origin: 'https://chitta456.github.io' }, body: JSON.stringify(body) });
      const res = await handleAccount(req, { DB: db }, ORIGINS, { keys: g.keys, now: () => now });
      return { status: res.status, data: (await res.json()) as any, cors: res.headers.get('Access-Control-Allow-Origin') };
    };
    const id = 'a'.repeat(32);
    const data = 'Zm9vYmFyYmF6cXV4LXNlYWxlZC10b2tlbg';
    expect((await post('/cuenta/traspaso/buscar', { id })).data).toEqual({ data: null });
    const saved = await post('/cuenta/traspaso', { id, data });
    expect(saved).toMatchObject({ status: 200, cors: 'https://chitta456.github.io' });
    // Nadie lo pisa después.
    await post('/cuenta/traspaso', { id, data: 'otra-cosa-que-no-va-a-quedar' });
    expect((await post('/cuenta/traspaso/buscar', { id })).data).toEqual({ data });
    expect((await post('/cuenta/traspaso/buscar', { id })).data).toEqual({ data: null });
    // Vence.
    await post('/cuenta/traspaso', { id: 'b'.repeat(32), data });
    now += 11 * 60_000;
    expect((await post('/cuenta/traspaso/buscar', { id: 'b'.repeat(32) })).data).toEqual({ data: null });
    // Datos raros.
    expect((await post('/cuenta/traspaso', { id: 'corto', data })).status).toBe(400);
    expect((await post('/cuenta/traspaso', { id, data: 'con espacios y <cosas>' })).status).toBe(400);
    expect((await post('/cuenta/traspaso', { id, data: 'x'.repeat(5000) })).status).toBe(400);
  });

  it('el Worker manda /cuenta a las cuentas y lo demás a los reportes', async () => {
    const res = await worker.fetch(new Request('https://srv.example/cuenta', { method: 'POST' }), {});
    expect(res.status).toBe(503);
    const health = await worker.fetch(new Request('https://srv.example/'), {});
    expect(await health.json()).toMatchObject({ ok: true });
  });
});
