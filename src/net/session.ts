import type { DataConnection, Peer } from 'peerjs';
import type { TeamAction, TeamState } from '../engine/team';
import type { GameState } from '../engine/types';
import type { ReactionId } from '../reactions';
import { iceConfig, loadIce } from './ice';
import { places, type Place } from './servers';
import { watchRoute } from './route';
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
 * Conexión directa entre los dispositivos (WebRTC) con PeerJS. El servidor de encuentro solo se usa para que se
 * encuentren (con el código de sala); las jugadas van directo de uno al otro, o por TURN si no se puede. Hay dos
 * servidores, el propio y el de respaldo (servers.ts): el que crea la sala se anota en los dos; el que entra busca en uno
 * y, si no está o no contesta, en el otro.
 */
async function makePeer(place: Place, code: string, id: string, token?: string): Promise<Peer> {
  const { Peer } = await import('peerjs');
  return new Peer(id, { ...place.options(code), debug: 0, config: iceConfig(), ...(token ? { token } : {}) });
}

/** Las próximas conexiones de este peer usan las credenciales de ahora (PeerJS lee la configuración al conectar). */
function freshIce(peer: Peer): void {
  if (peer.options) peer.options.config = iceConfig();
}

const RETRY_MS = 2500;
/** Cuánto se espera a que abra la conexión directa: la primera vez, y al volver a conectarse (ya anduvo una vez). */
const OPEN_MS = 12000;
const REOPEN_MS = 7000;
/** Conexión directa sin respuesta ("disconnected" de ICE) durante este tiempo = cortada. */
const ICE_GRACE_MS = 3000;
/** Volver al servidor de encuentro: 1, 2, 4, 8 s y después cada 10 s (al volver internet o la app, enseguida); con
 *  algo de azar, para que no vuelvan todos juntos si se cae el servidor. */
const serverDelay = (n: number, max: number) => Math.min(max, 1000 * 2 ** n) * (1 + Math.random() * 0.2);
const SERVER_MAX_MS = 10_000;
/** Lo mismo cuando no apura (ya hay partida, o la sala está abierta en el otro servidor). */
const CALM_MAX_MS = 60_000;
/** Oculta más que esto (iOS congela la página): la conexión con el servidor de encuentro puede estar muerta sin aviso. */
const LONG_HIDDEN_MS = 20_000;
/** Un peer nuevo que no recibe 'open' en este tiempo (red colgada) se reemplaza; si hay otro servidor para probar, antes. */
const START_MS = 15_000;
const START_HOP_MS = 6000;
/** Lo que el que entra espera, como mucho, las credenciales TURN. */
const ICE_WAIT_MS = 2500;
/** Cada cuánto el que creó la sala se fija si tiene que renovar las suyas (casi siempre no pide nada). */
const ICE_CHECK_MS = 5 * 60_000;
/** Al volver a buscar una sala que no aparece: seguido al principio y después más espaciado. */
const RETRY_SLOW_MS = 10_000;
const FAST_RETRIES = 40;
/** Después de unos 10 minutos (una pestaña olvidada), cada tanto; volver a la app o a internet lo despierta. */
const SLOW_RETRIES = 85;
const RETRY_IDLE_MS = 60_000;

/**
 * Token fijo de una sala ante el servidor de encuentro, también si se recarga la página (sessionStorage es de esta
 * pestaña). Con el mismo token el servidor deja volver a usar el código aunque todavía tenga anotada la conexión vieja
 * (después de un corte sin aviso, como el modo avión, la guarda hasta 90 s); con otro, lo da por ocupado.
 */
/** 16 bytes al azar en hexadecimal. */
const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Id del invitado ante el servidor de encuentro (el anfitrión no lo usa para nada: identifica por el token del hello). */
const guestPeerId = () => `truco-libre-g-${randomHex()}`;

function roomToken(code: string): string {
  const key = `trucardo/sala/${code}`;
  const fresh = randomHex;
  try {
    const known = sessionStorage.getItem(key);
    if (known) return known;
    const token = fresh();
    sessionStorage.setItem(key, token);
    return token;
  } catch {
    return fresh();
  }
}

