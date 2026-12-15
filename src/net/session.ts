import type { DataConnection, Peer } from 'peerjs';
import type { TeamAction, TeamState } from '../engine/team';
import type { GameState } from '../engine/types';
import type { ReactionId } from '../reactions';
import {
  NET_VERSION,
  parseGuestMsg,
  parseHostMsg,
  peerId,
  randomCode,
  versionClash,
  type GuestMsg,
  type HostMsg,
  type LobbyInfo,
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

/** Avisos cuando la conexión tarda (se sigue intentando solo). */
export const HINT_SERVER = 'No hay conexión con el servidor del juego. Fijate tu internet: se sigue intentando solo.';
export const HINT_DIRECT =
  'No se puede conectar directo con el otro celular. Si alguno usa datos móviles, prueben los dos con wifi.';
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

  /** Avisa que se va (el anfitrión, a todos). */
  protected sayBye(): void {
    this.sendRaw({ t: 'bye' });
  }

  /** Cierra la sala; avisa al otro antes de cortar. */
  close(): void {
    if (this.closed) return;
    this.sayBye();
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
  /** Entró (o volvió) un invitado. Devuelve false si no hay lugar para él. */
  onGuest(name: string, token: string): boolean;
  onGuestAway(token: string): void;
  onAction(a: TeamAction, token: string): void;
  onReady(token: string): void;
  /** Reacción de un invitado o de uno que mira (sin validar el ritmo: eso lo hace useNet). */
  onReact?(r: ReactionId, token: string): void;
  /** Alguien quiere mirar: 'ok' lo deja entrar; si no, se lo rechaza. Sin este callback, no se puede mirar. */
  onWatcher?(name: string, token: string): 'ok' | 'nowatch' | 'full';
  /** Se fue (o se cortó) uno que miraba. */
  onWatcherLeft?(token: string): void;
  onBye(token: string): void;
  onFail(message: string): void;
  /** Aviso mientras la conexión tarda (null = ya está). */
  onHint?(hint: string | null): void;
  /** Alguien quiso entrar con otra versión del juego en red (se lo rechazó). */
  onVersionClash?(name: string, theirs: number): void;
}

/** El que crea la sala: corre el motor y le manda el estado a cada invitado. */
export class HostSession extends Session {
  code: string;
  /** Invitados que entraron alguna vez (pueden volver con el mismo token). */
  readonly tokens: Set<string>;
  private conns = new Map<string, DataConnection>();
  /** Los que miran (no cuentan como invitados ni ocupan lugar). */
  private watchConns = new Map<string, DataConnection>();
  private resuming: boolean;
  private retries = 0;

  constructor(
    private cb: HostCallbacks,
    opts: { code?: string; tokens?: string[]; maxGuests?: number } = {},
  ) {
    super();
    this.code = opts.code ?? randomCode();
    this.resuming = !!opts.code;
    this.tokens = new Set(opts.tokens ?? []);
    this.maxGuests = opts.maxGuests ?? 1;
    void this.open();
  }

  private maxGuests: number;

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
      this.cb.onHint?.(null);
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
        if (type !== 'unavailable-id' && this.retries >= 1) this.cb.onHint?.(HINT_SERVER);
        if (this.retries++ < 30) this.later(() => void this.open(), type === 'unavailable-id' && !this.resuming ? 0 : 3000);
        else this.cb.onFail('No se pudo abrir la sala. Fijate la conexión a internet.');
      } else if (type === 'browser-incompatible') {
        this.cb.onFail('Este navegador no permite jugar en red');
      }
    });
  }

  private accept(c: DataConnection) {
    let token: string | null = null;
    let watching = false;
    c.on('data', (raw) => {
      const m = parseGuestMsg(raw);
      if (!m) return;
      if (m.t === 'watch') {
        if (m.v !== NET_VERSION) return this.reject(c, 'version');
        const ok = this.cb.onWatcher?.(m.name, m.token) ?? 'nowatch';
        if (ok !== 'ok') return this.reject(c, ok === 'full' ? 'full' : 'nowatch');
        token = m.token;
        watching = true;
        const old = this.watchConns.get(m.token);
        this.watchConns.set(m.token, c);
        if (old && old !== c) old.close();
        return;
      }
      if (watching) {
        if (token === null || this.watchConns.get(token) !== c) return;
        if (m.t === 'react') this.cb.onReact?.(m.r, token);
        else if (m.t === 'bye') {
          this.watchConns.delete(token);
          this.cb.onWatcherLeft?.(token);
        }
        return;
      }
      if (m.t === 'hello') {
        if (m.v !== NET_VERSION) {
          this.cb.onVersionClash?.(m.name, m.v);
          return this.reject(c, 'version');
        }
        const known = this.tokens.has(m.token);
        if (!known && this.tokens.size >= this.maxGuests) return this.reject(c, 'full');
        if (!this.cb.onGuest(m.name, m.token)) return this.reject(c, 'full');
        this.tokens.add(m.token);
        token = m.token;
        const old = this.conns.get(m.token);
        this.conns.set(m.token, c);
        if (old && old !== c) old.close();
        return;
      }
      if (token === null || this.conns.get(token) !== c) return;
      if (m.t === 'action') this.cb.onAction(m.action, token);
      else if (m.t === 'ready') this.cb.onReady(token);
      else if (m.t === 'react') this.cb.onReact?.(m.r, token);
      else if (m.t === 'bye') {
        this.conns.delete(token);
        this.tokens.delete(token);
        this.cb.onBye(token);
      }
    });
    c.on('close', () => {
      if (token === null) return;
      if (watching) {
        if (this.watchConns.get(token) !== c) return;
        this.watchConns.delete(token);
        if (!this.closed) this.cb.onWatcherLeft?.(token);
        return;
      }
      if (this.conns.get(token) !== c) return;
      this.conns.delete(token);
      if (!this.closed) this.cb.onGuestAway(token);
    });
    c.on('error', () => {});
  }

  private reject(c: DataConnection, reason: 'full' | 'version' | 'nowatch') {
    const msg: HostMsg = reason === 'version' ? { t: 'reject', reason, v: NET_VERSION } : { t: 'reject', reason };
    const send = () => c.send(JSON.stringify(msg));
    if (c.open) send();
    else c.on('open', send);
    window.setTimeout(() => c.close(), 1000);
  }

  /** Saca a un invitado (o a uno que mira) de la sala, y le avisa. */
  forget(token: string): void {
    this.tokens.delete(token);
    const c = this.conns.get(token) ?? this.watchConns.get(token);
    this.conns.delete(token);
    this.watchConns.delete(token);
    if (c?.open) c.send(JSON.stringify({ t: 'bye' } satisfies HostMsg));
    window.setTimeout(() => c?.close(), 300);
  }

  isConnected(token: string): boolean {
    return !!this.conns.get(token)?.open;
  }

  private sendTo(token: string, m: HostMsg): void {
    const c = this.conns.get(token) ?? this.watchConns.get(token);
    if (c?.open) c.send(JSON.stringify(m));
  }

  protected override sayBye(): void {
    for (const c of [...this.conns.values(), ...this.watchConns.values()]) if (c.open) c.send(JSON.stringify({ t: 'bye' } satisfies HostMsg));
  }

  sendState(token: string, state: GameState | TeamState, ready: Ready, seat: number, away: number[] = [], watchers: string[] | null = null): void {
    this.sendTo(token, { t: 'state', state, ready, seat, away, watchers });
  }

  sendLobby(token: string, lobby: LobbyInfo): void {
    this.sendTo(token, { t: 'lobby', lobby });
  }

  sendError(token: string, message: string): void {
    this.sendTo(token, { t: 'error', message });
  }

  sendReact(token: string, seat: number, r: ReactionId): void {
    this.sendTo(token, { t: 'react', seat, r });
  }
}

