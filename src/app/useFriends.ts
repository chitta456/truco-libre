import { useEffect, useRef, useState } from 'react';
import { ACCOUNTS_URL } from '../account/config';
import { idToken } from '../account/auth';
import { createFriendsApi } from '../account/friendsApi';
import type { GameConfig } from '../engine';
import { CHALLENGE_TTL_MS, cleanName, parseFriendCode, type ChallengeRules, type Friend, type FriendsState, type IncomingChallenge, type Person } from '../friends';
import type { NetApi } from './useNet';
import type { Match } from './useMatch';

const api = createFriendsApi(ACCOUNTS_URL, idToken);

/** WebSocket de avisos (server/src/buzon.ts): el token va como segundo subprotocolo. */
const NOTICES_URL = ACCOUNTS_URL ? `${ACCOUNTS_URL.replace(/^http/, 'ws')}/amigos/avisos` : '';
const NOTICE_PROTOCOL = 'trucardo';
/** El "ping" que mantiene viva la conexión (lo contesta Cloudflare sin despertar al buzón; sin ping en 90 s, se corta). */
const PING_MS = 30_000;
/** Sin "pong" en este tiempo, la conexión está muerta aunque el navegador no se haya enterado (cambio de wifi a datos). */
const PONG_WAIT_MS = 10_000;
/**
 * Reintentos si el WebSocket se corta (el último se repite: no se deja de intentar). A cada uno se le suma un tanto al
 * azar, para que miles de celulares no vuelvan todos en el mismo segundo (por ejemplo, al subir un Worker nuevo).
 */
const RETRY_MS = [1_000, 3_000, 10_000, 30_000, 60_000, 120_000];
/** Recién con la conexión estable este tiempo se vuelve a empezar la lista (si se abre y se corta enseguida, no). */
const STABLE_MS = 60_000;
/** Con la app oculta se espera esto antes de cerrar (ir un momento a WhatsApp no reconecta). */
const HIDDEN_CLOSE_MS = 30_000;
/**
 * Con avisos (fase A de ESCALA.md, 17/12/2026) los retos y pedidos llegan solos: se pregunta cada 60 s solo con la
 * lista de amigos a la vista (quién está conectado) y, si no, cada 5 min por las dudas.
 */
const EVERY_PUSH_VIEW_MS = 60_000;
const EVERY_PUSH_MS = 5 * 60_000;
/** Esperando que acepten un reto, con avisos: el "aceptó" llega solo; esto es para enterarse si se venció (2 min). */
const EVERY_PUSH_WAITING_MS = 20_000;

/** Sin avisos (servidor viejo o WebSocket cortado): cada cuánto se pregunta, en el inicio, jugando y esperando un reto. */
const EVERY_MS = 15_000;
const EVERY_PLAYING_MS = 60_000;
const EVERY_WAITING_MS = 3_000;
/**
 * En el inicio con algún amigo conectado y libre (te puede retar): más seguido, para que el reto llegue en pocos
 * segundos. Con 15 s tardaba de 10 a 20 (Adriano 17/12/2026). Retar solo se puede a un amigo conectado, y el que reta
 * figura conectado: así que el que recibe ya está preguntando seguido cuando llega el reto.
 */
const EVERY_READY_MS = 4_000;

/** Algún amigo conectado y sin jugar. */
function someoneFree(s: FriendsState | null): boolean {
  return !!s?.friends.some((x) => x.online && !x.playing);
}

/**
 * off: sin cuenta (o sin servidor); name: falta un nombre que sirva; loading; ok; offline: sin internet o el servidor
 * no anda (se reintenta solo).
 */
export type FriendsStatus = 'off' | 'name' | 'loading' | 'ok' | 'offline';

/**
 * Amigos y retos (pedido de Adriano 14/12/2026). Mientras la app está abierta y hay cuenta, pregunta el estado cada
 * 15 s (eso también te marca "conectado"). Retar = abrir una sala y mandarle el código al amigo por el servidor; si
 * acepta, entra a la sala como con un código. Al terminar cada partida de un reto, las dos puntas anotan quién ganó.
 */
