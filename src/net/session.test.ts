import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Reconexión en red (18/12/2026, Adriano: modo avión en el iPhone que creó la sala → no volvía nunca, y la PC no se
 * enteraba del corte). PeerJS de mentira: se ve qué hace la sesión cuando se corta el servidor de encuentro o la
 * conexión directa deja de responder.
 */
const fake = vi.hoisted(() => {
  type Fn = (...a: unknown[]) => void;
  class Emitter {
    private handlers = new Map<string, Fn[]>();
    on(e: string, f: Fn) {
      this.handlers.set(e, [...(this.handlers.get(e) ?? []), f]);
      return this;
    }
    emit(e: string, ...a: unknown[]) {
      for (const f of this.handlers.get(e) ?? []) f(...a);
    }
  }
  class FakeConn extends Emitter {
    open = false;
    sent: string[] = [];
    constructor(public peer: string) {
      super();
    }
    send(x: string) {
      this.sent.push(x);
    }
    close() {
      if (!this.open) return;
      this.open = false;
      this.emit('close');
    }
    /** La conexión directa abrió. */
    up() {
      this.open = true;
      this.emit('open');
    }
  }
  class FakePeer extends Emitter {
    static all: FakePeer[] = [];
    open = false;
    disconnected = false;
    destroyed = false;
    reconnects = 0;
    conns: FakeConn[] = [];
    constructor(
      public id?: string,
      public options?: { token?: string; host?: string; config?: RTCConfiguration },
    ) {
      super();
      FakePeer.all.push(this);
    }
    reconnect() {
      this.reconnects++;
      this.disconnected = false;
    }
    destroy() {
      this.destroyed = true;
      for (const c of this.conns) c.close();
    }
    connect(dst: string) {
      const c = new FakeConn(dst);
      this.conns.push(c);
      return c;
    }
    /** El servidor de encuentro contestó OPEN. */
    serverOpen() {
      this.open = true;
      this.emit('open', this.id);
    }
    /** Se cortó internet: PeerJS avisa el error y se desconecta del servidor (las conexiones directas quedan). */
    lose() {
      this.open = false;
      this.disconnected = true;
      this.emit('error', { type: 'network' });
      this.emit('disconnected', this.id);
    }
  }
  return { FakePeer, FakeConn };
});
vi.mock('peerjs', () => ({ Peer: fake.FakePeer }));
/** Los servidores de encuentro de cada test: solo el de respaldo, o el propio y el de respaldo. */
const net = vi.hoisted(() => ({ kinds: ['respaldo'] }));
vi.mock('./servers', () => ({ places: () => net.kinds.map((kind) => ({ kind, options: () => ({ host: kind }) })) }));

import { GuestSession, HINT_DIRECT, HostSession, type GuestCallbacks, type HostCallbacks } from './session';
import { NET_VERSION, peerId } from './protocol';

type Listeners = Map<string, Set<() => void>>;
const on = (l: Listeners) => ({
  addEventListener: (e: string, f: () => void) => l.set(e, (l.get(e) ?? new Set()).add(f)),
  removeEventListener: (e: string, f: () => void) => l.get(e)?.delete(f),
});
let winL: Listeners;
let docL: Listeners;
let doc: { visibilityState: string };
let store: Map<string, string>;
const fire = (l: Listeners, e: string) => {
  for (const f of l.get(e) ?? []) f();
};

beforeEach(() => {
  vi.useFakeTimers();
  fake.FakePeer.all = [];
  net.kinds = ['respaldo'];
  winL = new Map();
  docL = new Map();
  store = new Map();
  doc = { visibilityState: 'visible', ...on(docL) };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { ...on(winL), setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms), setInterval: (f: () => void, ms?: number) => setInterval(f, ms) });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Deja correr el import() de peerjs. */
