import { describe, expect, it } from 'vitest';
import { CHALLENGE_TTL_MS, ONLINE_MS, type FriendsState } from '../../src/friends';
import { handleAccount } from './cuentas';
import { fakeGoogle, memoryD1 } from './testing';

const ORIGINS = ['https://localhost'];

async function setup() {
  const g = await fakeGoogle();
  const db = memoryD1();
  let now = Date.parse('2026-12-15T15:00:00Z');
  const call = async (uid: string, path: string, body: unknown = {}, method = 'POST') => {
    const req = new Request(`https://srv.example/cuenta${path}`, {
      method,
      headers: { Origin: 'https://localhost', 'Content-Type': 'application/json', Authorization: `Bearer ${await g.token(uid, now / 1000)}` },
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    });
    const res = await handleAccount(req, { DB: db, REGALO_FUNDADOR: 'no' }, ORIGINS, { keys: g.keys, now: () => now });
    return { status: res.status, data: (await res.json().catch(() => null)) as any };
  };
  /** Pregunta el estado (como la app cada 20 s). */
  const state = async (uid: string, name: string, playing = false) => {
    const r = await call(uid, '/amigos', { name, playing });
    expect(r.status).toBe(200);
    return r.data as FriendsState;
  };
  return { db, call, state, tick: (ms: number) => (now += ms) };
}

/** Ana y Beto, amigos. */
async function friends() {
  const t = await setup();
  const ana = await t.state('ana', 'Ana');
  const beto = await t.state('beto', 'Beto');
  await t.call('ana', '/amigos/pedir', { code: beto.me.code });
  await t.call('beto', '/amigos/responder', { code: ana.me.code, accept: true });
  return { ...t, ana: ana.me.code, beto: beto.me.code };
}

