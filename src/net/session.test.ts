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
      public options?: { token?: string },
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

import { GuestSession, HostSession, type GuestCallbacks, type HostCallbacks } from './session';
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
  winL = new Map();
  docL = new Map();
  store = new Map();
  doc = { visibilityState: 'visible', ...on(docL) };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { ...on(winL), setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms) });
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
