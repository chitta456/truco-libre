/** Ayudas para los tests del servidor: una D1 de mentira con SQLite en memoria y tokens firmados con claves propias. */
import { DatabaseSync } from 'node:sqlite';
import { Buzon, type BuzonNamespace, type SocketLike } from './buzon';
import { Sala } from './sala';
import type { D1, D1Statement } from './cuentas';
import type { PublicJwk } from './token';

export function memoryD1(): D1 & { sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  return {
    sqlite,
    prepare(sql: string): D1Statement {
      let args: unknown[] = [];
      const st: D1Statement = {
        bind(...values) {
          args = values;
          return st;
        },
        async first<T>() {
          return (sqlite.prepare(sql).get(...(args as never[])) as T | undefined) ?? null;
        },
        async all<T>() {
          return { results: sqlite.prepare(sql).all(...(args as never[])) as T[] };
        },
        async run() {
          const r = sqlite.prepare(sql).run(...(args as never[]));
          return { meta: { changes: Number(r.changes) } };
        },
      };
      return st;
    },
  };
}

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Un "Google" propio: claves para firmar tokens como los de Firebase. */
export async function fakeGoogle(kid = 'clave-1') {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as PublicJwk;
  const keys: PublicJwk[] = [{ ...jwk, kid, alg: 'RS256' }];
  async function sign(claims: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid, typ: 'JWT' }) {
    const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(data));
    return `${data}.${b64url(sig)}`;
  }
  /** Un token válido de Firebase para el proyecto, emitido en `now` (segundos). */
  const token = (uid: string, now: number, project = 'truco-libre') =>
    sign({ iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, iat: now, auth_time: now, exp: now + 3600 });
  return { keys: async () => keys, sign, token };
}

/** Un WebSocket de mentira para probar el buzón sin Cloudflare. */
export class FakeSocket implements SocketLike {
  sent: string[] = [];
  closed: number | null = null;
  private att: unknown = null;
  /** El buzón que lo atiende (lo pone fakeBuzones). */
  buzon: Buzon | null = null;
  get readyState(): number {
    return this.closed === null ? 1 : 3;
  }
  send(message: string): void {
    if (this.closed !== null) throw new Error('cerrado');
    this.sent.push(message);
  }
  close(code = 1000): void {
    if (this.closed === null) this.closed = code;
  }
  serializeAttachment(value: unknown): void {
    this.att = structuredClone(value);
  }
  deserializeAttachment(): unknown {
    return this.att;
  }
}

/**
 * Los Durable Objects de mentira (uno por nombre, en memoria). Node no arma respuestas 101: "/conectar" le pide el
 * socket a open (uno de mentira si no se pasa) y contesta 204.
 */
export function fakeBuzones(env: { DB?: D1 }, open: (uid: string, request: Request) => SocketLike & { buzon: Buzon | null } = () => new FakeSocket()) {
  const objects = new Map<string, { buzon: Buzon; sockets: (SocketLike & { closed?: number | null })[]; alarm: number | null }>();
  const requests: { uid: string; path: string; headers: Headers }[] = [];
  const object = (uid: string) => {
    let o = objects.get(uid);
    if (!o) {
      const sockets: (SocketLike & { closed?: number | null })[] = [];
      const box = { sockets, alarm: null as number | null, buzon: null as unknown as Buzon };
      box.buzon = new Buzon(
        {
          acceptWebSocket: (ws) => void sockets.push(ws),
          // Como en Cloudflare: uno ya cerrado puede seguir en la lista un rato (el buzón mira readyState).
          getWebSockets: () => [...sockets],
          storage: {
            getAlarm: async () => box.alarm,
            setAlarm: async (t) => {
              box.alarm = t;
            },
            deleteAlarm: async () => {
              box.alarm = null;
            },
          },
        },
        env,
      );
      objects.set(uid, box);
      o = box;
    }
    return o;
  };
  const ns: BuzonNamespace = {
    idFromName: (name) => name,
    get: (id) => ({
      async fetch(input, init) {
        const request = typeof input === 'string' ? new Request(input, init) : input;
        const uid = String(id);
        const path = new URL(request.url).pathname;
        requests.push({ uid, path, headers: request.headers });
        const o = object(uid);
        if (path === '/conectar') {
          const ws = open(uid, request);
          ws.buzon = o.buzon;
          await o.buzon.accept(ws, uid, Date.now());
          return new Response(null, { status: 204, headers: { 'X-Conectado': uid } });
        }
        return o.buzon.fetch(request);
      },
    }),
  };
  /** Corre la revisión de un buzón (la alarma), como haría Cloudflare. */
  const alarm = async (uid: string) => {
    const o = object(uid);
    o.alarm = null;
    await o.buzon.alarm();
  };
  return { ns, objects, requests, object, alarm };
}

/** Las salas de mentira (server/src/sala.ts), igual que los buzones: open da el socket y se contesta 204. */
export function fakeSalas<T extends SocketLike>(open: (sala: Sala, request: Request) => T) {
  const objects = new Map<string, { sala: Sala; sockets: SocketLike[] }>();
  const ns: BuzonNamespace = {
    idFromName: (name) => name,
    get: (id) => ({
      async fetch(input, init) {
        const request = typeof input === 'string' ? new Request(input, init) : input;
        let o = objects.get(String(id));
        if (!o) {
          const sockets: SocketLike[] = [];
          o = { sockets, sala: new Sala({ acceptWebSocket: (ws) => void sockets.push(ws), getWebSockets: () => [...sockets] }) };
          objects.set(String(id), o);
        }
        o.sala.accept(open(o.sala, request), request.headers.get('X-Id')!, request.headers.get('X-Token')!, Date.now());
        return new Response(null, { status: 204 });
      },
    }),
  };
  return { ns, objects };
}