export type GuestStatus = 'connecting' | 'connected' | 'reconnecting';

export interface GuestCallbacks {
  /** seat: tu lugar (en 1 contra 1, el jugador 2; -1 si mirás); away: lugares de personas desconectadas; watchers: quiénes miran (null = no se puede). */
  onState(state: GameState | TeamState, ready: Ready, seat: number, away: number[], watchers: string[] | null): void;
  onLobby(lobby: LobbyInfo): void;
  onStatus(status: GuestStatus): void;
  /** El anfitrión rechazó una jugada. */
  onError(message: string): void;
  /** No se puede seguir: la sala no existe, está llena o son versiones distintas. */
  onFail(message: string): void;
  onBye(): void;
  /** Aviso mientras la conexión tarda (null = ya está). */
  onHint?(hint: string | null): void;
  /** El que creó la sala tiene una versión más nueva del juego en red: hay que actualizar (antes de onFail). */
  onOutdated?(): void;
  /** Reacción de alguien de la sala. */
  onReact?(seat: number, r: ReactionId): void;
}

/** El que entra con el código: manda sus jugadas y muestra lo que le manda el anfitrión. */
export class GuestSession extends Session {
  private everConnected: boolean;
  private attempts = 0;
  private serverFails = 0;
  private openTimer = 0;

