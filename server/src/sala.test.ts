import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEARTBEAT } from '../../src/net/heartbeat';
import { peerId } from '../../src/net/protocol';
import { DEAD_AFTER_MS } from './buzon';
import worker from './index';
import { MAX_BURST, MAX_MESSAGE, MAX_SOCKETS } from './sala';
import { FakeSocket, fakeSalas } from './testing';

const ORIGIN = 'https://trucardo.com.ar';
const HOST = peerId('ABCDE');
const guestId = (n: number) => `truco-libre-g-${n.toString(16).padStart(32, '0')}`;

function setup() {
  let last: FakeSocket;
  const salas = fakeSalas(() => (last = new FakeSocket()));
  const env = { SALAS: salas.ns } as never;
  const ask = (path: string, headers: Record<string, string> = {}) =>
    worker.fetch(new Request(`https://api.prueba${path}`, { headers: { Origin: ORIGIN, Upgrade: 'websocket', ...headers } }), env);
  const enter = async (id: string, token = 'secreto', code = 'ABCDE') => {
    const r = await ask(`/sala/${code}/peerjs?key=peerjs&id=${id}&token=${token}&version=1.5.5`);
    expect(r.status).toBe(204);
    return last;
  };
  const sala = (code = 'ABCDE') => salas.objects.get(code)!.sala;
  const say = (ws: FakeSocket, m: object | string, code?: string) => sala(code).webSocketMessage(ws, typeof m === 'string' ? m : JSON.stringify(m));
  return { ask, enter, say, salas };
}
const got = (ws: FakeSocket) => ws.sent.map((x) => JSON.parse(x));
const types = (ws: FakeSocket) => got(ws).map((m) => m.type);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('sala de encuentro', () => {
  it('pasa la oferta, la respuesta y los candidatos entre el que creó la sala y el que entra', async () => {
    const { enter, say } = setup();
    const host = await enter(HOST);
    const guest = await enter(guestId(1), 'otro');
    expect(types(host)).toEqual(['OPEN']);
    say(guest, { type: 'OFFER', dst: HOST, src: 'mentira', payload: { sdp: 1 } });
    say(host, { type: 'ANSWER', dst: guestId(1), payload: { sdp: 2 } });
    say(host, { type: 'CANDIDATE', dst: guestId(1), payload: { c: 3 } });
    // El remitente lo pone el servidor, no el que manda.
    expect(got(host)[1]).toEqual({ type: 'OFFER', src: guestId(1), dst: HOST, payload: { sdp: 1 } });
    expect(got(guest).slice(1)).toEqual([
      { type: 'ANSWER', src: HOST, dst: guestId(1), payload: { sdp: 2 } },
      { type: 'CANDIDATE', src: HOST, dst: guestId(1), payload: { c: 3 } },
    ]);
  });

  it('si la sala no está, contesta enseguida (EXPIRE a la oferta, nada a los candidatos)', async () => {
    const { enter, say } = setup();
    const guest = await enter(guestId(1));
    say(guest, { type: 'CANDIDATE', dst: HOST, payload: {} });
    say(guest, { type: 'OFFER', dst: HOST, payload: {} });
    expect(got(guest).slice(1)).toEqual([{ type: 'EXPIRE', src: HOST, dst: guestId(1) }]);
  });

  it('el código de otro que está vivo no se puede usar; con el mismo token se vuelve a entrar', async () => {
    const { enter, say } = setup();
    const host = await enter(HOST, 'ana');
    const thief = await enter(HOST, 'ladrón'.replace('ó', 'o'));
    expect(types(thief)).toEqual(['ID-TAKEN']);
    expect(thief.closed).toBe(1008);
    const again = await enter(HOST, 'ana');
    expect(types(again)).toEqual(['OPEN']);
    const guest = await enter(guestId(1));
    say(guest, { type: 'OFFER', dst: HOST, payload: {} });
    expect(types(again)).toEqual(['OPEN', 'OFFER']);
    expect(types(host)).toEqual(['OPEN']);
    // Tampoco se saca a la vieja a los golpes (dos pestañas se echarían sin parar); ya no puede hablar.
    expect(host.closed).toBeNull();
    say(host, { type: 'ANSWER', dst: guestId(1), payload: {} });
    expect(types(guest)).toEqual(['OPEN']);
  });

  it('una conexión sin latidos por 90 s se da por muerta: el lugar queda libre', async () => {
    const { enter, say } = setup();
    const host = await enter(HOST, 'ana');
    vi.advanceTimersByTime(DEAD_AFTER_MS - 1000);
    say(host, HEARTBEAT);
    vi.advanceTimersByTime(DEAD_AFTER_MS - 1000);
    expect(types(await enter(HOST, 'beto'))).toEqual(['ID-TAKEN']);
    vi.advanceTimersByTime(2000);
    expect(types(await enter(HOST, 'beto'))).toEqual(['OPEN']);
    expect(host.closed).toBe(1001);
  });

  it('las salas no se mezclan y los invitados no se hablan entre ellos', async () => {
    const { enter, say } = setup();
    const a = await enter(guestId(1));
    const b = await enter(guestId(2));
    const other = await enter(peerId('FGHJK'), 'x', 'FGHJK');
    say(a, { type: 'OFFER', dst: guestId(2), payload: {} });
    say(a, { type: 'OFFER', dst: peerId('FGHJK'), payload: {} });
    expect(types(b)).toEqual(['OPEN']);
    expect(types(other)).toEqual(['OPEN']);
    expect(types(a)).toEqual(['OPEN', 'EXPIRE']);
  });

  it('corta los abusos: mensajes enormes, inundación y salas repletas; lo que no entiende lo ignora', async () => {
    const { enter, say } = setup();
    const host = await enter(HOST);
    for (const x of ['no es json', 'null', '[]', '{"type":5}', '{"type":"LEAVE","dst":"x"}', '{"type":"OFFER"}']) say(host, x);
    expect(host.closed).toBeNull();
    const big = await enter(guestId(1));
    say(big, 'x'.repeat(MAX_MESSAGE + 1));
    expect(big.closed).toBe(1008);
    const flood = await enter(guestId(2));
    for (let i = 0; i <= MAX_BURST; i++) say(flood, 'x');
    expect(flood.closed).toBe(1008);
    for (let i = 0; i < MAX_SOCKETS - 1; i++) expect((await enter(guestId(100 + i))).closed).toBeNull();
    expect((await enter(guestId(999))).closed).toBe(1013);
    // El que creó la sala puede volver igual, también si se había ido.
    host.close();
    expect((await enter(guestId(998))).closed).toBeNull();
    expect((await enter(guestId(999))).closed).toBe(1013);
    expect(types(await enter(HOST))).toEqual(['OPEN']);
    // Volver a entrar mil veces no acumula conexiones.
    const mine = [];
    for (let i = 0; i < 300; i++) mine.push(await enter(HOST));
    expect(mine.filter((x) => x.closed === null).length).toBeLessThanOrEqual(2 * MAX_SOCKETS);
    expect(mine.at(-1)!.closed).toBeNull();
  });

  it('revisa el pedido antes de despertar una sala', async () => {
    const { ask, salas } = setup();
    const q = `?id=${HOST}&token=t`;
    expect((await ask(`/sala/ABCDE/peerjs${q}`, { Origin: 'https://otro.com' })).status).toBe(403);
    expect((await ask(`/sala/ABCDE/peerjs${q}`, { Upgrade: '' })).status).toBe(426);
    expect((await ask(`/sala/ABC/peerjs${q}`)).status).toBe(404);
    expect((await ask(`/sala/ABCDE/otra${q}`)).status).toBe(404);
    expect((await ask(`/sala/ABCDE/peerjs?id=${peerId('FGHJK')}&token=t`)).status).toBe(400);
    expect((await ask(`/sala/ABCDE/peerjs?id=cualquiera&token=t`)).status).toBe(400);
    expect((await ask(`/sala/ABCDE/peerjs?id=${HOST}`)).status).toBe(400);
    expect(salas.objects.size).toBe(0);
  });

  it('sin el Durable Object configurado contesta 503 (la app usa el de respaldo)', async () => {
    const r = await worker.fetch(new Request(`https://x/sala/ABCDE/peerjs?id=${HOST}&token=t`, { headers: { Origin: ORIGIN, Upgrade: 'websocket' } }), {} as never);
    expect(r.status).toBe(503);
  });
});
