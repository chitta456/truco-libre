import { useEffect, useRef, useState } from 'react';
import { ACCOUNTS_URL } from '../account/config';
import { idToken } from '../account/auth';
import { createFriendsApi } from '../account/friendsApi';
import type { GameConfig } from '../engine';
import { cleanName, parseFriendCode, type ChallengeRules, type Friend, type FriendsState, type IncomingChallenge, type Person } from '../friends';
import type { NetApi } from './useNet';
import type { Match } from './useMatch';

const api = createFriendsApi(ACCOUNTS_URL, idToken);

/** Cada cuánto se pregunta (y se marca "conectado"): en el inicio, jugando, y esperando que acepten un reto. */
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

  const net = m.net;
  const inGame = !!m.game || !!m.team;
  const reto = net && (net.role === 'host' || net.role === 'guest') ? net.reto : undefined;
  /** Retaste a alguien y todavía no entró. */
  const waiting = net?.role === 'host' && !!net.reto && !m.game;

  /** La sala que tus amigos pueden mirar: tu partida en red, si deja mirar. */
  const watchCode = net && net.role !== 'watch' && inGame && net.code && netApi.watchers !== null ? net.code : null;

  const live = useRef({ name, inGame, waiting, watchCode, free: someoneFree(state) });
  live.current = { name, inGame, waiting, watchCode, free: someoneFree(state) };

  async function refresh(): Promise<FriendsState | null> {
    const n = live.current.name;
    if (!n) return null;
    const r = await api.state(n, live.current.inGame, live.current.watchCode);
    if (r.ok) {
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
    const loop = async (g: number) => {
      if (g !== gen) return;
      const fresh = document.visibilityState === 'visible' ? await refresh() : null;
      if (g !== gen) return;
      const { inGame, waiting } = live.current;
      const free = fresh ? someoneFree(fresh) : live.current.free;
      timer = setTimeout(() => void loop(g), waiting ? EVERY_WAITING_MS : inGame ? EVERY_PLAYING_MS : free ? EVERY_READY_MS : EVERY_MS);
    };
    const now = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      void loop(++gen);
    };
    void loop(gen);
    document.addEventListener('visibilitychange', now);
    window.addEventListener('online', now);
    return () => {
      gen = -1;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('online', now);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, name, waiting, inGame, watchCode]);

  // El que reta: cuando la sala ya tiene código, se lo manda al amigo.
  const sending = useRef<string | null>(null);
  useEffect(() => {
    if (!net || net.role !== 'host' || !net.reto || net.reto.id !== null || !net.code) return;
    if (sending.current === net.code) return;
    sending.current = net.code;
    const rules: ChallengeRules = { points: net.config.target === 30 ? 30 : 15, flor: !!net.config.flor };
    const friend = net.reto.name;
    void api.challenge(net.reto.code, net.code, rules).then((r) => {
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
    if (pending.current && pending.current !== id && !m.game) void api.act(pending.current, 'cancelar');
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
    if (!name || !opts.canGoOnline()) return;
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
    const r = await act(api.act(c.id, 'aceptar'), 'No se pudo aceptar el reto.');
    if (r?.room) netApi.joinRoom(r.room, name, { id: c.id, code: c.code, name: c.name, played: 0 });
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
  const incoming = state?.challenges.find((c) => !answered.includes(c.id)) ?? null;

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
    accepted,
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
    /** Tocar afuera / atrás: no se vuelve a mostrar (se vence solo). */
    later: (c: IncomingChallenge) => setAnswered((a) => [...a, c.id]),
  };
}

export type FriendsApiHook = ReturnType<typeof useFriends>;