describe('amigos', () => {
  it('el perfil se crea con un código de 6 y el nombre se revisa', async () => {
    const { call, state } = await setup();
    expect((await call('ana', '/amigos', { name: '  ' })).status).toBe(400);
    expect((await call('ana', '/amigos', { name: 'x' })).status).toBe(400);
    const s = await state('ana', '  Ana   María ');
    expect(s.me.name).toBe('Ana María');
    expect(s.me.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    // El código no cambia; el nombre sí.
    const again = await state('ana', 'Anita');
    expect(again.me).toEqual({ code: s.me.code, name: 'Anita' });
    expect((await call('nadie', '/amigos/pedir', { code: s.me.code })).status).toBe(409);
  });

  it('pedir, aceptar, borrar; si los dos se piden quedan amigos', async () => {
    const { call, state } = await setup();
    const a = (await state('ana', 'Ana')).me.code;
    const b = (await state('beto', 'Beto')).me.code;
    const c = (await state('caro', 'Caro')).me.code;
    expect((await call('ana', '/amigos/pedir', { code: 'ZZZZZZ' })).status).toBe(404);
    expect((await call('ana', '/amigos/pedir', { code: a })).status).toBe(404);
    await call('ana', '/amigos/pedir', { code: b });
    expect((await state('ana', 'Ana')).sent).toEqual([{ code: b, name: 'Beto' }]);
    expect((await state('beto', 'Beto')).received).toEqual([{ code: a, name: 'Ana' }]);
    await call('beto', '/amigos/responder', { code: a, accept: true });
    expect((await state('ana', 'Ana')).friends.map((f) => f.name)).toEqual(['Beto']);
    // Pedido cruzado.
    await call('caro', '/amigos/pedir', { code: a });
    expect((await call('ana', '/amigos/pedir', { code: c })).data.friends).toBe(true);
    expect((await state('caro', 'Caro')).friends.map((f) => f.code)).toEqual([a]);
    // Rechazar y borrar.
    await call('beto', '/amigos/borrar', { code: a });
    expect((await state('ana', 'Ana')).friends.map((f) => f.name)).toEqual(['Caro']);
  });

  it('conectado y jugando', async () => {
    const { state, tick, beto } = await friends();
    await state('beto', 'Beto', true);
    let f = (await state('ana', 'Ana')).friends[0];
    expect(f.code).toBe(beto);
    expect(f).toMatchObject({ online: true, playing: true });
    tick(ONLINE_MS + 1000);
    f = (await state('ana', 'Ana')).friends[0];
    expect(f).toMatchObject({ online: false, playing: false });
  });

  it('mirar: los amigos ven la sala del que juega (si deja mirar)', async () => {
    const { call, state, tick } = await friends();
    await call('beto', '/amigos', { name: 'Beto', playing: true, watch: 'ABCDE' });
    expect((await state('ana', 'Ana')).friends[0]).toMatchObject({ playing: true, watch: 'ABCDE' });
    // Sin "watch" (la sala no deja mirar) o con un código que no es de sala: nada.
    await call('beto', '/amigos', { name: 'Beto', playing: true });
    expect((await state('ana', 'Ana')).friends[0].watch).toBeUndefined();
    await call('beto', '/amigos', { name: 'Beto', playing: true, watch: 'x; DROP' });
    expect((await state('ana', 'Ana')).friends[0].watch).toBeUndefined();
    // Si deja de jugar o se desconecta, tampoco.
    await call('beto', '/amigos', { name: 'Beto', playing: false, watch: 'ABCDE' });
    expect((await state('ana', 'Ana')).friends[0].watch).toBeUndefined();
    await call('beto', '/amigos', { name: 'Beto', playing: true, watch: 'ABCDE' });
    tick(ONLINE_MS + 1000);
    expect((await state('ana', 'Ana')).friends[0].watch).toBeUndefined();
  });

  it('una base con la tabla de perfiles de antes (sin la columna sala) se arregla sola', async () => {
    const g = await fakeGoogle();
    const db = memoryD1();
    await db
      .prepare(
        'CREATE TABLE perfiles (uid TEXT PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL, busca TEXT NOT NULL, visto INTEGER NOT NULL DEFAULT 0, jugando INTEGER NOT NULL DEFAULT 0)',
      )
      .run();
    await db.prepare("INSERT INTO perfiles (uid, codigo, nombre, busca, visto, jugando) VALUES ('ana', 'AAAAAA', 'Ana', 'ana', 0, 0)").run();
    const now = Date.parse('2026-12-15T15:00:00Z');
    const req = new Request('https://srv.example/cuenta/amigos', {
      method: 'POST',
      headers: { Origin: 'https://localhost', 'Content-Type': 'application/json', Authorization: `Bearer ${await g.token('ana', now / 1000)}` },
      body: JSON.stringify({ name: 'Ana', playing: true, watch: 'ABCDE' }),
    });
    const res = await handleAccount(req, { DB: db, REGALO_FUNDADOR: 'no' }, ORIGINS, { keys: g.keys, now: () => now });
    expect(res.status).toBe(200);
    expect(((await res.json()) as FriendsState).me.code).toBe('AAAAAA');
  });

  it('buscar por nombre: sin tildes, sin uno mismo ni bloqueados', async () => {
    const { call, state } = await setup();
    await state('jose', 'José Pérez');
    await state('josefa', 'Josefa');
    const yo = (await state('ana', 'Ana Jose')).me.code;
    const r = await call('ana', '/amigos/buscar', { q: 'JOSE' });
    expect(r.data.results.map((p: any) => p.name)).toEqual(['José Pérez', 'Josefa']);
    expect((await call('ana', '/amigos/buscar', { q: 'jo' })).data.results).toEqual([]);
    expect((await call('ana', '/amigos/buscar', { q: '%%%' })).data.results).toEqual([]);
    await call('josefa', '/amigos/bloquear', { code: yo });
    expect((await call('ana', '/amigos/buscar', { q: 'jose' })).data.results.map((p: any) => p.name)).toEqual(['José Pérez']);
  });

  it('bloquear corta la amistad, frena pedidos y retos, y se puede deshacer', async () => {
    const { call, state, ana, beto } = await friends();
    await call('beto', '/amigos/bloquear', { code: ana });
    expect((await state('ana', 'Ana')).friends).toEqual([]);
    expect((await state('beto', 'Beto')).blocked).toEqual([{ code: ana, name: 'Ana' }]);
    // Ana no se entera: el pedido "sale" pero no llega.
    expect((await call('ana', '/amigos/pedir', { code: beto })).status).toBe(200);
    expect((await state('beto', 'Beto')).received).toEqual([]);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).status).toBe(403);
    await call('beto', '/amigos/desbloquear', { code: ana });
    expect((await state('beto', 'Beto')).blocked).toEqual([]);
  });

  it('retar: llega, se acepta con el código de la sala, y no a quien no es amigo', async () => {
    const { call, state, ana, beto } = await friends();
    await state('caro', 'Caro');
    expect((await call('ana', '/amigos/retar', { code: (await state('caro', 'Caro')).me.code, room: 'ABCDE', points: 15, flor: false })).status).toBe(403);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'nope', points: 15, flor: false })).status).toBe(400);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 20, flor: false })).status).toBe(400);
    const { id } = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 30, flor: true })).data;
    const b = await state('beto', 'Beto');
    expect(b.challenges).toEqual([{ id, code: ana, name: 'Ana', points: 30, flor: true }]);
    expect((await state('ana', 'Ana')).mine).toEqual({ id, code: beto, name: 'Beto', status: 'pendiente' });
    // Solo el retado acepta.
    expect((await call('ana', '/amigos/reto', { id, action: 'aceptar' })).status).toBe(400);
    expect((await call('beto', '/amigos/reto', { id, action: 'aceptar' })).data.room).toBe('ABCDE');
    expect((await state('ana', 'Ana')).mine?.status).toBe('aceptado');
    expect((await state('beto', 'Beto')).challenges).toEqual([]);
    expect((await call('beto', '/amigos/reto', { id, action: 'aceptar' })).status).toBe(409);
  });

  it('un reto se vence, se rechaza o se cancela; uno nuevo cancela el anterior', async () => {
    const { call, state, tick, beto } = await friends();
    const r1 = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).data.id;
    tick(CHALLENGE_TTL_MS + 1);
    expect((await state('beto', 'Beto')).challenges).toEqual([]);
    expect((await state('ana', 'Ana')).mine?.status).toBe('vencido');
    expect((await call('beto', '/amigos/reto', { id: r1, action: 'aceptar' })).status).toBe(409);
    const r2 = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDF', points: 15, flor: false })).data.id;
    const r3 = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDG', points: 15, flor: false })).data.id;
    expect((await state('beto', 'Beto')).challenges.map((c) => c.id)).toEqual([r3]);
    expect((await call('beto', '/amigos/reto', { id: r2, action: 'aceptar' })).status).toBe(409);
    await call('beto', '/amigos/reto', { id: r3, action: 'rechazar' });
    expect((await state('ana', 'Ana')).mine?.status).toBe('rechazado');
    const r4 = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDH', points: 15, flor: false })).data.id;
    await call('ana', '/amigos/reto', { id: r4, action: 'cancelar' });
    expect((await state('beto', 'Beto')).challenges).toEqual([]);
  });

  it('si el otro ya te retó, no se lo puede retar hasta que se conteste o se venza (0.1.1)', async () => {
    const { call, state, tick, ana, beto } = await friends();
    // Ana tenía un reto viejo a Caro sin contestar: sigue en pie si el de Beto no sale.
    const caro = (await state('caro', 'Caro')).me.code;
    await call('caro', '/amigos/pedir', { code: ana });
    await call('ana', '/amigos/responder', { code: caro, accept: true });
    const aCaro = (await call('ana', '/amigos/retar', { code: caro, room: 'ABCDE', points: 15, flor: false })).data.id;
    const id = (await call('beto', '/amigos/retar', { code: ana, room: 'ABCDF', points: 15, flor: false })).data.id;
    const r = await call('ana', '/amigos/retar', { code: beto, room: 'ABCDG', points: 30, flor: false });
    expect(r.status).toBe(409);
    expect(r.data.message).toBe('Beto ya te está retando: aceptá su reto.');
    expect((await state('beto', 'Beto')).challenges).toEqual([]);
    expect((await state('caro', 'Caro')).challenges.map((c) => c.id)).toEqual([aCaro]);
    expect((await state('ana', 'Ana')).challenges.map((c) => c.id)).toEqual([id]);
    // Lo rechaza: ahora sí.
    await call('ana', '/amigos/reto', { id, action: 'rechazar' });
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDG', points: 30, flor: false })).status).toBe(200);
    // Y al revés, vencido también.
    const ida = (await state('ana', 'Ana')).mine!.id;
    await call('ana', '/amigos/reto', { id: ida, action: 'cancelar' });
    await call('beto', '/amigos/retar', { code: ana, room: 'ABCDH', points: 15, flor: false });
    tick(CHALLENGE_TTL_MS + 1);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDJ', points: 15, flor: false })).status).toBe(200);
  });

  it('no más de 5 retos por minuto', async () => {
    const { call, tick, beto } = await friends();
    for (let i = 0; i < 5; i++) expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).status).toBe(200);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).status).toBe(429);
    tick(61_000);
    expect((await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).status).toBe(200);
  });

  it('ganadas y perdidas: cada partida del reto una vez (las dos puntas la mandan)', async () => {
    const { call, state, beto } = await friends();
    const id = (await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false })).data.id;
    expect((await call('ana', '/amigos/resultado', { id, n: 1, won: true })).status).toBe(404);
    await call('beto', '/amigos/reto', { id, action: 'aceptar' });
    await call('ana', '/amigos/resultado', { id, n: 1, won: true });
    await call('beto', '/amigos/resultado', { id, n: 1, won: false });
    // Revancha: la ganó Beto.
    await call('beto', '/amigos/resultado', { id, n: 2, won: true });
    await call('ana', '/amigos/resultado', { id, n: 2, won: false });
    expect((await call('ana', '/amigos/resultado', { id, n: 0, won: true })).status).toBe(400);
    await state('caro', 'Caro');
    expect((await call('caro', '/amigos/resultado', { id, n: 3, won: true })).status).toBe(404);
    expect((await state('ana', 'Ana')).friends[0]).toMatchObject({ won: 1, lost: 1 });
    await call('ana', '/amigos/resultado', { id, n: 3, won: true });
    expect((await state('beto', 'Beto')).friends[0]).toMatchObject({ won: 1, lost: 2 });
  });

  it('borrar la cuenta borra el perfil, los amigos y los retos', async () => {
    const { call, state, db, beto } = await friends();
    await call('ana', '/amigos/retar', { code: beto, room: 'ABCDE', points: 15, flor: false });
    expect((await call('ana', '', undefined, 'DELETE')).status).toBe(200);
    expect((await state('beto', 'Beto')).friends).toEqual([]);
    expect((await state('beto', 'Beto')).challenges).toEqual([]);
    for (const t of ['perfiles', 'amistades', 'retos'])
      expect(db.sqlite.prepare(`SELECT COUNT(*) AS c FROM ${t} WHERE ${t === 'perfiles' ? 'uid' : t === 'retos' ? 'de' : 'a'} = 'ana'`).get()).toEqual({ c: 0 });
  });
});