  constructor(
    private cb: GuestCallbacks,
    public readonly code: string,
    private name: string,
    public readonly token: string,
    /** true al retomar una partida (se recargó la página): si la sala no aparece, se sigue intentando. */
    resuming = false,
    /** Entra a mirar, no a jugar. */
    private watch = false,
  ) {
    super();
    this.everConnected = resuming;
    void this.start();
  }

  private watchTimer = 0;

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
    peer.on('open', () => {
      this.serverFails = 0;
      this.cb.onHint?.(null);
      this.connect();
    });
    peer.on('error', (err) => {
      if (this.closed || peer !== this.peer) return;
      const type = String(err.type);
      if (type === 'peer-unavailable') {
        // La sala no está (todavía): la primera vez es un código equivocado; si ya estábamos jugando, se reintenta.
        if (!this.everConnected && this.attempts >= 2) this.cb.onFail(`No se encontró la sala ${this.code}. Fijate el código.`);
        else this.retry();
      } else if (!peer.open && SERVER_ERRORS.has(type)) {
        if (++this.serverFails >= 2) this.cb.onHint?.(HINT_SERVER);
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
      if (c !== this.conn || c.open) return;
      // Sin TURN, con datos móviles muchas veces no hay forma de conectarse directo.
      this.cb.onHint?.(HINT_DIRECT);
      this.retry();
    }, 12000);
    c.on('open', () => {
      clearTimeout(this.openTimer);
      c.send(JSON.stringify({ t: this.watch ? 'watch' : 'hello', v: NET_VERSION, name: this.name, token: this.token } satisfies GuestMsg));
      // Una sala de una versión anterior no conoce "mirar" y no contesta nada.
      if (this.watch && !this.everConnected) {
        clearTimeout(this.watchTimer);
        this.watchTimer = window.setTimeout(() => {
          if (this.everConnected || this.closed) return;
          this.closed = true;
          this.cb.onFail('No se puede mirar esa partida (puede que la sala sea de una versión anterior del juego).');
        }, 10000);
      }
    });
    c.on('data', (raw) => {
      if (c !== this.conn) return;
      const m = parseHostMsg(raw);
      if (!m) return;
      switch (m.t) {
        case 'state':
          if (!this.everConnected || this.attempts > 0) {
            this.cb.onStatus('connected');
            this.cb.onHint?.(null);
          }
          this.everConnected = true;
          this.attempts = 0;
          this.cb.onState(m.state, m.ready, m.seat, m.away, m.watchers ?? null);
          break;
        case 'lobby':
          if (!this.everConnected || this.attempts > 0) {
            this.cb.onStatus('connected');
            this.cb.onHint?.(null);
          }
          this.everConnected = true;
          this.attempts = 0;
          this.cb.onLobby(m.lobby);
          break;
        case 'error':
          this.cb.onError(m.message);
          break;
        case 'react':
          this.cb.onReact?.(m.seat, m.r);
          break;
        case 'reject':
          this.closed = true;
          if (m.reason === 'version') {
            const clash = versionClash(m.v, 'guest');
            if (clash.newer) this.cb.onOutdated?.();
            this.cb.onFail(clash.text);
          } else if (m.reason === 'nowatch') this.cb.onFail('Esa partida no deja mirar.');
          else if (this.watch) this.cb.onFail('Ya hay 4 personas mirando esa partida.');
          else this.cb.onFail(`La sala ${this.code} ya está completa.`);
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

  sendAction(action: TeamAction): boolean {
    if (!this.connected) return false;
    this.sendRaw({ t: 'action', action });
    return true;
  }

  sendReady(): boolean {
    if (!this.connected) return false;
    this.sendRaw({ t: 'ready' });
    return true;
  }

  sendReact(r: ReactionId): boolean {
    if (!this.connected) return false;
    this.sendRaw({ t: 'react', r });
    return true;
  }
}
