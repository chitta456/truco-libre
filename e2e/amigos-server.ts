/**
 * Servidor de prueba para e2e/amigos.cjs: el Worker de verdad (cuentas y amigos) corriendo en Node, con una D1 en
 * memoria y un "Google" de mentira. GET /token?uid=… da un token firmado por ese Google (solo existe acá).
 * Se arma con: npx vite build -c e2e/amigos-server.config.ts  ->  node <salida>/amigos-server.mjs
 * Avisos (WebSocket con el buzón): con buzones de mentira en memoria; NO_PUSH=1 los apaga (prueba el respaldo).
 * GET /stats: cuántos pedidos llegaron por ruta (para medir cuánto pregunta la app); ?reset=1 los vuelve a 0.
 * Juego en red (0.3.0): las salas de verdad (server/src/sala.ts) en /sala/…, y /red/ice con el TURN de TURN_URL,
 * TURN_USER y TURN_PASS (sin ellos, lista vacía). GET /encuentro?on=0 lo apaga (corta todo y contesta 503); ?on=1 vuelve.
 * GET /cortar: corta de golpe todos los WebSocket (como si se cayera la señal), para ver que la app se reconecta.
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Buzon, SocketLike } from '../server/src/buzon';
import { handleAccount, type AccountEnv } from '../server/src/cuentas';
import { handleIce } from '../server/src/ice';
import { versionReply } from '../server/src/index';
import { handleSala, type Sala } from '../server/src/sala';
import { HEARTBEAT } from '../src/net/heartbeat';
import { fakeBuzones, fakeGoogle, fakeSalas, memoryD1 } from '../server/src/testing';

const PORT = Number(process.env.PORT || 8788);
const ORIGINS = (process.env.ORIGINS || 'http://localhost:4173').split(',');

const g = await fakeGoogle();
const db = memoryD1();
const stats: Record<string, number> = {};

/** Un WebSocket de verdad (el TCP de Node) con la forma que espera el buzón. */
class NodeSocket implements SocketLike {
  buzon: Buzon | null = null;
  sala: Sala | null = null;
  closed: number | null = null;
  private att: unknown = null;
  get readyState(): number {
    return this.closed === null ? 1 : 3;
  }
  private buf = Buffer.alloc(0);
  constructor(private socket: Duplex) {
    socket.on('data', (chunk: Buffer) => this.read(chunk));
    const drop = () => {
      if (this.closed !== null) return;
      this.closed = 1006;
      void this.buzon?.webSocketError(this);
      this.sala?.webSocketError();
    };
    socket.on('close', drop);
    socket.on('error', drop);
  }
  private frame(op: number, data: Buffer) {
    const head = data.length < 126 ? Buffer.from([0x80 | op, data.length]) : Buffer.from([0x80 | op, 126, data.length >> 8, data.length & 255]);
    this.socket.write(Buffer.concat([head, data]));
  }
  send(message: string) {
    if (this.closed !== null) throw new Error('cerrado');
    this.frame(1, Buffer.from(message));
  }
  close(code = 1000) {
    if (this.closed !== null) return;
    this.closed = code;
    try {
      this.frame(8, Buffer.from([code >> 8, code & 255]));
      this.socket.end();
    } catch {
      // ya se cortó
    }
  }
  /** Corte de golpe (sin cierre ordenado). */
  kill() {
    this.socket.destroy();
  }
  serializeAttachment(v: unknown) {
    this.att = structuredClone(v);
  }
  deserializeAttachment() {
    return this.att;
  }
  private read(chunk: Buffer) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      if (this.buf.length < 2) return;
      const op = this.buf[0] & 0x0f;
      let len = this.buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      const masked = this.buf[1] & 0x80;
      const maskAt = off;
      if (masked) off += 4;
      if (this.buf.length < off + len) return;
      const data = Buffer.from(this.buf.subarray(off, off + len));
      if (masked) for (let i = 0; i < len; i++) data[i] ^= this.buf[maskAt + (i % 4)];
      this.buf = this.buf.subarray(off + len);
      if (op === 8) {
        const code = data.length >= 2 ? data.readUInt16BE(0) : 1005;
        if (this.closed === null) {
          this.closed = code;
          void this.buzon?.webSocketClose(this, code);
          this.sala?.webSocketClose(this, code);
          try {
            this.frame(8, data.subarray(0, 2));
            this.socket.end();
          } catch {
            // ya se cortó
          }
        }
        return;
      }
      if (op !== 1) continue;
      const text = data.toString();
      this.buzon?.webSocketMessage(this, text);
      this.sala?.webSocketMessage(this, text);
      // Como la auto-respuesta de Cloudflare.
      if (this.sala && text === HEARTBEAT) this.send(HEARTBEAT);
    }
  }
}

