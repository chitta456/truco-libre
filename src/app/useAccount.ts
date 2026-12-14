import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { createApi, type AccountState } from '../account/api';
import { deleteFirebaseUser, idToken, isCancel, signInError, signInWithGoogle, signInWithIdToken, signOutOfGoogle, type GoogleUser } from '../account/auth';
import { ACCOUNTS_URL } from '../account/config';
import { CANCELLED, LOGIN_TTL, googleUrl, isIosHomeScreen, newLogin, pickToken, takeArrived, tokenNonce, type PendingLogin } from '../account/handoff';
import { afterSync, loadAccount, queue, saveAccount, sync, withPending, type SavedAccount } from '../account/sync';
import { today, type Facts, type Progress } from '../rewards';
import { BETA_GIFT } from '../seasons/t0-beta';
import { buy, type Inventory, type ShopItem } from '../shop';
import { read, remove as forget, write } from '../storage';
import { loadDone } from '../ui/lessons';
import type { FactsSink } from './useRewards';

export type BuyResult = 'ok' | 'short' | 'offline' | 'error';

/** Cómo está la cuenta, para mostrarlo. */
/** outdated = el servidor ya habla una versión más nueva: hay que actualizar la app (update.ts). */
export type AccountStatus = 'idle' | 'signing' | 'syncing' | 'offline' | 'error' | 'outdated';

/** Si falló con internet, el problema es el servidor (caído o sin configurar), no la conexión. */
const offlineOrServer = (): AccountStatus => (navigator.onLine ? 'error' : 'offline');

const api = createApi(ACCOUNTS_URL, idToken);

/**
 * Cuenta con Google: entrar, salir, borrar; mandar al servidor los premios y cobrar las compras ahí. Sin cuenta
 * todo sigue local como antes. available = hay servidor (en las pruebas locales sin servidor no se muestra).
 */