/** Avisos cuando la conexión tarda (se sigue intentando solo). */
export const HINT_SERVER = 'No hay conexión con el servidor del juego. Fijate tu internet: se sigue intentando solo.';
export const HINT_DIRECT =
  'No se puede conectar directo con el otro celular. Si alguno usa datos móviles, prueben los dos con wifi.';
/** Errores de la conexión con el servidor de encuentro: se reintenta solo. */
const SERVER_ERRORS = new Set(['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected']);

abstract class Session {
  protected conn: DataConnection | null = null;
  protected closed = false;
  private timer = 0;
  private hiddenAt = 0;
  /** Los peers en uso, con sus reintentos. known: recibió 'open' alguna vez (se puede rehacer con el mismo id). */
  private links = new Map<Peer, { timer: number; tries: number; known: boolean }>();

  constructor() {
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onOnline);
  }

  /** Al volver a la pestaña (por ejemplo, después de bloquear el celular) se reconecta enseguida. */
  private onVisible = () => {
    if (this.closed) return;
    if (document.visibilityState !== 'visible') {
      if (!this.hiddenAt) this.hiddenAt = Date.now();
      return;
    }
    const long = this.hiddenAt > 0 && Date.now() - this.hiddenAt >= LONG_HIDDEN_MS;
    this.hiddenAt = 0;
    this.revive(long);
  };

  /** Volvió internet (por ejemplo, al sacar el modo avión): enseguida, sin esperar al próximo intento. */
  private onOnline = () => {
    if (!this.closed) this.revive();
  };

  /** stale: estuvo oculta un buen rato; la conexión con el servidor de encuentro se rehace aunque parezca andar (mismo id
   *  y token: el servidor la acepta igual; las conexiones directas no se tocan). */
  private revive(stale = false) {
    for (const [peer, link] of this.links) {
      if (stale && !peer.disconnected && link.known) peer.disconnect();
      if (peer.disconnected && !peer.destroyed) {
        clearTimeout(link.timer);
        link.tries = 0;
        peer.reconnect();
      }
    }
    this.wake();
  }

  /** ¿Puede esperar este servidor de encuentro? (hace falta poco: ver CALM_MAX_MS). */
  protected calm(_peer: Peer): boolean {
    return false;
  }

  /** Lo que hay que hacer al volver: lo redefine el invitado para reconectarse. */
  protected wake(): void {}

  protected cancelLater(): void {
    clearTimeout(this.timer);
  }

  protected later(fn: () => void, ms = RETRY_MS): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (!this.closed) fn();
    }, ms);
  }

  /**
   * Si se cae la conexión con el servidor de encuentro, se vuelve a conectar con el mismo id (y token): las conexiones
   * directas que sigan vivas no se tocan. Sin internet, cada vez más espaciado.
   */
  protected keepAlive(peer: Peer): void {
    const link = { timer: 0, tries: 0, known: false };
    this.links.set(peer, link);
    peer.on('disconnected', () => {
      clearTimeout(link.timer);
      if (!this.links.has(peer)) return;
      link.timer = window.setTimeout(() => {
        if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, serverDelay(link.tries++, this.calm(peer) ? CALM_MAX_MS : SERVER_MAX_MS));
    });
    peer.on('open', () => {
      link.tries = 0;
      link.known = true;
    });
    // El servidor anda (llegó alguien): el próximo corte empieza a reintentar de nuevo desde 1 s.
    peer.on('connection', () => {
      link.tries = 0;
    });
  }

  /** Suelta un peer que no se usa más. */
  protected drop(peer: Peer | null): void {
    if (!peer) return;
    clearTimeout(this.links.get(peer)?.timer);
    this.links.delete(peer);
    if (!peer.destroyed) peer.destroy();
  }

  /**
   * Una conexión directa que dejó de responder se da por cortada. Si el otro se queda sin internet (modo avión) o se le
   * cierra la app de golpe no llega ningún aviso, y WebRTC tarda 30 s o más en cerrarla (18/12/2026: la PC nunca se
   * enteró de que el iPhone se había ido). ICE pasa a "disconnected" a los pocos segundos; si no vuelve, se cierra
   * y sigue lo de siempre (el anfitrión lo marca ausente; el invitado se reconecta). No manda nada: anda con la 50.
   */
  protected watchIce(c: DataConnection): void {
    let timer = 0;
    c.on('iceStateChanged', (state) => {
      clearTimeout(timer);
      if (state === 'disconnected')
        timer = window.setTimeout(() => {
          if (c.open) c.close();
        }, ICE_GRACE_MS);
    });
    c.on('close', () => clearTimeout(timer));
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
    // El invitado se marca cerrado solo (rechazo, "chau") antes de que la app lo cierre: igual hay que soltar el peer,
    // si no sigue anotado en el servidor de encuentro mandando latidos hasta recargar la página.
    const first = !this.closed;
    if (first) this.sayBye();
    this.closed = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onOnline);
    const peers = [...this.links.keys()];
    if (peers.length) window.setTimeout(() => peers.forEach((p) => this.drop(p)), first ? 300 : 0);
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

/** La sala anotada en un servidor de encuentro. */
interface Door {
  place: Place;
  peer: Peer | null;
  retries: number;
  /** Ese servidor ya aceptó a este peer alguna vez: de ahí en más vuelve solo (keepAlive). */
  opened: boolean;
  /** Se cansó (sigue probando, espaciado); si les pasa a todos, la sala no abre. */
  dead: boolean;
  timer: number;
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
  /** Ya abrió con este código: no se cambia más (el invitado lo busca con ese). */
  private opened = false;
  /** Dónde está anotada la sala: primero el servidor propio; el de respaldo se suma cuando ese abre (o si falla). */
  private doors: Door[] = [];
  private readonly places = places();
  private backupTimer = 0;
  private iceTimer = 0;
  /** El token de la sala (también en sessionStorage; acá por si sessionStorage no anda). */
  private secret: { code: string; token: string } | null = null;

  constructor(
    private cb: HostCallbacks,
    opts: { code?: string; tokens?: string[]; maxGuests?: number } = {},
  ) {
    super();
    this.code = opts.code ?? randomCode();
    this.resuming = !!opts.code;
    this.tokens = new Set(opts.tokens ?? []);
    this.maxGuests = opts.maxGuests ?? 1;
    this.openRoom();
    void this.renewIce();
    this.iceTimer = window.setInterval(() => void this.renewIce(), ICE_CHECK_MS);
  }

  private maxGuests: number;

  private async renewIce() {
    await loadIce();
    for (const d of this.doors) if (d.peer) freshIce(d.peer);
  }

  protected override wake(): void {
    void this.renewIce();
    for (const d of this.doors) {
      if (d.peer || !d.timer) continue;
      clearTimeout(d.timer);
      d.retries = 0;
      d.dead = false;
      void this.open(d);
    }
  }

  protected override calm(peer: Peer): boolean {
    // La del respaldo apura siempre: es la única por la que entran las versiones anteriores a la 0.3.0.
    return this.doors.some((d) => d.peer !== peer && d.peer?.open) && this.doors.some((d) => d.peer === peer && d.place.kind === 'propio');
  }

  /** Se anota con el código de ahora (de cero: si estaba anotada con otro, lo suelta). */
  private openRoom() {
    for (const d of this.doors) {
      clearTimeout(d.timer);
      this.drop(d.peer);
    }
    this.doors = [];
    clearTimeout(this.backupTimer);
    this.addDoor();
    // El propio tarda: que la sala abra igual con el de respaldo.
    if (this.places.length > 1) this.backupTimer = window.setTimeout(() => this.addBackup(), START_HOP_MS);
  }

  private addDoor() {
    const door: Door = { place: this.places[this.doors.length], peer: null, retries: 0, opened: false, dead: false, timer: 0 };
    this.doors.push(door);
    void this.open(door);
  }

  private addBackup() {
    clearTimeout(this.backupTimer);
    if (!this.closed && this.doors.length === 1 && this.places.length > 1) this.addDoor();
  }

  private async open(door: Door) {
    door.timer = 0;
    let peer: Peer;
    const code = this.code;
    try {
      if (this.secret?.code !== code) this.secret = { code, token: roomToken(code) };
      peer = await makePeer(door.place, code, peerId(code), this.secret.token);
    } catch {
      if (!this.closed) this.cb.onFail('No se pudo cargar el juego en red');
      return;
    }
    // Se cerró la sala o cambió el código mientras cargaba.
    if (this.closed || !this.doors.includes(door)) {
      peer.destroy();
      return;
    }
    door.peer = peer;
    this.keepAlive(peer);
    peer.on('open', () => {
      if (peer !== door.peer) return;
      door.retries = 0;
      door.opened = true;
      door.dead = false;
      this.cb.onHint?.(null);
      if (!this.opened) {
        this.opened = true;
        this.cb.onOpen(this.code);
      }
      this.addBackup();
    });
    peer.on('connection', (c) => {
      watchRoute(c, door.place.kind);
      this.accept(c);
    });
    peer.on('error', (err) => {
      if (this.closed || peer !== door.peer) return;
      const type = String(err.type);
      // Ya abierta y sin internet un rato: keepAlive vuelve con el mismo peer (mismo código y token). Antes se armaba
      // otro con otro token, el servidor daba el código por ocupado y la sala se mudaba a otro código: el invitado no
      // la encontraba más (18/12/2026, modo avión en el iPhone que había creado la sala).
      if (door.opened && !peer.destroyed && SERVER_ERRORS.has(type)) return;
      if (type === 'unavailable-id' || (!peer.open && SERVER_ERRORS.has(type))) {
        door.peer = null;
        door.opened = false;
        this.drop(peer);
        // Código ocupado: si es una sala nueva se elige otro; si se está retomando (se recargó la página) o ya
        // abrió alguna vez, el servidor tarda unos segundos en liberarlo.
        if (type === 'unavailable-id' && !this.resuming && !this.opened) {
          this.code = randomCode();
          door.timer = window.setTimeout(() => !this.closed && this.openRoom(), 0);
          return;
        }
        this.addBackup();
        const up = this.doors.some((d) => d.peer?.open);
        if (!up && this.doors.length === this.places.length && door.retries >= 1) this.cb.onHint?.(HINT_SERVER);
        // Con el código fijo, hasta que el servidor suelte la registración vieja (90 s) y un poco más. Si la sala ya
        // está abierta en el otro servidor, sin apuro.
        const tired = !up && door.retries >= (this.opened || this.resuming ? 60 : 30);
        const wait = up ? (door.retries < 4 || door.place.kind === 'respaldo' ? 15_000 : CALM_MAX_MS) : tired ? CALM_MAX_MS : 3000;
        door.retries++;
        if (tired) door.dead = true;
        if (this.doors.every((d) => d.dead)) return this.cb.onFail('No se pudo abrir la sala. Fijate la conexión a internet.');
        door.timer = window.setTimeout(() => !this.closed && void this.open(door), wait);
      } else if (type === 'browser-incompatible') {
        this.cb.onFail('Este navegador no permite jugar en red');
      }
    });
  }

  private accept(c: DataConnection) {
    this.watchIce(c);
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

  /** Al cerrar la sala, su token ya no hace falta (queda solo si se recarga la página en medio de la partida). */
  override close(): void {
    super.close();
    clearTimeout(this.backupTimer);
    clearInterval(this.iceTimer);
    for (const d of this.doors) clearTimeout(d.timer);
    try {
      sessionStorage.removeItem(`trucardo/sala/${this.code}`);
    } catch {
      // sin sessionStorage
    }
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
  private peer: Peer | null = null;
  private readonly places = places();
  /** En qué servidor de encuentro busca la sala (índice de places). */
  private at = 0;
  /** Cuántas veces contestó cada servidor que la sala no está. */
  private misses = this.places.map(() => 0);
  /** La sala está en alguno: se la buscó y el servidor no dijo que falta (lo que no abre es la conexión directa). */
  private there = false;
  /** Intentos seguidos sin encontrarla (después de un rato, más espaciados). */
  private lost = 0;
  private attempts = 0;
  private serverFails = 0;
  private hint: string | null = null;
  private openTimer = 0;
  private startTimer = 0;
  /** El peer está anotado en el servidor de encuentro (llegó 'open' y no se cortó). */
  private ready = false;
  /** Hay un peer en camino (o esperando para empezar): no se arma otro. */
  private starting = false;
  /** Sube con cada renew: un start() que quedó en camino de antes no deja su peer. */
  private gen = 0;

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
    const gen = this.gen;
    this.starting = true;
    this.ready = false;
    const place = this.places[this.at];
    // Las credenciales TURN se piden mientras carga; si tardan, se sigue con lo que haya.
    await Promise.race([loadIce(), new Promise<void>((ok) => window.setTimeout(ok, ICE_WAIT_MS))]);
    if (this.closed || gen !== this.gen) return;
    let peer: Peer;
    try {
      // Con id propio (no lo pide al servidor): el peer se anota al toque y, si se lo reemplaza antes de abrir, no
      // queda un pedido de id en el aire que después abra una conexión sin dueño.
      peer = await makePeer(place, this.code, guestPeerId());
    } catch {
      this.starting = false;
      this.cb.onFail('No se pudo cargar el juego en red');
      return;
    }
    if (this.closed || gen !== this.gen) {
      peer.destroy();
      return;
    }
    this.peer = peer;
    this.keepAlive(peer);
    // Si no llega ni 'open' ni un error (red colgada, wifi sin internet), se prueba con otro.
    clearTimeout(this.startTimer);
    this.startTimer = window.setTimeout(() => {
      if (this.closed || peer !== this.peer || this.ready) return;
      this.serverFailed(true);
    }, this.places.length > 1 ? START_HOP_MS : START_MS);
    peer.on('open', () => {
      if (peer !== this.peer) return;
      clearTimeout(this.startTimer);
      this.starting = false;
      this.ready = true;
      if (this.hint === HINT_SERVER) this.setHint(null);
      // Si volvió el servidor con la partida andando, la conexión directa sigue: no se rehace.
      if (!this.connected) this.connect();
    });
    peer.on('disconnected', () => {
      if (peer === this.peer) this.ready = false;
    });
    peer.on('error', (err) => {
      if (this.closed || peer !== this.peer) return;
      const type = String(err.type);
      if (type === 'peer-unavailable') {
        // La sala no está (todavía): la primera vez es un código equivocado; si ya estábamos jugando, se reintenta.
        this.roomMissing();
      } else if (SERVER_ERRORS.has(type)) {
        // Con la partida andando solo se cortó el servidor de encuentro: la conexión directa sigue y keepAlive vuelve.
        if (this.connected) return;
        this.serverFailed();
      } else if (type === 'browser-incompatible') {
        this.cb.onFail('Este navegador no permite jugar en red');
      }
    });
  }

  private setHint(hint: string | null) {
    this.hint = hint;
    this.cb.onHint?.(hint);
  }

  protected override calm(): boolean {
    return this.connected;
  }

  /** Pasa a buscar en el otro servidor de encuentro (si no hay otro, en el mismo). */
  private hop(ms = 0) {
    this.at = (this.at + 1) % this.places.length;
    this.renew(ms);
  }

  /** El servidor de encuentro no contesta: enseguida al otro; si tampoco, 3, 6, 12 y después cada 15 s (salvo
   *  que ya se haya esperado una respuesta que no llegó). */
  private serverFailed(waited = false) {
    const n = ++this.serverFails;
    const others = this.places.length - 1;
    if (n >= 2) this.setHint(HINT_SERVER);
    this.hop(waited || n <= others ? 0 : Math.min(15_000, 3000 * 2 ** (n - others - 1)));
  }

  /**
   * El servidor contestó que la sala no está. Entrando por primera vez se mira en los dos y una vez más en el primero:
   * si no, es un código equivocado (si el otro no llegó a contestar, unas vueltas más: las salas de versiones anteriores
   * están solo en el de respaldo). Con la sala encontrada, que falte en uno no dice nada del código. Si ya estábamos jugando se insiste (el otro puede estar volviendo de un corte), y
   * cada tanto se mira en el otro servidor, por si el que creó la sala perdió este.
   */
  private roomMissing() {
    this.serverFails = 0;
    const n = ++this.misses[this.at];
    if (!this.everConnected && !this.there && n >= 2) {
      if (this.misses.every((m) => m > 0)) return this.cb.onFail(`No se encontró la sala ${this.code}. Fijate el código.`);
      if (n >= 4) return this.cb.onFail(`No se pudo buscar bien la sala ${this.code}. Fijate el código y probá de nuevo.`);
    }
    if (this.places.length === 1 || (this.everConnected && n % 3 !== 0)) return this.retry();
    this.hop(!this.everConnected && this.at === 0 && n === 1 ? 0 : this.retryDelay());
    if (this.everConnected) this.cb.onStatus('reconnecting');
  }

  private retryDelay(): number {
    const n = this.lost++;
    return (n < FAST_RETRIES ? RETRY_MS : n < SLOW_RETRIES ? RETRY_SLOW_MS : RETRY_IDLE_MS) + Math.random() * 1000;
  }

  /**
   * Otro peer desde cero (otro id): el servidor de encuentro siempre contesta 'open' a uno nuevo y de ahí se conecta.
   * Volver con el viejo no sirve para esto: si el servidor todavía lo tenía anotado, no avisa nada.
   */
  private renew(ms = 0) {
    this.gen++;
    const old = this.peer;
    this.peer = null;
    this.ready = false;
    this.starting = true;
    this.drop(old);
    this.cancelLater();
    // El vencimiento de la conexión del peer que se suelta haría otro salto (el de respaldo tarda ~5 s en decir que la
    // sala no está): quedaba siempre en el mismo servidor.
    clearTimeout(this.openTimer);
    clearTimeout(this.startTimer);
    this.startTimer = window.setTimeout(() => {
      if (!this.closed) void this.start();
    }, ms);
  }

  private connect() {
    // Un reintento que estaba en camino no arma otra conexión encima (cerraría la que acaba de abrir).
    this.cancelLater();
    if (this.closed || this.connected) return;
    // Sin lugar en el servidor de encuentro (se cortó internet): uno nuevo, sin esperar a que vuelva el viejo.
    if (!this.peer || this.peer.destroyed || !this.ready) {
      if (!this.starting) this.renew();
      return;
    }
    this.attempts++;
    const old = this.conn;
    void loadIce();
    freshIce(this.peer);
    const c = this.peer.connect(peerId(this.code), { reliable: true });
    this.conn = c;
    old?.close();
    clearTimeout(this.openTimer);
    this.watchIce(c);
    watchRoute(c, this.places[this.at].kind);
    // Si la conexión directa no se abre en un rato, se prueba de nuevo (al volver, más seguido: el otro puede estar
    // volviendo de un corte y el pedido anterior se perdió).
    this.openTimer = window.setTimeout(() => {
      if (this.closed || c !== this.conn || c.open) return;
      this.there = true;
      // Sin TURN, con datos móviles muchas veces no hay forma de conectarse directo (también si alguno pasó de wifi a
      // datos en medio de la partida: después de ~1 min de intentos, para no confundirlo con el otro sin internet).
      if (!this.everConnected || this.attempts >= 6) this.setHint(HINT_DIRECT);
      // Este servidor puede tener anotado al otro de antes de un corte: cada tanto se busca en el otro.
      if (this.places.length > 1 && this.attempts % 3 === 0) {
        if (this.everConnected) this.cb.onStatus('reconnecting');
        this.hop(this.retryDelay());
      } else this.retry();
    }, this.everConnected ? REOPEN_MS : OPEN_MS);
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
            this.setHint(null);
          }
          this.connectedOk();
          this.cb.onState(m.state, m.ready, m.seat, m.away, m.watchers ?? null);
          break;
        case 'lobby':
          if (!this.everConnected || this.attempts > 0) {
            this.cb.onStatus('connected');
            this.setHint(null);
          }
          this.connectedOk();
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

  /** Llegó algo del que creó la sala: está adentro. */
  private connectedOk() {
    this.everConnected = true;
    this.attempts = 0;
    this.lost = 0;
    this.serverFails = 0;
    this.misses.fill(0);
  }

  private retry() {
    if (this.closed) return;
    if (this.everConnected) this.cb.onStatus('reconnecting');
    if (this.conn && !this.conn.open) {
      const c = this.conn;
      this.conn = null;
      c.close();
    }
    this.later(() => this.connect(), this.retryDelay());
  }

  protected override wake(): void {
    if (this.connected) return;
    this.lost = 0;
    // Esperando para armar otro peer (sin internet): ya, sin esperar el resto.
    if (this.starting && !this.peer) this.renew();
    else this.later(() => this.connect(), 0);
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
