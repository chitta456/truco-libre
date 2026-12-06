import type { DataConnection, Peer } from 'peerjs';
import type { Action, GameState } from '../engine/types';
import {
  NET_VERSION,
  parseGuestMsg,
  parseHostMsg,
  peerId,
  randomCode,
  type GuestMsg,
  type HostMsg,
  type Ready,
} from './protocol';

/**
 * Conexión directa entre los dos dispositivos (WebRTC) con PeerJS. Su servidor público solo se usa para que se
 * encuentren (con el código de sala); las jugadas van directo de uno al otro.
 * Para pruebas locales: VITE_PEER_HOST / VITE_PEER_PORT / VITE_PEER_SECURE apuntan a un servidor `peer` propio.
 */
async function makePeer(id?: string): Promise<Peer> {
  const { Peer } = await import('peerjs');
  const env = import.meta.env;
  const server = env.VITE_PEER_HOST
    ? {
        host: env.VITE_PEER_HOST as string,
        port: Number(env.VITE_PEER_PORT || 9000),
        path: (env.VITE_PEER_PATH as string) || '/',
        secure: env.VITE_PEER_SECURE === 'true',
      }
    : {};
  const options = { ...server, debug: 0 };
  return id ? new Peer(id, options) : new Peer(options);
}

const RETRY_MS = 2500;
/** Errores de la conexión con el servidor de encuentro: se reintenta solo. */
const SERVER_ERRORS = new Set(['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected']);

abstract class Session {
  protected peer: Peer | null = null;
  protected conn: DataConnection | null = null;
  protected closed = false;
  private timer = 0;

  constructor() {
    document.addEventListener('visibilitychange', this.onVisible);
  }

  /** Al volver a la pestaña (por ejemplo, después de bloquear el celular) se reconecta enseguida. */
  private onVisible = () => {
    if (document.visibilityState !== 'visible' || this.closed) return;
    if (this.peer && !this.peer.destroyed && this.peer.disconnected) this.peer.reconnect();
    this.wake();
  };

  /** Lo que hay que hacer al volver: lo redefine el invitado para reconectarse. */
  protected wake(): void {}

  protected later(fn: () => void, ms = RETRY_MS): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (!this.closed) fn();
    }, ms);
  }

  /** Si se cae la conexión con el servidor de encuentro, se vuelve a conectar. */
  protected keepAlive(peer: Peer): void {
    peer.on('disconnected', () => {
      window.setTimeout(() => {
        if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, 1000);
    });
  }

  protected sendRaw(m: GuestMsg | HostMsg): void {
    if (this.conn?.open) this.conn.send(JSON.stringify(m));
  }

  get connected(): boolean {
    return !!this.conn?.open;
  }

  /** Cierra la sala; avisa al otro antes de cortar. */
  close(): void {
    if (this.closed) return;
    this.sendRaw({ t: 'bye' });
    this.closed = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    const peer = this.peer;
    window.setTimeout(() => peer?.destroy(), 300);
  }
}

export interface HostCallbacks {
  /** La sala quedó abierta con ese código. */
  onOpen(code: string): void;
  /** Entró (o volvió) el invitado. */
  onGuest(name: string, token: string): void;
  onGuestAway(): void;
  onAction(a: Action): void;
  onReady(): void;
  onBye(): void;
  onFail(message: string): void;
}

/** El que crea la sala: corre el motor y le manda el estado al invitado. */
export class HostSession extends Session {
  code: string;
  guestToken: string | null;
  private resuming: boolean;
  private retries = 0;

  constructor(
    private cb: HostCallbacks,
    opts: { code?: string; guestToken?: string | null } = {},
  ) {
    super();
    this.code = opts.code ?? randomCode();
    this.resuming = !!opts.code;
    this.guestToken = opts.guestToken ?? null;
    void this.open();
  }

  private async open() {
    let peer: Peer;
    try {
      peer = await makePeer(peerId(this.code));
    } catch {
      this.cb.onFail('No se pudo cargar el juego en red');
      return;
    }
    if (this.closed) {
      peer.destroy();
      return;
    }
    this.peer = peer;
    this.keepAlive(peer);
    peer.on('open', () => {
      this.retries = 0;
      this.cb.onOpen(this.code);
    });
    peer.on('connection', (c) => this.accept(c));
    peer.on('error', (err) => {
      if (this.closed || peer !== this.peer) return;
      const type = String(err.type);
      if (type === 'unavailable-id' || (!peer.open && SERVER_ERRORS.has(type))) {
        peer.destroy();
        // Código ocupado: si es una sala nueva se elige otro; si se está retomando (se recargó la página),
        // el servidor tarda unos segundos en liberarlo.
        if (type === 'unavailable-id' && !this.resuming) this.code = randomCode();
        if (this.retries++ < 30) this.later(() => void this.open(), type === 'unavailable-id' && !this.resuming ? 0 : 3000);
        else this.cb.onFail('No se pudo abrir la sala. Fijate la conexión a internet.');
      } else if (type === 'browser-incompatible') {
        this.cb.onFail('Este navegador no permite jugar en red');
      }
    });
  }