export function useAccount(
  inventory: Inventory,
  setInventory: Dispatch<SetStateAction<Inventory>>,
  progressRef: MutableRefObject<Progress>,
  replaceProgress: (p: Progress) => void,
  sink: FactsSink,
  /** Esta versión ya no sirve para la cuenta (lo dice el servidor): no se manda nada, queda todo en el celular. */
  isOutdated: () => boolean = () => false,
  /** Muestra el cartel "Hay una versión nueva". */
  onOutdated: () => void = () => {},
) {
  const [account, setAccountState] = useState<SavedAccount | null>(loadAccount);
  const [status, setStatus] = useState<AccountStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  /** Hay cuenta guardada pero Google cerró la sesión: hay que volver a entrar. */
  const [needsLogin, setNeedsLogin] = useState(false);
  const accRef = useRef(account);
  const invRef = useRef(inventory);
  invRef.current = inventory;
  const running = useRef<Promise<void> | null>(null);
  /** Cambia al cancelar o empezar otra entrada: la espera vieja (iPhone) se corta. */
  const attempt = useRef(0);
  /** Esperando que vuelva la ventana de Google (iPhone desde el ícono). */
  const [waiting, setWaiting] = useState(false);

  function setAccount(a: SavedAccount | null) {
    accRef.current = a;
    setAccountState(a);
    saveAccount(a);
  }

  /** Muestra lo que dijo el servidor (con lo pendiente encima). Devuelve true si llegó el regalo de la beta. */
  function show(state: AccountState): boolean {
    const a = accRef.current;
    const v = withPending(state, a?.pending ?? [], today(), loadDone().length);
    const gift = v.owned.includes(BETA_GIFT) && !invRef.current.owned.includes(BETA_GIFT);
    invRef.current = { coins: v.coins, owned: v.owned };
    setInventory(invRef.current);
    replaceProgress(v.progress);
    return gift;
  }

  /** Una vuelta con el servidor (si ya hay una en curso, espera esa y hace otra). */
  function syncNow(): Promise<void> {
    const job = (running.current ?? Promise.resolve()).then(async () => {
      if (!accRef.current) return;
      if (isOutdated()) {
        setStatus('outdated');
        return;
      }
      setStatus('syncing');
      const r = await sync(
        () => accRef.current!,
        () => ({ ...invRef.current, progress: progressRef.current }),
        api,
        today,
        () => loadDone().length,
      );
      if (!accRef.current) return;
      setAccount(afterSync(accRef.current, r));
      const gift = r.state ? show(r.state) : false;
      const msgs: string[] = [];
      if (r.created === false) msgs.push('Listo: se cargó lo que tenías en tu cuenta.');
      else if (r.created) msgs.push('Listo: tus monedas y compras quedaron guardadas en tu cuenta.');
      if (gift) msgs.push('¡Gracias por probar la beta! Te regalamos el mazo Fundador: elegilo en Inventario › Cartas.');
      if (msgs.length) setMessage(msgs.join(' '));
      if (r.error === 'sesión vencida o inválida' || r.error === 'sin sesión') {
        setStatus('error');
        setNeedsLogin(true);
        setMessage('Se cerró la sesión de Google: volvé a entrar para guardar lo nuevo.');
      } else setStatus(r.offline ? offlineOrServer() : r.error ? 'error' : 'idle');
    });
    running.current = job.catch(() => setStatus('error'));
    return running.current;
  }

  // Lo que pasa en las partidas va a la cuenta.
  sink.current = (facts: Facts[], gained: boolean) => {
    const a = accRef.current;
    if (!a) return;
    setAccount({ ...queue(a, facts), poke: a.poke || (gained && !facts.length) });
    void syncNow();
  };

  // Al abrir la app y cuando vuelve internet: trae lo de la cuenta (pudo cambiar en otro celular).
  useEffect(() => {
    const refresh = () => {
      const a = accRef.current;
      if (!a) return;
      setAccount({ ...a, poke: true });
      void syncNow();
    };
    refresh();
    resumeLogin();
    const again = () => refresh();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Entrar con Google. En el iPhone desde el ícono, por otra ventana y el traspaso (handoff.ts). */
  function signIn(): Promise<void> {
    if (isOutdated()) {
      onOutdated();
      return Promise.resolve();
    }
    if (isIosHomeScreen() && ACCOUNTS_URL) {
      startIosLogin();
      return Promise.resolve();
    }
    return finishSignIn(signInWithGoogle);
  }

  /** Tiene que abrir la ventana sin esperar nada antes (si no, Safari la bloquea). */
  function startIosLogin() {
    const p = newLogin();
    write('login', p);
    // Siempre la carpeta de la app (sin index.html, ? ni #): es la que está autorizada en Google.
    const url = googleUrl(p, new URL('./', location.href).href);
    if (!window.open(url, '_blank')) {
      write('login', { ...p, here: true });
      location.assign(url);
      return;
    }
    void waitIos(p);
  }

  /** Al abrir: si quedó una entrada esperando (la app se recargó) o Google volvió acá mismo. */
  function resumeLogin() {
    const p = read<PendingLogin>('login');
    const ret = takeArrived();
    if (!p) return;
    if (Date.now() - p.at > LOGIN_TTL) {
      forget('login');
      return;
    }
    if (ret && ret.id === p.id) {
      forget('login');
      const token = ret.idToken;
      if (token && tokenNonce(token) === p.nonce) void finishSignIn(() => signInWithIdToken(token));
      return;
    }
    void waitIos(p);
  }

  /** Espera el token que deja la página de vuelta (mira cada 2,5 s y al volver a la app). */
  async function waitIos(p: PendingLogin) {
    const mine = ++attempt.current;
    setMessage(null);
    setStatus('signing');
    setWaiting(true);
    const stop = (msg: string | null) => {
      forget('login');
      setWaiting(false);
      setStatus('idle');
      setMessage(msg);
    };
    while (attempt.current === mine && Date.now() - p.at < LOGIN_TTL) {
      if (document.visibilityState === 'visible') {
        let token: string | null;
        try {
          token = await pickToken(ACCOUNTS_URL, p);
        } catch (e) {
          console.warn('Google', e);
          if (attempt.current === mine) stop('No se pudo entrar con Google. Probá de nuevo.');
          return;
        }
        if (attempt.current !== mine) return;
        if (token === CANCELLED) return stop(null);
        if (token) {
          forget('login');
          setWaiting(false);
          await finishSignIn(() => signInWithIdToken(token));
          return;
        }
      }
      await nextLook();
    }
    if (attempt.current === mine) stop('No llegó la respuesta de Google. Probá de nuevo.');
  }

  /** Dejar de esperar (el botón Cancelar). */
  function cancelSignIn() {
    attempt.current++;
    forget('login');
    setWaiting(false);
    setStatus('idle');
    setMessage(null);
  }

  async function finishSignIn(get: () => Promise<GoogleUser>) {
    setMessage(null);
    setStatus('signing');
    try {
      const user = await get();
      const prev = accRef.current;
      // Volver a entrar con la misma cuenta conserva lo que faltaba mandar.
      setAccount(prev && prev.uid === user.uid ? { ...prev, name: user.name } : { uid: user.uid, name: user.name, synced: false, pending: [] });
      setNeedsLogin(false);
      await syncNow();
    } catch (e) {
      setStatus('idle');
      if (!isCancel(e)) {
        console.warn('Google', e);
        setMessage(signInError(e));
      }
    }
  }

  /** Salir: lo de la cuenta queda en la cuenta; en el celular sigue lo último que se vio. */
  async function signOut() {
    setMessage(null);
    await signOutOfGoogle().catch(() => {});
    setAccount(null);
    setNeedsLogin(false);
    setStatus('idle');
  }

  /** Borra la cuenta del servidor y de Firebase (lo pide Google Play). */
  async function remove(): Promise<boolean> {
    setMessage(null);
    const r = await api.remove();
    if (!r.ok) {
      setMessage(r.offline && !navigator.onLine ? 'Sin conexión: probá de nuevo cuando tengas internet.' : 'No se pudo borrar la cuenta. Probá de nuevo en un rato.');
      return false;
    }
    await deleteFirebaseUser().catch((e) => console.warn('Borrar usuario de Firebase', e));
    await signOutOfGoogle().catch(() => {});
    setAccount(null);
    setStatus('idle');
    setMessage('Listo: borramos tu cuenta y todo lo que tenía guardado.');
    return true;
  }

  /** Comprar: con cuenta lo cobra el servidor; sin cuenta, en el celular. */
  async function purchase(item: ShopItem): Promise<BuyResult> {
    if (!accRef.current) {
      const next = buy(invRef.current, item);
      if (!next) return 'short';
      setInventory(next);
      return 'ok';
    }
    if (isOutdated()) {
      onOutdated();
      return 'error';
    }
    if (!accRef.current.synced) await syncNow();
    if (!accRef.current?.synced) return offlineOrServer() === 'offline' ? 'offline' : 'error';
    const r = await api.buy(item.kind, item.id);
    if (r.ok) {
      show(r.data.state);
      return 'ok';
    }
    if (r.state) show(r.state);
    if (r.status === 409) return 'short';
    return r.offline && !navigator.onLine ? 'offline' : 'error';
  }

  return { available: !!ACCOUNTS_URL, account, status, message, needsLogin, waiting, signIn, cancelSignIn, signOut, remove, purchase };
}

/** 2,5 s, o antes si el jugador vuelve a la app. */
function nextLook(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onShow);
      resolve();
    };
    const onShow = () => document.visibilityState === 'visible' && done();
    const t = setTimeout(done, 2500);
    document.addEventListener('visibilitychange', onShow);
  });
}