const settle = async () => {
  await vi.dynamicImportSettled();
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const lastPeer = () => fake.FakePeer.all[fake.FakePeer.all.length - 1];

function hostCb(): HostCallbacks & { away: string[]; opened: string[] } {
  const away: string[] = [];
  const opened: string[] = [];
  return {
    away,
    opened,
    onOpen: (code) => opened.push(code),
    onGuest: () => true,
    onGuestAway: (t) => away.push(t),
    onAction: () => {},
    onReady: () => {},
    onBye: () => {},
    onFail: () => {},
  };
}

async function openRoom() {
  const cb = hostCb();
  const host = new HostSession(cb);
  await settle();
  const peer = lastPeer();
  peer.serverOpen();
  return { cb, host, peer };
}

/** Entra un invitado a la sala. */
function guestArrives(peer: InstanceType<typeof fake.FakePeer>, token = 'tok-beto') {
  const c = new fake.FakeConn('otro');
  peer.emit('connection', c);
  c.up();
  c.emit('data', JSON.stringify({ t: 'hello', v: NET_VERSION, name: 'Beto', token }));
  return c;
}

describe('anfitrión: corte de internet con la sala abierta', () => {
  it('vuelve con el mismo peer (mismo código y token), sin armar otro ni cambiar de código', async () => {
    const { cb, host, peer } = await openRoom();
    const code = host.code;
    peer.lose();
    expect(peer.destroyed).toBe(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(peer.reconnects).toBe(1);
    // Sin internet: sigue probando, cada vez más espaciado (1, 2, 4… s, con hasta 20% de azar).
    peer.lose();
    await vi.advanceTimersByTimeAsync(1999);
    expect(peer.reconnects).toBe(1);
    await vi.advanceTimersByTimeAsync(401);
    expect(peer.reconnects).toBe(2);
    expect(fake.FakePeer.all).toHaveLength(1);
    expect(host.code).toBe(code);
    expect(cb.opened).toEqual([code]);
  });

  it('al volver internet reintenta enseguida', async () => {
    const { peer } = await openRoom();
    peer.lose();
    fire(winL, 'online');
    expect(peer.reconnects).toBe(1);
  });

  it('al volver a la app después de 20 s oculta rehace la conexión con el servidor de encuentro aunque parezca andar', async () => {
    const { peer } = await openRoom();
    const disconnect = vi.fn(() => {
      peer.disconnected = true;
      peer.open = false;
    });
    Object.assign(peer, { disconnect });
    doc.visibilityState = 'hidden';
    fire(docL, 'visibilitychange');
    await vi.advanceTimersByTimeAsync(5000);
    doc.visibilityState = 'visible';
    fire(docL, 'visibilitychange');
    expect(disconnect).not.toHaveBeenCalled();
    doc.visibilityState = 'hidden';
    fire(docL, 'visibilitychange');
    await vi.advanceTimersByTimeAsync(20000);
    doc.visibilityState = 'visible';
    fire(docL, 'visibilitychange');
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(peer.reconnects).toBe(1);
    expect(peer.destroyed).toBe(false);
  });

  it('si el servidor da el código por ocupado después de abrir, insiste con el MISMO código y el mismo token', async () => {
    const { host, peer } = await openRoom();
    const code = host.code;
    const token = peer.options?.token;
    expect(token).toBeTruthy();
    peer.emit('error', { type: 'unavailable-id' });
    expect(peer.destroyed).toBe(true);
    // Espera a que el servidor la suelte (no reintenta al toque).
    await vi.advanceTimersByTimeAsync(2999);
    await settle();
    expect(lastPeer()).toBe(peer);
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    expect(lastPeer()).not.toBe(peer);
    expect(lastPeer().id).toBe(peerId(code));
    expect(lastPeer().options?.token).toBe(token);
    expect(host.code).toBe(code);
  });

  it('una sala nueva con el código ocupado (antes de abrir) elige otro', async () => {
    const host = new HostSession(hostCb());
    await settle();
    const code = host.code;
    lastPeer().emit('error', { type: 'unavailable-id' });
    await vi.advanceTimersByTimeAsync(0);
    await settle();
    expect(host.code).not.toBe(code);
  });

  it('el token de la sala sobrevive a recargar la página y se borra al cerrarla', async () => {
    const { host, peer } = await openRoom();
    const again = new HostSession(hostCb(), { code: host.code });
    await settle();
    expect(lastPeer().options?.token).toBe(peer.options?.token);
    again.close();
    expect(store.size).toBe(0);
  });
});

describe('conexión directa que deja de responder (el otro en modo avión)', () => {
  it('el anfitrión marca ausente al invitado a los 3 s de "disconnected"', async () => {
    const { cb, peer } = await openRoom();
    const c = guestArrives(peer);
    c.emit('iceStateChanged', 'disconnected');
    await vi.advanceTimersByTimeAsync(2900);
    expect(cb.away).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(cb.away).toEqual(['tok-beto']);
  });

  it('si vuelve antes, no pasa nada', async () => {
    const { cb, peer } = await openRoom();
    const c = guestArrives(peer);
    c.emit('iceStateChanged', 'disconnected');
    await vi.advanceTimersByTimeAsync(1500);
    c.emit('iceStateChanged', 'connected');
    await vi.advanceTimersByTimeAsync(5000);
    expect(cb.away).toEqual([]);
    expect(c.open).toBe(true);
  });

  it('el invitado pasa a "reconectando" y vuelve a buscar la sala', async () => {
    const status: string[] = [];
    const cb: GuestCallbacks = {
      onState: () => {},
      onLobby: () => {},
      onStatus: (s) => status.push(s),
      onError: () => {},
      onFail: () => {},
      onBye: () => {},
    };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto');
    await settle();
    const peer = lastPeer();
    peer.serverOpen();
    const c = peer.conns[0];
    c.up();
    c.emit('data', JSON.stringify({ t: 'lobby', lobby: { seats: ['Ana', 'Beto'], you: 1, summary: '' } }));
    expect(status).toEqual(['connected']);
    c.emit('iceStateChanged', 'disconnected');
    await vi.advanceTimersByTimeAsync(3000);
    expect(status).toEqual(['connected', 'reconnecting']);
    await vi.advanceTimersByTimeAsync(3500);
    expect(peer.conns).toHaveLength(2);
    expect(peer.conns[1].peer).toBe(peerId('ABCDE'));
  });

  it('si además perdió el servidor de encuentro, arma otro peer en vez de esperar al viejo', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto', true);
    await settle();
    const peer = lastPeer();
    peer.serverOpen();
    const c = peer.conns[0];
    c.up();
    // Con la conexión directa viva, un corte del servidor de encuentro no la toca.
    peer.lose();
    expect(peer.destroyed).toBe(false);
    expect(c.open).toBe(true);
    // Después se corta también la directa: no se espera a que vuelva el viejo (puede no avisar nunca).
    c.close();
    await vi.advanceTimersByTimeAsync(3600);
    await settle();
    expect(peer.destroyed).toBe(true);
    const next = lastPeer();
    expect(next).not.toBe(peer);
    next.serverOpen();
    expect(next.conns).toHaveLength(1);
    expect(next.conns[0].peer).toBe(peerId('ABCDE'));
  });

  it('un peer nuevo que no recibe "open" en 15 s (red colgada) se reemplaza', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto');
    await settle();
    const first = lastPeer();
    await vi.advanceTimersByTimeAsync(15000);
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    expect(first.destroyed).toBe(true);
    expect(fake.FakePeer.all).toHaveLength(2);
  });

  it('un reintento en camino no rehace una conexión que ya abrió', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto', true);
    await settle();
    const peer = lastPeer();
    peer.serverOpen();
    // La sala todavía no está: queda un reintento en camino…
    peer.emit('error', { type: 'peer-unavailable' });
    // …y mientras tanto otra vía conecta (por ejemplo, volver a la app).
    fire(winL, 'online');
    await vi.advanceTimersByTimeAsync(0);
    const c = peer.conns[peer.conns.length - 1];
    c.up();
    const n = peer.conns.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(peer.conns).toHaveLength(n);
    expect(c.open).toBe(true);
  });

  it('si el servidor vuelve con la conexión directa caída, se conecta una sola vez (el reintento en camino no la pisa)', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto', true);
    await settle();
    const peer = lastPeer();
    peer.serverOpen();
    const c = peer.conns[0];
    c.up();
    // Se cae el servidor de encuentro (la directa sigue) y después la directa: queda un reintento en camino.
    peer.lose();
    c.close();
    // Vuelve el servidor (anota de nuevo: OPEN) antes del reintento y conecta; la nueva todavía no abrió.
    peer.reconnect();
    peer.serverOpen();
    expect(peer.conns).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(4000);
    expect(peer.conns).toHaveLength(2);
    peer.conns[1].up();
    expect(peer.conns[1].open).toBe(true);
  });

  it('el invitado arma su propio id (no lo pide al servidor)', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto');
    await settle();
    expect(lastPeer().id).toMatch(/^truco-libre-g-[0-9a-f]{32}$/);
  });

  it('al irse después de un "chau" del anfitrión suelta el peer (no queda anotado en el servidor)', async () => {
    const cb: GuestCallbacks = { onState: () => {}, onLobby: () => {}, onStatus: () => {}, onError: () => {}, onFail: () => {}, onBye: () => {} };
    const g = new GuestSession(cb, 'ABCDE', 'Beto', 'tok-beto');
    await settle();
    const peer = lastPeer();
    peer.serverOpen();
    const c = peer.conns[0];
    c.up();
    c.emit('data', JSON.stringify({ t: 'bye' }));
    g.close();
    await vi.advanceTimersByTimeAsync(0);
    expect(peer.destroyed).toBe(true);
  });
});

