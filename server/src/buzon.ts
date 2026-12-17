/**
 * Avisos al instante para amigos y retos (fase A de ESCALA.md, Adriano 17/12/2026: "Si").
 *
 * Cada jugador con la app abierta tiene un WebSocket con SU buzón: un Durable Object por uid (clase Buzon, binding
 * BUZON, con SQLite para que ande en el plan gratis). El buzón duerme mientras no pasa nada (hibernación: dormido no
 * cobra tiempo) y los "ping" del celular los contesta Cloudflare solo, sin despertarlo. Cuando alguien te reta o te
 * pide amistad, el Worker avisa a tu buzón y el buzón le manda {"t":"amigos"} a tu app, que pide el estado.
 *
 * "Conectado": el buzón anota perfiles.ws = 1 con cada WebSocket que entra y 0 al irse el último (2 escrituras por
 * conexión, en vez de una cada 45 s). Si un celular desaparece sin cerrar (sin señal), lo descubre la revisión de
 * cada 10 minutos o el próximo aviso: sin ping en 90 s, se lo da por ido.
 */
import type { D1 } from './cuentas';

/** Subprotocolo del WebSocket: el celular manda ['trucardo', <token de Firebase>] (el navegador no deja otro encabezado). */
export const NOTICE_PROTOCOL = 'trucardo';
/** El celular manda "ping" cada tanto (cada 30 s); sin ping en este tiempo, la conexión se da por muerta. */
export const DEAD_AFTER_MS = 90_000;
/** Cada cuánto revisa el buzón si sus conexiones siguen vivas (solo mientras tiene alguna; cada revisión se cobra). */
export const CHECK_EVERY_MS = 10 * 60_000;
/** Lo único que se manda: "pasó algo, pedí el estado". */
export const NOTICE = '{"t":"amigos"}';

// Lo que usa de Cloudflare (tipos mínimos, para no depender de @cloudflare/workers-types y poder probarlo en Node).
export interface SocketLike {
  /** 1 = abierto. Uno que el servidor ya cerró puede seguir en getWebSockets() hasta que Cloudflare lo suelta. */
  readonly readyState?: number;
  send(message: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
export interface BuzonState {
  acceptWebSocket(ws: SocketLike): void;
  getWebSockets(): SocketLike[];
  setWebSocketAutoResponse?(pair: unknown): void;
  getWebSocketAutoResponseTimestamp?(ws: SocketLike): Date | null;
  storage: { getAlarm(): Promise<number | null>; setAlarm(time: number): Promise<void>; deleteAlarm?(): Promise<void> };
}
export interface BuzonStub {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}
export interface BuzonNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): BuzonStub;
}

interface Attachment {
  uid: string;
  /** Cuándo entró (ms). */
  since: number;
  /** Último ping que llegó como mensaje (solo donde no hay auto-respuesta, como en las pruebas). */
  ping?: number;
}

/**
 * Marca conectado (con la hora, para que no quede colgado si después algo falla) o desconectado (sin tocar la hora:
 * si no, figuraría conectado 90 s más).
 */
export function setPresence(db: D1 | undefined, uid: string, on: boolean, now: number) {
  if (!db) return Promise.resolve();
  return on
    ? db.prepare('UPDATE perfiles SET ws = 1, visto = ? WHERE uid = ?').bind(now, uid).run()
    : db.prepare('UPDATE perfiles SET ws = 0 WHERE uid = ?').bind(uid).run();
}

const isOpen = (ws: SocketLike) => ws.readyState === undefined || ws.readyState === 1;