export function useFriends(opts: {
  signedIn: boolean;
  name: string;
  m: Match;
  netApi: NetApi;
  /** false si esta versión ya no sirve para jugar en red (muestra el cartel de actualizar). */
  canGoOnline: () => boolean;
  setError: (msg: string | null) => void;
  /** Código del link ?amigo= con el que se abrió la app. */
  link: string | null;
}) {
  const { signedIn, m, netApi, setError } = opts;
  const available = !!ACCOUNTS_URL;
  const name = cleanName(opts.name);
  const active = available && signedIn && !!name;

  const [state, setState] = useState<FriendsState | null>(null);
  const [status, setStatus] = useState<FriendsStatus>('off');
  const [busy, setBusy] = useState(false);
  /** Código para agregar que vino en un link. */
  const [link, setLink] = useState<string | null>(opts.link);
  /** Retos que ya contestaste (no se vuelven a mostrar mientras el servidor se entera). */
  const [answered, setAnswered] = useState<string[]>([]);
  /** Retos cuyo cartel cerraste (siguen pendientes: en la lista de amigos dice "Aceptar" hasta que se vencen). */
  const [later, setLater] = useState<string[]>([]);

  const net = m.net;
  const inGame = !!m.game || !!m.team;
  const reto = net && (net.role === 'host' || net.role === 'guest') ? net.reto : undefined;
  /** Retaste a alguien y todavía no entró. */
  const waiting = net?.role === 'host' && !!net.reto && !m.game;

  /** La sala que tus amigos pueden mirar: tu partida en red, si deja mirar. */
  const watchCode = net && net.role !== 'watch' && inGame && net.code && netApi.watchers !== null ? net.code : null;

  /** WebSocket de avisos abierto. */
  const [pushOn, setPushOn] = useState(false);
  /** Cuántas listas de amigos hay a la vista (FriendsPanel). */
  const viewers = useRef(0);
  /** Preguntar ya y volver a contar el tiempo (lo arma el efecto de abajo). */
  const kick = useRef<(force?: boolean) => void>(() => {});
  const lastAsk = useRef(0);
  /** Hay avisos (o se están conectando): volver a la app no pregunta, lo hace el WebSocket al abrir. */
  const pushWanted = useRef(false);
  /** Número del último pedido de estado y del último aplicado (una respuesta vieja no pisa una nueva). */
  const asked = useRef(0);
  const applied = useRef(0);
  /** Cuándo se vio cada reto que te llegó (se esconde solo a los 2 min, aunque no se vuelva a preguntar). */
  const seenAt = useRef(new Map<string, number>());
  const [, setClock] = useState(0);
  /** Pedidos de estado fallidos seguidos (servidor caído o saturado): se pregunta cada vez menos. */
  const failures = useRef(0);

  const live = useRef({ name, inGame, waiting, watchCode, free: someoneFree(state), pushOn });
  live.current = { name, inGame, waiting, watchCode, free: someoneFree(state), pushOn };

  async function refresh(): Promise<FriendsState | null> {
    const n = live.current.name;
    if (!n) return null;
    lastAsk.current = Date.now();
    const seq = ++asked.current;
    const r = await api.state(n, live.current.inGame, live.current.watchCode);
    if (seq < applied.current) return null;
    applied.current = seq;
    failures.current = r.ok || r.status === 400 || r.status === 401 ? 0 : failures.current + 1;
    if (r.ok) {
      const t = Date.now();
      for (const c of r.data.challenges) if (!seenAt.current.has(c.id)) seenAt.current.set(c.id, t);
      setState(r.data);
      setStatus('ok');
      return r.data;
    }
    if (r.status === 400 && r.error === 'nombre') setStatus('name');
    else if (r.status === 401) setStatus('off');
    else setStatus('offline');
    return null;
  }

  // Preguntar mientras la app está a la vista.
  useEffect(() => {
    if (!active) {
      setStatus(available && signedIn ? 'name' : 'off');
      if (!signedIn) setState(null);
      return;
    }
    setStatus((s) => (s === 'ok' ? s : 'loading'));
    let gen = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const delay = (fresh: FriendsState | null) => Math.max(normal(fresh), failures.current ? Math.min(60_000, 5_000 * 2 ** (failures.current - 1)) : 0);
    const normal = (fresh: FriendsState | null) => {
      const { inGame, waiting, pushOn: push } = live.current;
      if (push) return waiting ? EVERY_PUSH_WAITING_MS : viewers.current > 0 && !inGame ? EVERY_PUSH_VIEW_MS : EVERY_PUSH_MS;
      const free = fresh ? someoneFree(fresh) : live.current.free;
      return waiting ? EVERY_WAITING_MS : inGame ? EVERY_PLAYING_MS : free ? EVERY_READY_MS : EVERY_MS;
    };
    // force: un aviso del servidor (siempre pregunta); si no, no repite si recién preguntó (al volver a la app se
    // juntan el regreso y el WebSocket que se reabre).
    const loop = async (g: number, force = true) => {
      if (g !== gen) return;
      const ask = document.visibilityState === 'visible' && (force || Date.now() - lastAsk.current > 2_000);
      const fresh = ask ? await refresh() : null;
      if (g !== gen) return;
      timer = setTimeout(() => void loop(g), delay(fresh));
    };
    const now = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      void loop(++gen, force);
    };
    kick.current = now;
    void loop(gen);
    // Al volver a la app con avisos pregunta el WebSocket (al reabrirse o si llegó algo mientras estaba oculta).
    const onShow = () => {
      if (!pushWanted.current) now();
    };
    const onOnline = () => now();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onOnline);
    return () => {
      gen = -1;
      clearTimeout(timer);
      kick.current = () => {};
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, name, waiting, inGame, watchCode]);

  // Avisos: con la app a la vista y un servidor que los tiene, un WebSocket con el buzón del jugador. Cada aviso
  // ({"t":"amigos"}) = preguntar el estado. Con la app oculta se cierra a los 30 s (los retos son con la app abierta).
  const push = !!state?.push && !!NOTICES_URL;
  useEffect(() => {
    if (!active || !push || typeof WebSocket === 'undefined') return;
    pushWanted.current = true;
    let closed = false;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;
    let stable: ReturnType<typeof setTimeout> | undefined;
    let hide: ReturnType<typeof setTimeout> | undefined;
    let slow: ReturnType<typeof setTimeout> | undefined;
    /** El pedido de estado después de un corte (con demora al azar). */
    let late: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    /** Llegó un aviso con la app oculta: se pregunta al volver. */
    let missed = false;
    const visible = () => document.visibilityState === 'visible';
    const schedule = () => {
      clearTimeout(retry);
      if (closed) return;
      const first = tries === 0;
      const base = RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)];
      // El primer reintento, repartido entre 1 y 15 s: si se reinician todos los buzones a la vez (Worker nuevo), no
      // vuelven todos juntos (revisión aparte de la 0.2.0, 22/12/2026).
      retry = setTimeout(() => void connect(), base + Math.random() * (first ? 14_000 : Math.min(base, 10_000)));
    };
    const stopTimers = () => {
      clearInterval(ping);
      clearTimeout(pong);
      clearTimeout(stable);
    };
    /** Se cortó (o se la da por muerta): sin avisos, pregunta como antes mientras reintenta. */
    const dropped = (sock: WebSocket) => {
      if (ws !== sock) return;
      ws = null;
      stopTimers();
      sock.onopen = sock.onmessage = sock.onclose = null;
      try {
        sock.close();
      } catch {
        // ya estaba cerrada
      }
      setPushOn(false);
      live.current.pushOn = false;
      // Preguntar el estado, pero no todos en el mismo segundo si se cortaron todos juntos (0–10 s al azar).
      clearTimeout(late);
      late = setTimeout(() => kick.current(), Math.random() * 10_000);
      if (visible()) schedule();
    };
    const sendPing = (sock: WebSocket) => {
      if (sock.readyState !== WebSocket.OPEN) return;
      sock.send('ping');
      clearTimeout(pong);
      pong = setTimeout(() => dropped(sock), PONG_WAIT_MS);
    };
    const connect = async () => {
      if (closed || ws || !visible()) return;
      const token = await idToken().catch(() => null);
      if (closed || ws || !visible()) return;
      if (!token) return schedule();
      let sock: WebSocket;
      try {
        sock = new WebSocket(NOTICES_URL, [NOTICE_PROTOCOL, token]);
      } catch {
        return schedule();
      }
      ws = sock;
      sock.onopen = () => {
        stopTimers();
        ping = setInterval(() => sendPing(sock), PING_MS);
        stable = setTimeout(() => (tries = 0), STABLE_MS);
        missed = false;
        setPushOn(true);
        live.current.pushOn = true;
        // Lo que pasó mientras no había conexión (ya no hace falta el pedido demorado del corte).
        clearTimeout(late);
        kick.current(true);
      };
      sock.onmessage = (e) => {
        if (e.data === 'pong') return clearTimeout(pong);
        if (typeof e.data !== 'string' || !e.data.startsWith('{')) return;
        if (visible()) kick.current(true);
        else missed = true;
      };
      sock.onclose = () => dropped(sock);
    };
    /** Cierra la conexión a propósito (sin contar como corte: no reintenta ni pregunta). */
    const shut = (reason: string) => {
      const sock = ws;
      if (!sock) return;
      ws = null;
      stopTimers();
      sock.onopen = sock.onmessage = sock.onclose = null;
      sock.close(1000, reason);
      setPushOn(false);
      live.current.pushOn = false;
    };
    /** Cuándo se ocultó la app (0 = a la vista). */
    let hiddenAt = 0;
    const onVisibility = () => {
      if (visible()) {
        clearTimeout(hide);
        // Con la pantalla apagada iOS congela los temporizadores: el cierre de los 30 s no corre y la conexión puede
        // estar muerta sin que nadie lo sepa (el buzón la da por viva hasta 90 s y un aviso se pierde; el ping lo
        // descubre recién a los 10 s). Si estuvo oculta ese tiempo, se abre otra, como si el cierre hubiera corrido.
        if (ws && hiddenAt && Date.now() - hiddenAt >= HIDDEN_CLOSE_MS) shut('oculta');
        hiddenAt = 0;
        if (ws) {
          if (missed) kick.current(true);
          missed = false;
          sendPing(ws);
        } else {
          tries = 0;
          void connect();
          // Si no abre enseguida (token o conexión colgados), pregunta igual: al volver no se pregunta por avisos.
          clearTimeout(slow);
          slow = setTimeout(() => {
            if (!ws || ws.readyState !== WebSocket.OPEN) kick.current();
          }, 5_000);
        }
      } else {
        if (!hiddenAt) hiddenAt = Date.now();
        clearTimeout(retry);
        clearTimeout(hide);
        clearTimeout(slow);
        hide = setTimeout(() => shut('oculta'), HIDDEN_CLOSE_MS);
      }
    };
    // Volvió internet: la conexión vieja puede estar muerta (el ping lo descubre) o hay que abrir una.
    const onOnline = () => {
      if (ws) sendPing(ws);
      else {
        tries = 0;
        void connect();
      }
    };
    void connect();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      closed = true;
      pushWanted.current = false;
      clearTimeout(retry);
      clearTimeout(hide);
      clearTimeout(slow);
      clearTimeout(late);
      stopTimers();
      const sock = ws;
      ws = null;
      if (sock) {
        sock.onopen = sock.onmessage = sock.onclose = null;
        sock.close(1000, 'chau');
      }
      setPushOn(false);
      live.current.pushOn = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [active, push]);

  /** La lista de amigos está a la vista: pregunta ya y, con avisos, cada 60 s (para ver quién está conectado). */
  function viewing(): () => void {
    viewers.current++;
    kick.current();
    return () => {
      viewers.current--;
    };
  }

  // El que reta: cuando la sala ya tiene código, se lo manda al amigo.
  const sending = useRef<string | null>(null);
  useEffect(() => {
    if (!net || net.role !== 'host' || !net.reto || net.reto.id !== null || !net.code) return;
    if (sending.current === net.code) return;
    sending.current = net.code;
    const rules: ChallengeRules = { points: net.config.target === 30 ? 30 : 15, flor: !!net.config.flor };
    const friend = net.reto.name;
    void api.challenge(net.reto.code, net.code, rules).then((r) => {
      // (Si fue porque el amigo ya te retó, 409: al cerrarse la sala se pregunta el estado y aparece su cartel.)
      if (!r.ok) return netApi.leave(r.message ?? `No se pudo mandar el reto a ${friend}. Probá de nuevo.`);
      m.updateNet((x) => (x.role === 'host' && x.reto && x.code === net.code ? { ...x, reto: { ...x.reto, id: r.data.id } } : x));
      void refresh();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net]);

  // Esperando: si el amigo no acepta (o no contesta), se cierra la sala.
  useEffect(() => {
    if (!waiting || !reto?.id || state?.mine?.id !== reto.id) return;
    const s = state.mine.status;
    if (s === 'rechazado') netApi.leave(`${reto.name} no aceptó el reto.`);
    else if (s === 'vencido') netApi.leave(`${reto.name} no contestó el reto.`);
    else if (s === 'cancelado') netApi.leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, waiting]);

  // Si el que retó se va antes de que entren, el reto se cancela.
  const pending = useRef<string | null>(null);
  useEffect(() => {
    const id = waiting && reto?.id ? reto.id : null;
    // busy mientras va: la web no se recarga sola (useWebUpdate) con el pedido en el aire y el reto vivo 2 min.
    if (pending.current && pending.current !== id && !m.game) {
      setBusy(true);
      void api.act(pending.current, 'cancelar').finally(() => setBusy(false));
    }
    pending.current = id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, reto?.id]);

  // Al terminar cada partida de un reto, se anota quién ganó (las dos puntas; el servidor cuenta una).
  const lastWinner = useRef(m.game?.winner ?? null);
  useEffect(() => {
    const w = m.game?.winner ?? null;
    const was = lastWinner.current;
    lastWinner.current = w;
    if (w === null || was !== null || !reto?.id || m.me === null) return;
    const played = reto.played + 1;
    m.updateNet((x) => ((x.role === 'host' || x.role === 'guest') && x.reto ? { ...x, reto: { ...x.reto, played } } : x));
    void api.result(reto.id, played, w === m.me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.game]);

  // Un link de amigo que ya no sirve (es tu código o ya son amigos) no queda pendiente: mientras hay uno, la web no se
  // recarga sola (useWebUpdate) para no perderlo.
  useEffect(() => {
    if (link && state && (link === state.me.code || state.friends.some((x) => x.code === link))) setLink(null);
  }, [link, state]);

  async function act<T>(p: Promise<{ ok: true; data: T } | { ok: false; message?: string; offline: boolean }>, fail: string) {
    setBusy(true);
    const r = await p;
    setBusy(false);
    if (!r.ok) setError(r.message ?? (r.offline ? 'Sin conexión con el servidor. Probá de nuevo.' : fail));
    await refresh();
    return r.ok ? r.data : null;
  }

  /** Agrega por código (o el del link). Devuelve true si se mandó. */
  async function add(input: string): Promise<boolean> {
    const code = parseFriendCode(input);
    if (!code) return false;
    if (code === state?.me.code) {
      setError('Ese es tu código: pasáselo a tus amigos.');
      return false;
    }
    const ok = !!(await act(api.ask(code), 'No se pudo mandar el pedido.'));
    if (ok && link === code) setLink(null);
    return ok;
  }

  async function search(q: string): Promise<Person[]> {
    const r = await api.search(q);
    return r.ok ? r.data.results : [];
  }

  function challenge(friend: Person, rules: ChallengeRules) {
    if (!name || !opts.canGoOnline() || challengeFrom(friend.code)) return;
    const config: GameConfig = {
      playerNames: [name, friend.name],
      ai: null,
      mode: 'normal',
      flor: rules.flor,
      budget: null,
      persistentDeck: false,
      target: rules.points,
      exact: false,
    };
    sending.current = null;
    netApi.hostRoom(config, { id: null, code: friend.code, name: friend.name, played: 0 });
  }

  async function accept(c: IncomingChallenge) {
    if (!name || !opts.canGoOnline()) return;
    setAnswered((a) => [...a, c.id]);
    // busy hasta entrar a la sala (y no hasta que vuelve la lista): entre aceptar y entrar no hay un momento "libre"
    // en que la web se recargue sola (useWebUpdate) y el reto quede aceptado sin nadie.
    setBusy(true);
    const r = await api.act(c.id, 'aceptar');
    if (r.ok && r.data.room) netApi.joinRoom(r.data.room, name, { id: c.id, code: c.code, name: c.name, played: 0 });
    setBusy(false);
    if (!r.ok) setError(r.message ?? (r.offline ? 'Sin conexión con el servidor. Probá de nuevo.' : 'No se pudo aceptar el reto.'));
    await refresh();
  }

  /** Mirar la partida de un amigo (si su sala deja). */
  function watch(friend: Friend) {
    if (!name || !friend.watch || !opts.canGoOnline()) return;
    netApi.watchRoom(friend.watch, name);
  }

  function reject(c: IncomingChallenge) {
    setAnswered((a) => [...a, c.id]);
    void act(api.act(c.id, 'rechazar'), 'No se pudo contestar el reto.');
  }

  /** El reto para mostrar ahora (no en partida ni en una sala). */
  const fresh = (c: IncomingChallenge) => Date.now() - (seenAt.current.get(c.id) ?? Date.now()) < CHALLENGE_TTL_MS;
  /** Retos que te hicieron, sin contestar y sin vencer. */
  const pendingIn = state?.challenges.filter((c) => !answered.includes(c.id) && fresh(c)) ?? [];
  const incoming = pendingIn.find((c) => !later.includes(c.id)) ?? null;
  /** El reto pendiente de ese amigo: mientras está, no se lo puede retar (0.1.1, como Clash Royale: se acepta el suyo). */
  const challengeFrom = (code: string) => pendingIn.find((c) => c.code === code) ?? null;

  // Un reto se esconde solo cuando se vence (con avisos se pregunta poco y quedaría en pantalla).
  const pendingKey = pendingIn.map((c) => c.id).join();
  useEffect(() => {
    if (!pendingIn.length) return;
    const left = Math.min(...pendingIn.map((c) => CHALLENGE_TTL_MS - (Date.now() - (seenAt.current.get(c.id) ?? Date.now()))));
    const t = setTimeout(() => setClock((n) => n + 1), Math.max(0, left) + 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey]);

  /** Retaste y el amigo ya aceptó: está entrando a la sala. */
  const accepted = waiting && !!reto?.id && state?.mine?.id === reto.id && state.mine.status === 'aceptado';

  return {
    available,
    status,
    state,
    busy,
    link,
    dropLink: () => setLink(null),
    incoming,
    challengeFrom,
    accepted,
    /** Avisos al instante (WebSocket) andando. */
    pushOn,
    viewing,
    refresh,
    add,
    search,
    answer: (code: string, accept: boolean) => act(api.answer(code, accept), 'No se pudo contestar.'),
    remove: (code: string) => act(api.remove(code), 'No se pudo borrar.'),
    block: (code: string) => act(api.block(code), 'No se pudo bloquear.'),
    unblock: (code: string) => act(api.unblock(code), 'No se pudo desbloquear.'),
    challenge,
    watch,
    accept,
    reject,
    /** Tocar afuera / atrás: el cartel no se vuelve a mostrar (en la lista sigue "Aceptar" hasta que se vence). */
    later: (c: IncomingChallenge) => setLater((a) => [...a, c.id]),
  };
}

export type FriendsApiHook = ReturnType<typeof useFriends>;