describe('dos servidores de encuentro: el propio y el de respaldo', () => {
  beforeEach(() => {
    net.kinds = ['propio', 'respaldo'];
  });
  const all = () => fake.FakePeer.all;
  const hosts = () => all().map((p) => p.options?.host);
  const guestCb = () => {
    const seen = { status: [] as string[], fail: [] as string[], hint: [] as (string | null)[], outdated: 0 };
    const cb: GuestCallbacks = {
      onState: () => {},
      onLobby: () => {},
      onStatus: (s) => seen.status.push(s),
      onError: () => {},
      onFail: (m) => seen.fail.push(m),
      onBye: () => {},
      onHint: (h) => seen.hint.push(h),
      onOutdated: () => void seen.outdated++,
    };
    return { cb, seen };
  };
  const lobby = JSON.stringify({ t: 'lobby', lobby: { seats: ['Ana', 'Beto'], you: 1, summary: '' } });
  const pass = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };

  it('el que crea la sala se anota en los dos, con el mismo código y token, y avisa una sola vez', async () => {
    const cb = hostCb();
    const host = new HostSession(cb);
    await settle();
    expect(hosts()).toEqual(['propio']);
    all()[0].serverOpen();
    await settle();
    expect(hosts()).toEqual(['propio', 'respaldo']);
    all()[1].serverOpen();
    expect(cb.opened).toEqual([host.code]);
    expect(all()[1].id).toBe(all()[0].id);
    expect(all()[1].options?.token).toBe(all()[0].options?.token);
    host.close();
    await pass(300);
    expect(all().every((p) => p.destroyed)).toBe(true);
  });

  it('con el propio caído la sala abre en el de respaldo, y se suma al propio cuando vuelve', async () => {
    const cb = hostCb();
    const host = new HostSession(cb);
    const code = host.code;
    await settle();
    all()[0].emit('error', { type: 'network' });
    await settle();
    expect(hosts()).toEqual(['propio', 'respaldo']);
    all()[1].serverOpen();
    expect(cb.opened).toEqual([code]);
    await pass(3000);
    expect(hosts()).toEqual(['propio', 'respaldo', 'propio']);
    all()[2].serverOpen();
    await settle();
    expect(cb.opened).toEqual([code]);
    expect(all()).toHaveLength(3);
  });

  it('con el propio colgado (no contesta nada) la sala abre en el de respaldo a los 6 s', async () => {
    const cb = hostCb();
    const host = new HostSession(cb);
    await settle();
    await pass(6000);
    expect(hosts()).toEqual(['propio', 'respaldo']);
    all()[1].serverOpen();
    expect(cb.opened).toEqual([host.code]);
  });

  it('un código ocupado en el de respaldo no cambia el de una sala ya abierta en el propio', async () => {
    const cb = hostCb();
    const host = new HostSession(cb);
    const code = host.code;
    await settle();
    all()[0].serverOpen();
    await settle();
    all()[1].emit('error', { type: 'unavailable-id' });
    await pass(20_000);
    expect(host.code).toBe(code);
    expect(all()[0].destroyed).toBe(false);
    expect(cb.opened).toEqual([code]);
  });

  it('el mismo invitado que vuelve por el otro servidor sigue siendo el mismo', async () => {
    const cb = hostCb();
    new HostSession(cb);
    await settle();
    all()[0].serverOpen();
    await settle();
    all()[1].serverOpen();
    const first = guestArrives(all()[0]);
    const second = guestArrives(all()[1]);
    expect(first.open).toBe(false);
    expect(second.open).toBe(true);
    expect(cb.away).toEqual([]);
  });

  it('un invitado de una versión anterior (la misma versión de red) entra por el de respaldo', async () => {
    const guests: string[] = [];
    new HostSession({ ...hostCb(), onGuest: (n) => !!guests.push(n) });
    await settle();
    all()[0].serverOpen();
    await settle();
    all()[1].serverOpen();
    const c = new fake.FakeConn('viejo');
    all()[1].emit('connection', c);
    c.up();
    // Lo que mandan la 0.1.0 (la 50 de Play) y la 0.2.0. Si esto falla, dejaron de poder jugar en red con esta.
    c.emit('data', JSON.stringify({ t: 'hello', v: 6, name: 'Beto', token: 'viejo' }));
    expect(c.sent).toEqual([]);
    expect(guests).toEqual(['Beto']);
  });

  it('el que creó la sala rechaza por versión a uno de otra versión de red', async () => {
    const clash: number[] = [];
    new HostSession({ ...hostCb(), onVersionClash: (_n, v) => clash.push(v) });
    await settle();
    all()[0].serverOpen();
    await settle();
    all()[1].serverOpen();
    const c = new fake.FakeConn('viejo');
    all()[1].emit('connection', c);
    c.up();
    c.emit('data', JSON.stringify({ t: 'hello', v: 5, name: 'Beto', token: 'viejo' }));
    expect(JSON.parse(c.sent[0])).toEqual({ t: 'reject', reason: 'version', v: NET_VERSION });
    expect(clash).toEqual([5]);
  });

  it('el que entra busca primero en el propio; si la sala no está, enseguida en el de respaldo', async () => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    all()[0].serverOpen();
    all()[0].emit('error', { type: 'peer-unavailable' });
    await pass(0);
    expect(hosts()).toEqual(['propio', 'respaldo']);
    expect(all()[0].destroyed).toBe(true);
    all()[1].serverOpen();
    all()[1].conns[0].up();
    all()[1].conns[0].emit('data', lobby);
    expect(seen.status).toEqual(['connected']);
    expect(seen.fail).toEqual([]);
  });

  it('un código equivocado: mira en los dos y una vez más en el propio, y avisa', async () => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    for (let i = 0; i < 3; i++) {
      expect(seen.fail).toEqual([]);
      lastPeer().serverOpen();
      lastPeer().emit('error', { type: 'peer-unavailable' });
      await pass(4000);
    }
    expect(hosts()).toEqual(['propio', 'respaldo', 'propio']);
    expect(seen.fail).toHaveLength(1);
  });

  /** La sala es de una versión anterior: está solo en el de respaldo, y ahí pasa lo que diga `there`. */
  const oldRoom = async (seconds: number, there: (p: InstanceType<typeof fake.FakePeer>) => void) => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    for (let t = 0; t < seconds && !seen.fail.length; t++) {
      const p = lastPeer();
      if (!p.destroyed) {
        if (p.options!.host === 'respaldo') there(p);
        else {
          if (!p.open) p.serverOpen();
          p.emit('error', { type: 'peer-unavailable' });
        }
      }
      await pass(1000);
    }
    return seen;
  };

  it('una sala vieja que tarda en conectar directo no se confunde con un código equivocado', async () => {
    const seen = await oldRoom(300, (p) => void (!p.open && p.serverOpen()));
    expect(seen.fail).toEqual([]);
    expect(seen.hint.at(-1)).toBe(HINT_DIRECT);
  });

  it('si cierran la sala mientras no conecta, avisa que no está', async () => {
    let t = 0;
    const seen = await oldRoom(120, (p) => {
      if (!p.open) p.serverOpen();
      if (++t > 30) p.emit('error', { type: 'peer-unavailable' });
    });
    expect(seen.fail).toEqual([expect.stringContaining('No se encontró la sala')]);
  });

  it('si el de respaldo falla un momento, insiste antes de culpar al código', async () => {
    let fails = 2;
    const { length } = all();
    const seen = await oldRoom(20, (p) => void (fails-- > 0 ? p.emit('error', { type: 'network' }) : !p.open && p.serverOpen()));
    expect(all().length).toBeGreaterThan(length + 3);
    expect(seen.fail).toEqual([]);
    const down = await oldRoom(60, (p) => p.emit('error', { type: 'network' }));
    expect(down.fail).toEqual([expect.stringContaining('No se pudo buscar bien')]);
  });

  it('con la sala abierta en el propio, vuelve al de respaldo seguido: por ahí entran las versiones anteriores', async () => {
    new HostSession(hostCb());
    await settle();
    all()[0].serverOpen();
    await settle();
    const back = all()[1];
    back.serverOpen();
    for (let t = 0; t < 600; t++) {
      if (!back.disconnected) back.lose();
      await pass(1000);
    }
    expect(back.reconnects).toBeGreaterThan(45);
  });

  it.each([['caído', 0], ['colgado', 6001]])('con el propio %s entra por el de respaldo, sin molestar con avisos', async (how, ms) => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    if (how === 'caído') all()[0].emit('error', { type: 'network' });
    await pass(ms);
    expect(hosts()).toEqual(['propio', 'respaldo']);
    expect(seen.hint).toEqual([]);
  });

  it('sin internet avisa y prueba cada vez más espaciado, uno y otro', async () => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    for (let t = 0; t < 60; t++) {
      if (!lastPeer().destroyed) lastPeer().emit('error', { type: 'network' });
      await pass(1000);
    }
    expect(all().length).toBeGreaterThanOrEqual(6);
    expect(all().length).toBeLessThanOrEqual(8);
    expect(new Set(hosts())).toEqual(new Set(['propio', 'respaldo']));
    expect(seen.hint.some((h) => h)).toBe(true);
    expect(seen.fail).toEqual([]);
  });

  it('si la partida se cortó y la sala no aparece, cada 3 intentos busca en el otro servidor', async () => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok', true);
    await settle();
    const first = all()[0];
    first.serverOpen();
    for (let i = 0; i < 3; i++) {
      expect(hosts()).toEqual(['propio']);
      first.emit('error', { type: 'peer-unavailable' });
      await pass(3600);
    }
    expect(hosts()).toEqual(['propio', 'respaldo']);
    expect(seen.fail).toEqual([]);
    expect(seen.status.at(-1)).toBe('reconnecting');
  });

  /** Una hora buscando una sala que no aparece; el de respaldo tarda en contestar (el de PeerJS, ~5 s). */
  const search = async (slow: number, minutes: number) => {
    const { cb, seen } = guestCb();
    new GuestSession(cb, 'ABCDE', 'Beto', 'tok', true);
    const tries = { propio: 0, respaldo: 0 };
    const known = new Map<InstanceType<typeof fake.FakePeer>, number>();
    await settle();
    for (let t = 0; t < minutes * 60; t++) {
      const p = lastPeer();
      if (!p.destroyed && !p.open) p.serverOpen();
      const kind = p.options!.host as 'propio' | 'respaldo';
      while ((known.get(p) ?? 0) < p.conns.length) {
        known.set(p, (known.get(p) ?? 0) + 1);
        tries[kind]++;
        setTimeout(() => !p.destroyed && p.emit('error', { type: 'peer-unavailable' }), kind === 'respaldo' ? slow : 0);
      }
      await pass(1000);
    }
    return { tries, seen };
  };

  it.each([[5500], [0]])('buscando mucho tiempo alterna entre los dos (respaldo a los %i ms) y se va espaciando', async (slow) => {
    const { tries, seen } = await search(slow, 60);
    expect(tries.propio).toBeGreaterThan(40);
    expect(tries.respaldo).toBeGreaterThan(40);
    expect(tries.propio + tries.respaldo).toBeLessThan(180);
    expect(seen.fail).toEqual([]);
  }, 60_000);

  it('dos servidores que aceptan y cortan enseguida no arman un bucle rápido', async () => {
    new GuestSession(guestCb().cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    for (let t = 0; t < 100; t++) {
      const p = lastPeer();
      if (!p.destroyed) {
        p.serverOpen();
        p.lose();
      }
      await pass(100);
    }
    expect(all().length).toBeLessThanOrEqual(5);
  });

  it('"no se puede conectar directo" queda fijo aunque cambie de servidor, y no sale después de cerrar', async () => {
    const { cb, seen } = guestCb();
    const g = new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    await settle();
    for (let t = 0; t < 90; t++) {
      if (!lastPeer().destroyed && !lastPeer().open) lastPeer().serverOpen();
      await pass(1000);
    }
    expect(new Set(hosts()).size).toBe(2);
    expect(new Set(seen.hint)).toEqual(new Set([HINT_DIRECT]));
    const n = seen.hint.length;
    g.close();
    await pass(30_000);
    expect(seen.hint).toHaveLength(n);
  });

  it('la sala abierta en uno insiste en el otro sin apuro, y enseguida al volver internet', async () => {
    new HostSession(hostCb());
    await settle();
    all()[0].emit('error', { type: 'network' });
    await settle();
    all()[1].serverOpen();
    for (let t = 0; t < 3600; t++) {
      if (!lastPeer().open && !lastPeer().destroyed) lastPeer().emit('error', { type: 'network' });
      await pass(1000);
    }
    const n = all().length;
    expect(n).toBeGreaterThan(50);
    expect(n).toBeLessThan(75);
    fire(winL, 'online');
    await settle();
    expect(all()).toHaveLength(n + 1);
    lastPeer().serverOpen();
    // Ya anotada y con el otro andando, tampoco apura si se corta.
    const own = lastPeer();
    for (let t = 0; t < 3600; t++) {
      if (!own.disconnected) own.lose();
      await pass(1000);
    }
    expect(own.reconnects).toBeLessThan(75);
  }, 60_000);

  it('después de cerrar no queda nada andando', async () => {
    const { cb } = guestCb();
    const g = new GuestSession(cb, 'ABCDE', 'Beto', 'tok');
    g.close();
    await pass(60_000);
    expect(all().filter((p) => !p.destroyed)).toEqual([]);
    const host = new HostSession(hostCb());
    host.close();
    await pass(60_000);
    expect(all().filter((p) => !p.destroyed)).toEqual([]);
  });
});
