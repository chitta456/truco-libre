/**
 * Servidor de encuentro propio (fase B de ESCALA.md, 0.3.0): reemplaza a 0.peerjs.com, que queda de respaldo.
 *
 *   GET /sala/<CÓDIGO>/peerjs?key=…&id=…&token=…   WebSocket; un Durable Object por sala (clase Sala, binding SALAS)
 *
 * Habla lo mismo que el servidor de PeerJS (la app usa esa librería): OPEN al entrar, ID-TAKEN si el lugar es de otro,
 * EXPIRE si el que buscás no está, y pasa OFFER / ANSWER / CANDIDATE entre el que creó la sala y los demás. Las
 * jugadas NO pasan por acá: van directo entre los celulares (o por TURN, ice.ts).
 *
 * No guarda nada (ni en disco ni en D1): quién está sale de los WebSocket abiertos y su "attachment", que sobreviven a
 * la hibernación. El latido de PeerJS lo contesta Cloudflare solo, sin despertar la sala ni cobrar tiempo.
 */
import { CODE_LENGTH, parseCode, peerId } from '../../src/net/protocol';
import { HEARTBEAT } from '../../src/net/heartbeat';
import { DEAD_AFTER_MS, type BuzonNamespace, type SocketLike } from './buzon';

/** Lo más largo que se pasa: una oferta de solo datos ronda los 2 KB. */
export const MAX_MESSAGE = 16_000;
/** Conexiones por sala: hasta 6 jugando + 4 mirando, y lugar para las viejas de los que se están reconectando. */
export const MAX_SOCKETS = 30;
/** Mensajes seguidos de una conexión (sin que la sala llegue a dormirse) antes de cortarla. Conectar usa unos 20. */
export const MAX_BURST = 1000;

export interface SalaState {
  acceptWebSocket(ws: SocketLike): void;
  getWebSockets(): SocketLike[];
  setWebSocketAutoResponse?(pair: unknown): void;
  getWebSocketAutoResponseTimestamp?(ws: SocketLike): Date | null;
}

export interface SalaEnv {
  /** Durable Object de las salas (clase Sala). Sin él, la app usa el servidor de respaldo. */
  SALAS?: BuzonNamespace;
}

interface Attachment {
  id: string;
  token: string;
  /** Cuándo entró (ms). */
  since: number;
  /** Último latido que llegó como mensaje (solo donde no hay auto-respuesta, como en las pruebas). */
  ping?: number;
  /** La reemplazó otra conexión del mismo (ya no recibe nada). */
  out?: true;
}

const RELAYED = new Set(['OFFER', 'ANSWER', 'CANDIDATE']);
const isOpen = (ws: SocketLike) => ws.readyState === undefined || ws.readyState === 1;
const attached = (ws: SocketLike) => ws.deserializeAttachment() as Attachment | null;

function close(ws: SocketLike, code: number, reason: string) {
  try {
    ws.close(code, reason);
  } catch {
    // ya estaba cerrada
  }
}
function send(ws: SocketLike, message: object) {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // se cerró recién
  }
}

export class Sala {
  private burst = new WeakMap<SocketLike, number>();

  constructor(readonly ctx: SalaState) {
    const Pair = (globalThis as { WebSocketRequestResponsePair?: new (req: string, res: string) => unknown }).WebSocketRequestResponsePair;
    if (Pair && ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new Pair(HEARTBEAT, HEARTBEAT));
  }

