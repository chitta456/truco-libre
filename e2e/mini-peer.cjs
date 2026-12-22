// Servidor de encuentro mínimo compatible con el cliente de PeerJS, solo para pruebas locales (sin dependencias).
const http = require('http');
const crypto = require('crypto');
const PORT = Number(process.env.PORT || 9000);
/** 0.peerjs.com no contesta al instante que la sala no está: tarda unos 5 s. */
const EXPIRE_MS = Number(process.env.EXPIRE_MS || 5000);
const clients = new Map(); // id -> { socket, token }

function send(socket, obj) {
  const data = Buffer.from(JSON.stringify(obj));
  let header;
  if (data.length < 126) header = Buffer.from([0x81, data.length]);
  else if (data.length < 65536) { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(data.length, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(data.length), 2); }
  try { socket.write(Buffer.concat([header, data])); } catch {}
}

function onMessage(id, msg) {
  if (!msg || !msg.type || msg.type === 'HEARTBEAT') return;
  const dst = clients.get(msg.dst);
  if (dst) send(dst.socket, { type: msg.type, src: id, dst: msg.dst, payload: msg.payload });
  else if (msg.type === 'OFFER') setTimeout(() => {
    const me = clients.get(id);
    if (me) send(me.socket, { type: 'EXPIRE', src: msg.dst, dst: id });
  }, EXPIRE_MS);
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const url = new URL(req.url, 'http://x');
  if (url.pathname.endsWith('/id')) { res.end(crypto.randomUUID()); return; }
  res.end('{}');
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, 'http://x');
  const id = url.searchParams.get('id');
  const token = url.searchParams.get('token');
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const old = clients.get(id);
  if (old && old.token !== token) { send(socket, { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); socket.end(); return; }
  if (old) try { old.socket.destroy(); } catch {}
  clients.set(id, { socket, token });
  // Como el servidor de PeerJS: si vuelve con el mismo token y todavía estaba anotado, no le manda OPEN.
  if (!old) send(socket, { type: 'OPEN' });
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 0x0f;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 0x80;
      const maskOff = off;
      if (masked) off += 4;
      if (buf.length < off + len) return;
      const payload = Buffer.from(buf.subarray(off, off + len));
      if (masked) for (let i = 0; i < len; i++) payload[i] ^= buf[maskOff + (i % 4)];
      buf = buf.subarray(off + len);
      if (op === 8) { socket.end(); return; }
      if (op === 1) { try { onMessage(id, JSON.parse(payload.toString())); } catch {} }
    }
  });
  const drop = () => { if (clients.get(id)?.socket === socket) clients.delete(id); };
  socket.on('close', drop);
  socket.on('error', drop);
});

server.listen(PORT, '127.0.0.1', () => console.log('mini-peer on', PORT));
