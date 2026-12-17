import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ONLINE_MS, type FriendsState } from '../../src/friends';
import { CHECK_EVERY_MS, DEAD_AFTER_MS, NOTICE } from './buzon';
import { handleAccount, type AccountEnv } from './cuentas';
import { FakeSocket, fakeBuzones, fakeGoogle, memoryD1 } from './testing';

const ORIGINS = ['https://localhost'];
const START = Date.parse('2026-12-17T15:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

async function setup(withNotices = true) {
  const g = await fakeGoogle();
  const db = memoryD1();
  const sockets: FakeSocket[] = [];
  const fake = fakeBuzones({ DB: db }, () => {
    const s = new FakeSocket();
    sockets.push(s);
    return s;
  });
  const env: AccountEnv = { DB: db, REGALO_FUNDADOR: 'no', ...(withNotices ? { BUZON: fake.ns } : {}) };
  const deps = { keys: g.keys, now: () => Date.now() };
  const call = async (uid: string, path: string, body: unknown = {}) => {
    const req = new Request(`https://srv.example/cuenta${path}`, {
      method: 'POST',
      headers: { Origin: 'https://localhost', 'Content-Type': 'application/json', Authorization: `Bearer ${await g.token(uid, Date.now() / 1000)}` },
      body: JSON.stringify(body),
    });
    const res = await handleAccount(req, env, ORIGINS, deps);
    return { status: res.status, data: (await res.json().catch(() => null)) as any };
  };
  const state = async (uid: string, name: string) => {
    const r = await call(uid, '/amigos', { name, playing: false });
    expect(r.status).toBe(200);
    return r.data as FriendsState;
  };
  /** Abre el WebSocket de avisos como la app (el token en el subprotocolo). */
  const connect = async (uid: string, protocol?: string, headers: Record<string, string> = {}) => {
    const p = protocol ?? `trucardo, ${await g.token(uid, Date.now() / 1000)}`;
    const req = new Request('https://srv.example/cuenta/amigos/avisos', {
      headers: { Origin: 'https://localhost', Upgrade: 'websocket', 'Sec-WebSocket-Protocol': p, ...headers },
    });
    const res = await handleAccount(req, env, ORIGINS, deps);
    return { status: res.status, socket: res.status === 204 ? sockets[sockets.length - 1] : null };
  };
  const presence = (uid: string) => db.sqlite.prepare('SELECT ws, visto FROM perfiles WHERE uid = ?').get(uid) as { ws: number; visto: number };
  const tick = (ms: number) => vi.setSystemTime(Date.now() + ms);
  return { db, fake, call, state, connect, presence, tick };
}

/** Ana y Beto, amigos. */
async function friends(withNotices = true) {
  const t = await setup(withNotices);
  const ana = await t.state('ana', 'Ana');
  const beto = await t.state('beto', 'Beto');
  await t.call('ana', '/amigos/pedir', { code: beto.me.code });
  await t.call('beto', '/amigos/responder', { code: ana.me.code, accept: true });
  return { ...t, ana: ana.me.code, beto: beto.me.code };
}

describe('avisos por WebSocket (buzón)', () => {
  it('el WebSocket pide subprotocolo con un token válido, y el buzón no recibe el token', async () => {
    const t = await setup();
    await t.state('ana', 'Ana');
    expect((await t.connect('ana', 'trucardo')).status).toBe(401);
    expect((await t.connect('ana', 'trucardo, basura')).status).toBe(401);
    expect((await t.connect('ana', 'otra, x')).status).toBe(401);
    const noUpgrade = await handleAccount(
      new Request('https://srv.example/cuenta/amigos/avisos', { headers: { Origin: 'https://localhost' } }),
      { DB: t.db, BUZON: t.fake.ns },
      ORIGINS,
      { keys: async () => [], now: () => Date.now() },
    );
    expect(noUpgrade.status).toBe(426);
    expect((await t.connect('ana', undefined, { Origin: 'https://otro.example' })).status).toBe(403);
    const ok = await t.connect('ana');
    expect(ok.status).toBe(204);
    const sent = t.fake.requests.find((r) => r.path === '/conectar');
    expect(sent?.uid).toBe('ana');
    expect(sent?.headers.get('X-Uid')).toBe('ana');
    expect(sent?.headers.get('Sec-WebSocket-Protocol')).toBeNull();
    expect(t.presence('ana').ws).toBe(1);
  });

  it('sin buzón no hay avisos: el estado no trae push y el WebSocket da 404', async () => {
    const t = await setup(false);
    const s = await t.state('ana', 'Ana');
    expect(s.push).toBeUndefined();
    expect((await t.connect('ana')).status).toBe(404);
    const t2 = await setup(true);
    expect((await t2.state('ana', 'Ana')).push).toBe(true);
  });

  it('retar avisa al instante al retado; aceptar avisa al que retó; sin WebSocket no se despierta a nadie', async () => {
    const t = await friends();
    const ana = (await t.connect('ana')).socket!;
    const before = t.fake.requests.length;
    // Beto no está conectado por WebSocket: Ana lo reta y su buzón no se toca.
    const first = (await t.call('ana', '/amigos/retar', { code: t.beto, room: 'ABCDE', points: 15, flor: false })).data.id;
    await t.call('ana', '/amigos/reto', { id: first, action: 'cancelar' });
    expect(t.fake.requests.length).toBe(before);
    const beto = (await t.connect('beto')).socket!;
    const r = await t.call('beto', '/amigos/retar', { code: t.ana, room: 'FGHJK', points: 30, flor: true });
    expect(r.status).toBe(200);
    expect(ana.sent).toEqual([NOTICE]);
    expect(beto.sent).toEqual([]);
    await t.call('ana', '/amigos/reto', { id: r.data.id, action: 'aceptar' });
    expect(beto.sent).toEqual([NOTICE]);
  });

  it('pedidos de amistad avisan; bloquear no', async () => {
    const t = await setup();
    const a = (await t.state('ana', 'Ana')).me.code;
    const b = (await t.state('beto', 'Beto')).me.code;
    const ana = (await t.connect('ana')).socket!;
    const beto = (await t.connect('beto')).socket!;
    await t.call('ana', '/amigos/pedir', { code: b });
    expect(beto.sent).toEqual([NOTICE]);
    await t.call('beto', '/amigos/responder', { code: a, accept: true });
    expect(ana.sent).toEqual([NOTICE]);
    await t.call('beto', '/amigos/bloquear', { code: a });
    expect(ana.sent).toEqual([NOTICE]);
  });

  it('conectado por WebSocket: sigue conectado sin preguntar y deja de estarlo al cerrar', async () => {
    const t = await friends();
    const sock = (await t.connect('ana')).socket!;
    const visto = t.presence('ana').visto;
    t.tick(ONLINE_MS * 3);
    let s = await t.state('beto', 'Beto');
    expect(s.friends[0].online).toBe(true);
    // Ana pregunta: con el WebSocket abierto no se reescribe "visto" cada 45 s.
    await t.state('ana', 'Ana');
    expect(t.presence('ana').visto).toBe(visto);
    sock.close(1000);
    await sock.buzon!.webSocketClose(sock, 1000);
    expect(t.presence('ana').ws).toBe(0);
    t.tick(ONLINE_MS + 1);
    s = await t.state('beto', 'Beto');
    expect(s.friends[0].online).toBe(false);
  });

  it('dos celulares: desconectado recién cuando se va el último', async () => {
    const t = await friends();
    const one = (await t.connect('ana')).socket!;
    const two = (await t.connect('ana')).socket!;
    one.close(1000);
    await one.buzon!.webSocketClose(one, 1000);
    expect(t.presence('ana').ws).toBe(1);
    two.close(1000);
    await two.buzon!.webSocketClose(two, 1000);
    expect(t.presence('ana').ws).toBe(0);
  });

  it('la revisión corta las conexiones sin ping y marca desconectado', async () => {
    const t = await friends();
    const sock = (await t.connect('ana')).socket!;
    const o = t.fake.object('ana');
    expect(o.alarm).toBe(Date.now() + CHECK_EVERY_MS);
    // Con ping reciente sigue y se vuelve a programar.
    t.tick(DEAD_AFTER_MS - 1000);
    sock.buzon!.webSocketMessage(sock, 'ping');
    expect(sock.sent).toEqual(['pong']);
    t.tick(DEAD_AFTER_MS - 1000);
    await t.fake.alarm('ana');
    expect(sock.closed).toBeNull();
    expect(o.alarm).not.toBeNull();
    // Sin ping (se quedó sin señal): se corta.
    t.tick(DEAD_AFTER_MS + 1000);
    await t.fake.alarm('ana');
    expect(sock.closed).toBe(1001);
    expect(o.alarm).toBeNull();
    expect(t.presence('ana').ws).toBe(0);
  });

  it('un WebSocket viejo colgado no impide figurar conectado al volver, ni desconectado al irse', async () => {
    const t = await friends();
    const old = (await t.connect('ana')).socket!;
    // Se quedó sin señal: la revisión lo cierra (sigue en la lista de Cloudflare un rato).
    t.tick(DEAD_AFTER_MS + 1000);
    await t.fake.alarm('ana');
    expect(old.closed).toBe(1001);
    expect(t.presence('ana').ws).toBe(0);
    const fresh = (await t.connect('ana')).socket!;
    expect(t.presence('ana').ws).toBe(1);
    await t.call('beto', '/amigos/retar', { code: t.ana, room: 'ABCDE', points: 15, flor: false });
    expect(fresh.sent).toEqual([NOTICE]);
    fresh.close(1000);
    await fresh.buzon!.webSocketClose(fresh, 1000);
    expect(t.presence('ana').ws).toBe(0);
    expect(t.fake.object('ana').alarm).toBeNull();
  });

  it('al avisar se descartan las conexiones sin ping (sin esperar la revisión)', async () => {
    const t = await friends();
    const sock = (await t.connect('ana')).socket!;
    t.tick(DEAD_AFTER_MS + 1000);
    await t.call('beto', '/amigos/retar', { code: t.ana, room: 'ABCDE', points: 15, flor: false });
    expect(sock.sent).toEqual([]);
    expect(sock.closed).toBe(1001);
    expect(t.presence('ana').ws).toBe(0);
  });

  it('al irse no se toca "visto": no queda conectado 90 s de más', async () => {
    const t = await friends();
    const sock = (await t.connect('ana')).socket!;
    t.tick(5 * 60_000);
    sock.close(1000);
    await sock.buzon!.webSocketClose(sock, 1000);
    const s = await t.state('beto', 'Beto');
    expect(s.friends[0].online).toBe(false);
  });

  it('borrar sin amistad no avisa (si no, cualquiera con tu código te haría preguntar)', async () => {
    const t = await setup();
    const a = (await t.state('ana', 'Ana')).me.code;
    await t.state('caro', 'Caro');
    const ana = (await t.connect('ana')).socket!;
    await t.call('caro', '/amigos/borrar', { code: a });
    expect(ana.sent).toEqual([]);
  });

  it('con defer (el Worker), la respuesta no espera al buzón', async () => {
    const g = await fakeGoogle();
    const db = memoryD1();
    const fake = fakeBuzones({ DB: db });
    const later: Promise<unknown>[] = [];
    const deps = { keys: g.keys, now: () => Date.now(), defer: (w: Promise<unknown>) => void later.push(w) };
    const env: AccountEnv = { DB: db, BUZON: fake.ns, REGALO_FUNDADOR: 'no' };
    const post = async (uid: string, path: string, body: unknown) =>
      (
        await handleAccount(
          new Request(`https://srv.example/cuenta${path}`, {
            method: 'POST',
            headers: { Origin: 'https://localhost', Authorization: `Bearer ${await g.token(uid, Date.now() / 1000)}` },
            body: JSON.stringify(body),
          }),
          env,
          ORIGINS,
          deps,
        )
      ).json() as Promise<any>;
    await post('ana', '/amigos', { name: 'Ana' });
    const b = (await post('beto', '/amigos', { name: 'Beto' })).me.code;
    db.sqlite.prepare('UPDATE perfiles SET ws = 1 WHERE uid = ?').run('beto');
    await post('ana', '/amigos/pedir', { code: b });
    expect(later.length).toBe(1);
    expect(fake.requests.length).toBe(1);
    await Promise.all(later);
  });

  it('si figuraba conectado y el buzón no tiene a nadie, se corrige al avisar', async () => {
    const t = await friends();
    t.db.sqlite.prepare('UPDATE perfiles SET ws = 1 WHERE uid = ?').run('ana');
    await t.call('beto', '/amigos/retar', { code: t.ana, room: 'ABCDE', points: 15, flor: false });
    expect(t.fake.requests.some((r) => r.uid === 'ana' && r.path === '/avisar')).toBe(true);
    expect(t.presence('ana').ws).toBe(0);
  });
});