  async fetch(request: Request): Promise<Response> {
    if ((request.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('solo WebSocket', { status: 426 });
    const id = request.headers.get('X-Id');
    const token = request.headers.get('X-Token');
    const code = request.headers.get('X-Sala');
    if (!id || !token || !code) return new Response('faltan datos', { status: 400 });
    const pair = new (globalThis as unknown as { WebSocketPair: new () => Record<0 | 1, SocketLike> }).WebSocketPair();
    this.accept(pair[1], id, token, Date.now());
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  /** Recibe un WebSocket nuevo (separado de fetch para poder probarlo sin el runtime de Cloudflare). */
  accept(ws: SocketLike, id: string, token: string, now: number): void {
    this.ctx.acceptWebSocket(ws);
    const here = this.alive(now);
    const mine = here.filter((x) => attached(x)?.id === id);
    // Con otro token es otra persona: el lugar es del que llegó primero (mientras dé señales de vida).
    if (mine.some((x) => attached(x)?.token !== token)) {
      send(ws, { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } });
      return close(ws, 1008, 'ocupado');
    }
    // El que creó la sala entra siempre (si no, llenándola de invitados lo dejarían afuera).
    if (!isHost(id) && here.length - mine.length >= MAX_SOCKETS) return close(ws, 1013, 'sala llena');
    // El mismo que vuelve (modo avión, app dormida): la conexión nueva reemplaza a la vieja. No se la cierra: si es
    // otra pestaña con la misma sala, volvería a entrar y se sacarían una a la otra sin parar.
    for (const x of mine) x.serializeAttachment({ ...attached(x)!, out: true } satisfies Attachment);
    ws.serializeAttachment({ id, token, since: now } satisfies Attachment);
    // Las reemplazadas no se acumulan sin límite.
    const open = this.ctx.getWebSockets().filter(isOpen);
    if (open.length > 2 * MAX_SOCKETS) for (const x of open) if (attached(x)?.out) close(x, 1013, 'demasiadas');
    send(ws, { type: 'OPEN' });
  }

  webSocketMessage(ws: SocketLike, message: string | ArrayBuffer): void {
    const me = attached(ws);
    if (!me || me.out || typeof message !== 'string') return;
    if (message === HEARTBEAT) {
      // En Cloudflare lo contesta la auto-respuesta y no llega acá.
      ws.serializeAttachment({ ...me, ping: Date.now() } satisfies Attachment);
      return;
    }
    const n = (this.burst.get(ws) ?? 0) + 1;
    this.burst.set(ws, n);
    if (message.length > MAX_MESSAGE || n > MAX_BURST) return close(ws, 1008, 'demasiado');
    let m: { type?: unknown; dst?: unknown; payload?: unknown } | null;
    try {
      m = JSON.parse(message) as typeof m;
    } catch {
      return;
    }
    if (!m || typeof m.type !== 'string' || !RELAYED.has(m.type) || typeof m.dst !== 'string') return;
    // Solo entre el que creó la sala y los demás: los invitados no se hablan entre ellos.
    if (isHost(m.dst) === isHost(me.id)) return;
    const dst = this.alive(Date.now()).find((x) => attached(x)?.id === m.dst);
    if (dst) send(dst, { type: m.type, src: me.id, dst: m.dst, payload: m.payload });
    else if (m.type === 'OFFER') send(ws, { type: 'EXPIRE', src: m.dst, dst: me.id });
  }

  webSocketClose(ws: SocketLike, code: number): void {
    close(ws, code >= 1000 && code < 1004 ? code : 1000, 'chau');
  }

  webSocketError(): void {
    // Nada que limpiar: quién está sale de los WebSocket abiertos.
  }

  /** Las conexiones abiertas que dieron señales de vida hace poco; a las otras las cierra. */
  private alive(now: number): SocketLike[] {
    return this.ctx.getWebSockets().filter((ws) => {
      const a = attached(ws);
      if (!a || !isOpen(ws)) return false;
      const beat = this.ctx.getWebSocketAutoResponseTimestamp?.(ws)?.getTime() ?? 0;
      if (Math.max(beat, a.since, a.ping ?? 0) >= now - DEAD_AFTER_MS) return !a.out;
      close(ws, 1001, 'sin respuesta');
      return false;
    });
  }
}

const GUEST_ID = /^truco-libre-g-[0-9a-f]{32}$/;
const isHost = (id: string) => !GUEST_ID.test(id);
const ROUTE = new RegExp(`^/sala/([A-Z2-9]{${CODE_LENGTH}})/peerjs$`);

/** Revisa el pedido y le pasa el WebSocket a la sala. */
export async function handleSala(request: Request, env: SalaEnv, origins: string[]): Promise<Response> {
  const url = new URL(request.url);
  const raw = ROUTE.exec(url.pathname)?.[1];
  const code = raw ? parseCode(raw) : null;
  if (!code || request.method !== 'GET') return new Response('no existe', { status: 404 });
  if (!origins.includes(request.headers.get('Origin') ?? '')) return new Response('origen no permitido', { status: 403 });
  if ((request.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('solo WebSocket', { status: 426 });
  if (!env.SALAS) return new Response('sin salas', { status: 503 });
  const id = url.searchParams.get('id') ?? '';
  const token = url.searchParams.get('token') ?? '';
  if (id !== peerId(code) && !GUEST_ID.test(id)) return new Response('id inválido', { status: 400 });
  if (!/^[\w-]{1,64}$/.test(token)) return new Response('token inválido', { status: 400 });
  const headers = new Headers(request.headers);
  headers.set('X-Sala', code);
  headers.set('X-Id', id);
  headers.set('X-Token', token);
  try {
    return await env.SALAS.get(env.SALAS.idFromName(code)).fetch(new Request('https://sala/entrar', { method: 'GET', headers }));
  } catch (e) {
    console.error('sala', e);
    return new Response('error', { status: 503 });
  }
}
