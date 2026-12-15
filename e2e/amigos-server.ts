/**
 * Servidor de prueba para e2e/amigos.cjs: el Worker de verdad (cuentas y amigos) corriendo en Node, con una D1 en
 * memoria y un "Google" de mentira. GET /token?uid=… da un token firmado por ese Google (solo existe acá).
 * Se arma con: npx vite build -c e2e/amigos-server.config.ts  ->  node <salida>/amigos-server.mjs
 */
import { createServer } from 'node:http';
import { handleAccount } from '../server/src/cuentas';
import { versionReply } from '../server/src/index';
import { fakeGoogle, memoryD1 } from '../server/src/testing';

const PORT = Number(process.env.PORT || 8788);
const ORIGINS = (process.env.ORIGINS || 'http://localhost:4173').split(',');

const g = await fakeGoogle();
const db = memoryD1();

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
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
    response = await handleAccount(request, { DB: db, REGALO_FUNDADOR: 'no' }, ORIGINS, { keys: g.keys, now: () => Date.now() });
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
}).listen(PORT, () => console.log(`servidor de prueba en :${PORT}`));