export class Buzon {
  constructor(
    readonly ctx: BuzonState,
    readonly env: { DB?: D1 },
  ) {
    const Pair = (globalThis as { WebSocketRequestResponsePair?: new (req: string, res: string) => unknown }).WebSocketRequestResponsePair;
    if (Pair && ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new Pair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    const uid = request.headers.get('X-Uid');
    if (!uid) return new Response('falta X-Uid', { status: 400 });
    if (path === '/avisar' && request.method === 'POST') {
      const message = await request.text();
      const { alive } = this.prune(Date.now());
      const sent = this.broadcast(message, alive);
      // Figuraba conectado y no hay nadie: se corrige.
      if (sent === 0) await this.offline(uid);
      return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
    }
    if (path === '/conectar') {
      if ((request.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('solo WebSocket', { status: 426 });
      const pair = new (globalThis as unknown as { WebSocketPair: new () => Record<0 | 1, SocketLike> }).WebSocketPair();
      await this.accept(pair[1], uid, Date.now());
      return new Response(null, { status: 101, webSocket: pair[0], headers: { 'Sec-WebSocket-Protocol': NOTICE_PROTOCOL } } as ResponseInit);
    }
    return new Response('no existe', { status: 404 });
  }

  /** Recibe un WebSocket nuevo (separado de fetch para poder probarlo sin el runtime de Cloudflare). */
  async accept(ws: SocketLike, uid: string, now: number): Promise<void> {
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ uid, since: now } satisfies Attachment);
    try {
      // Siempre (no solo con el primero): si quedó uno viejo colgado, igual tiene que figurar conectado.
      await setPresence(this.env.DB, uid, true, now);
      if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
    } catch (e) {
      // Sin la marca no le llegarían avisos: se cierra y la app reintenta (mientras, pregunta seguido).
      console.error('buzón', e);
      try {
        ws.close(1011, 'reintentar');
      } catch {
        // ya estaba cerrada
      }
    }
  }

  /** Manda el mensaje a las conexiones (todas las abiertas si no se dice); devuelve a cuántas llegó. */
  broadcast(message: string, to: SocketLike[] = this.ctx.getWebSockets().filter(isOpen)): number {
    let sent = 0;
    for (const ws of to) {
      try {
        ws.send(message);
        sent++;
      } catch {
        // cerrada: la saca la revisión
      }
    }
    return sent;
  }

  webSocketMessage(ws: SocketLike, message: string | ArrayBuffer): void {
    // En Cloudflare los "ping" los contesta la auto-respuesta y no llegan acá.
    if (message !== 'ping') return;
    const a = ws.deserializeAttachment() as Attachment | null;
    if (a) ws.serializeAttachment({ ...a, ping: Date.now() } satisfies Attachment);
    ws.send('pong');
  }

  async webSocketClose(ws: SocketLike, code: number): Promise<void> {
    try {
      ws.close(code >= 1000 && code < 1004 ? code : 1000, 'chau');
    } catch {
      // ya estaba cerrada
    }
    await this.gone(ws);
  }

  async webSocketError(ws: SocketLike): Promise<void> {
    await this.gone(ws);
  }

  /** Si se fue la última conexión abierta: desconectado. */
  private async gone(ws: SocketLike): Promise<void> {
    const a = ws.deserializeAttachment() as Attachment | null;
    if (!a) return;
    if (this.ctx.getWebSockets().some((x) => x !== ws && isOpen(x))) return;
    await this.offline(a.uid);
  }

  private async offline(uid: string): Promise<void> {
    await setPresence(this.env.DB, uid, false, Date.now());
    await this.ctx.storage.deleteAlarm?.();
    // Si mientras tanto entró otro celular del mismo jugador, vuelve a figurar conectado (y con revisión).
    if (this.ctx.getWebSockets().some(isOpen)) {
      const now = Date.now();
      await setPresence(this.env.DB, uid, true, now);
      await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
    }
  }

  /** Cierra las conexiones abiertas que no mandan ping hace DEAD_AFTER_MS; devuelve las que siguen. */
  private prune(now: number): { alive: SocketLike[]; uid: string | null } {
    let uid: string | null = null;
    const alive: SocketLike[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (a) uid = a.uid;
      if (!isOpen(ws)) continue;
      const pong = this.ctx.getWebSocketAutoResponseTimestamp?.(ws)?.getTime() ?? 0;
      const last = Math.max(pong, a?.since ?? 0, a?.ping ?? 0);
      if (last >= now - DEAD_AFTER_MS) {
        alive.push(ws);
        continue;
      }
      try {
        ws.close(1001, 'sin respuesta');
      } catch {
        // ya estaba cerrada
      }
    }
    return { alive, uid };
  }

  /** Revisión: cierra las conexiones sin ping y, si no queda ninguna, marca desconectado. */
  async alarm(): Promise<void> {
    const now = Date.now();
    const { alive, uid } = this.prune(now);
    if (alive.length > 0) await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
    else if (uid) await setPresence(this.env.DB, uid, false, now);
  }
}

/** El Worker le pasa el WebSocket al buzón del jugador (sin el token: el buzón no lo necesita). */
export function connectNotices(ns: BuzonNamespace, uid: string, request: Request): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete('Sec-WebSocket-Protocol');
  headers.delete('Authorization');
  headers.set('X-Uid', uid);
  return ns.get(ns.idFromName(uid)).fetch(new Request('https://buzon/conectar', { method: 'GET', headers }));
}

/** Avisa a un jugador (solo si figura conectado por WebSocket: si no, no se despierta su buzón). */
export type Notify = (uid: string, ws?: number | null) => Promise<void>;

export function notifier(ns: BuzonNamespace, db: D1): Notify {
  return async (uid, ws) => {
    try {
      const on = ws ?? (await db.prepare('SELECT ws FROM perfiles WHERE uid = ?').bind(uid).first<{ ws: number }>())?.ws;
      if (on !== 1) return;
      await ns.get(ns.idFromName(uid)).fetch(
        new Request('https://buzon/avisar', { method: 'POST', headers: { 'X-Uid': uid }, body: NOTICE }),
      );
    } catch (e) {
      // Sin aviso igual anda: el celular pregunta cada tanto.
      console.error('aviso', e);
    }
  };
}