/** Los WebSocket que esperan que el buzón o la sala los acepte, por Sec-WebSocket-Key. */
const pending = new Map<string, Duplex>();
function take(request: Request, protocol = ''): NodeSocket {
  const key = request.headers.get('sec-websocket-key') ?? '';
  const socket = pending.get(key);
  pending.delete(key);
  if (!socket) throw new Error('sin socket');
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n${protocol && `Sec-WebSocket-Protocol: ${protocol}\r\n`}\r\n`,
  );
  return new NodeSocket(socket);
}
const buzones = fakeBuzones({ DB: db }, (_uid, request) => take(request, 'trucardo'));
const salas = fakeSalas((sala, request) => Object.assign(take(request), { sala }));
let encuentro = true;
/** Corta de golpe esos WebSocket; cuántos eran. */
function cut(objects: Iterable<{ sockets: SocketLike[] }>): number {
  let n = 0;
  for (const o of objects)
    for (const ws of o.sockets)
      if (ws instanceof NodeSocket && ws.closed === null) {
        ws.kill();
        n++;
      }
  return n;
}
/** El TURN de la prueba, con la forma en que contesta Cloudflare. */
const turn = async () =>
  Response.json({ iceServers: [{ urls: [process.env.TURN_URL], username: process.env.TURN_USER, credential: process.env.TURN_PASS }] }, { status: 201 });
const iceEnv = process.env.TURN_URL ? { TURN_KEY_ID: 'prueba', TURN_KEY_API_TOKEN: 'prueba' } : {};
const env: AccountEnv = { DB: db, REGALO_FUNDADOR: 'no', ...(process.env.NO_PUSH ? {} : { BUZON: buzones.ns }) };
const deps = { keys: g.keys, now: () => Date.now() };

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  stats[url.pathname] = (stats[url.pathname] ?? 0) + 1;
  if (url.pathname === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(stats));
    if (url.searchParams.has('reset')) for (const k of Object.keys(stats)) delete stats[k];
    return;
  }
  if (url.pathname === '/cortar') {
    const n = cut(buzones.objects.values());
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify({ cortados: n }));
  }
  if (url.pathname === '/encuentro') {
    encuentro = url.searchParams.get('on') !== '0';
    const n = encuentro ? 0 : cut(salas.objects.values());
    return void res.end(JSON.stringify({ encuentro, cortados: n }));
  }
  if (url.pathname === '/token') {
    const token = await g.token(url.searchParams.get('uid') ?? 'x', Math.floor(Date.now() / 1000));
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
    return res.end(token);
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const body = chunks.length && req.method !== 'GET' && req.method !== 'HEAD' ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers, body });
  let response: Response;
  if (url.pathname === '/cuenta' || url.pathname.startsWith('/cuenta/'))
    response = await handleAccount(request, env, ORIGINS, deps);
  else if (url.pathname === '/red/ice') response = await handleIce(request, iceEnv, ORIGINS, turn as typeof fetch);
  else if (url.pathname === '/version') {
    // versionReply solo acepta los orígenes de verdad; la página de esta prueba corre en ORIGINS (p. ej. :4174).
    const origin = req.headers.origin;
    const r = origin && !ORIGINS.includes(origin) ? null : versionReply(new Request(url, { method: req.method }));
    response = r ?? new Response('{}', { status: 403 });
    if (r && origin) {
      response = new Response(r.body, r);
      response.headers.set('Access-Control-Allow-Origin', origin);
      response.headers.set('Vary', 'Origin');
    }
  }
  else response = new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});

// Los WebSocket (avisos y salas): pasan por el Worker, que revisa el pedido, y los acepta el buzón o la sala.
server.on('upgrade', (req, socket: Duplex) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  stats[url.pathname] = (stats[url.pathname] ?? 0) + 1;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const key = headers.get('sec-websocket-key') ?? '';
  pending.set(key, socket);
  const request = new Request(url, { headers });
  const reply = url.pathname.startsWith('/sala/')
    ? handleSala(request, encuentro ? { SALAS: salas.ns } : {}, ORIGINS)
    : handleAccount(request, env, ORIGINS, deps);
  void reply.then(
    (r) => {
      if (pending.delete(key)) {
        socket.write(`HTTP/1.1 ${r.status} No\r\nConnection: close\r\n\r\n`);
        socket.destroy();
      }
    },
    () => socket.destroy(),
  );
});

server.listen(PORT, () => console.log(`servidor de prueba en :${PORT}${env.BUZON ? '' : ' (sin avisos)'}`));