  private accept(c: DataConnection) {
    c.on('data', (raw) => {
      const m = parseGuestMsg(raw);
      if (!m) return;
      if (m.t === 'hello') {
        if (m.v !== NET_VERSION) return this.reject(c, 'version');
        if (this.guestToken && this.guestToken !== m.token) return this.reject(c, 'full');
        const old = this.conn;
        this.conn = c;
        this.guestToken = m.token;
        if (old && old !== c) old.close();
        this.cb.onGuest(m.name, m.token);
        return;
      }
      if (c !== this.conn) return;
      if (m.t === 'action') this.cb.onAction(m.action);
      else if (m.t === 'ready') this.cb.onReady();
      else if (m.t === 'bye') this.cb.onBye();
    });
    c.on('close', () => {
      if (c !== this.conn) return;
      this.conn = null;
      if (!this.closed) this.cb.onGuestAway();
    });
    c.on('error', () => {});
  }

  private reject(c: DataConnection, reason: 'full' | 'version') {
    const msg: HostMsg = { t: 'reject', reason };
    const send = () => c.send(JSON.stringify(msg));
    if (c.open) send();
    else c.on('open', send);
    window.setTimeout(() => c.close(), 1000);
  }

  sendState(state: GameState, ready: Ready): void {
    this.sendRaw({ t: 'state', state, ready });
  }

  sendError(message: string): void {
    this.sendRaw({ t: 'error', message });
  }
}

export type GuestStatus = 'connecting' | 'connected' | 'reconnecting';

export interface GuestCallbacks {
  onState(state: GameState, ready: Ready): void;
  onStatus(status: GuestStatus): void;
  /** El anfitrión rechazó una jugada. */
  onError(message: string): void;
  /** No se puede seguir: la sala no existe, está llena o son versiones distintas. */
  onFail(message: string): void;
  onBye(): void;
}

/** El que entra con el código: manda sus jugadas y muestra lo que le manda el anfitrión. */
export class GuestSession extends Session {
  private everConnected: boolean;
  private attempts = 0;
  private openTimer = 0;

  constructor(
    private cb: GuestCallbacks,
    public readonly code: string,
    private name: string,
    public readonly token: string,
    /** true al retomar una partida (se recargó la página): si la sala no aparece, se sigue intentando. */
    resuming = false,
  ) {
    super();
    this.everConnected = resuming;
    void this.start();
  }

  private async start() {
    let peer: Peer;
    try {
      peer = await makePeer();
    } catch {
      this.cb.onFail('No se pudo cargar el juego en red');
      return;
    }
    if (this.closed) {
      peer.destroy();
      return;
    }
    this.peer = peer;
    this.keepAlive(peer);
    peer.on('open', () => this.connect());
    peer.on('error', (err) => {
      if (this.closed || peer !== this.peer) return;
      const type = String(err.type);
      if (type === 'peer-unavailable') {
        // La sala no está (todavía): la primera vez es un código equivocado; si ya estábamos jugando, se reintenta.
        if (!this.everConnected && this.attempts >= 2) this.cb.onFail(`No se encontró la sala ${this.code}. Fijate el código.`);
        else this.retry();
      } else if (!peer.open && SERVER_ERRORS.has(type)) {
        peer.destroy();
        this.peer = null;
        this.later(() => void this.start(), 3000);
      } else if (type === 'browser-incompatible') {
        this.cb.onFail('Este navegador no permite jugar en red');
      }
    });
  }

  private connect() {
    if (this.closed || !this.peer || this.peer.destroyed) return;
    if (this.peer.disconnected) {
      this.peer.reconnect();
      return; // al reconectar vuelve a llamar a 'open'
    }
    this.attempts++;
    const old = this.conn;
    const c = this.peer.connect(peerId(this.code), { reliable: true });
    this.conn = c;
    old?.close();
    clearTimeout(this.openTimer);
    // Si la conexión directa no se abre en un rato, se prueba de nuevo.
    this.openTimer = window.setTimeout(() => {
      if (c === this.conn && !c.open) this.retry();
    }, 12000);
    c.on('open', () => {
      clearTimeout(this.openTimer);
      c.send(JSON.stringify({ t: 'hello', v: NET_VERSION, name: this.name, token: this.token } satisfies GuestMsg));
    });
    c.on('data', (raw) => {
      if (c !== this.conn) return;
      const m = parseHostMsg(raw);
      if (!m) return;
      switch (m.t) {
        case 'state':
          if (!this.everConnected || this.attempts > 0) this.cb.onStatus('connected');
          this.everConnected = true;
          this.attempts = 0;
          this.cb.onState(m.state, m.ready);
          break;
        case 'error':
          this.cb.onError(m.message);
          break;
        case 'reject':
          this.closed = true;
          this.cb.onFail(
            m.reason === 'version'
              ? 'Los dos tienen que tener la misma versión del juego: recarguen la página.'
              : `La sala ${this.code} ya está completa.`,
          );
          break;
        case 'bye':
          this.closed = true;
          this.cb.onBye();
          break;
      }
    });
    c.on('close', () => {
      if (c !== this.conn || this.closed) return;
      this.conn = null;
      this.retry();
    });
    c.on('error', () => {});
  }

  private retry() {
    if (this.closed) return;
    if (this.everConnected) this.cb.onStatus('reconnecting');
    if (this.conn && !this.conn.open) {
      const c = this.conn;
      this.conn = null;
      c.close();
    }
    this.later(() => this.connect());
  }

  protected override wake(): void {
    if (!this.connected) this.later(() => this.connect(), 0);
  }

  sendAction(action: Action): boolean {
    if (!this.connected) return false;
    this.sendRaw({ t: 'action', action });
    return true;
  }

  sendReady(): boolean {
    if (!this.connected) return false;
    this.sendRaw({ t: 'ready' });
    return true;
  }
}
