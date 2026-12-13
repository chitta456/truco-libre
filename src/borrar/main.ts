import { createApi } from '../account/api';
import { deleteFirebaseUser, firebaseAuth, idToken, isCancel, signInError, signInWithGoogle, signOutOfGoogle } from '../account/auth';
import { ACCOUNTS_URL } from '../account/config';
import { flush, initStorage, read, remove } from '../storage';

/**
 * Página aparte para borrar la cuenta (la pide Google Play: tiene que poder hacerse sin la app). Hace lo mismo que
 * Personalizar → "Borrar mi cuenta": DELETE /cuenta en el servidor y después el usuario de Firebase.
 */

const box = document.getElementById('accion')!;
const api = createApi(ACCOUNTS_URL, idToken);
const MAIL = 'Si no podés, escribinos a trucardo.app@gmail.com con el asunto "Borrar mi cuenta de Trucardo".';

type Session =
  | { kind: 'out'; message?: string; error?: boolean }
  | { kind: 'in'; name: string; email: string; uid: string; message?: string; error?: boolean };

type View =
  | Session
  | { kind: 'busy'; text: string }
  | { kind: 'done' }
  | { kind: 'unavailable' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

const notice = (text: string, error = false) => el('p', { className: `aviso ${error ? 'error' : 'ok'}` }, text);

function render(v: View) {
  box.replaceChildren();
  if (v.kind === 'busy') {
    box.append(el('p', {}, v.text));
    return;
  }
  if (v.kind === 'done') {
    box.append(notice('Listo: borramos tu cuenta de Trucardo y todo lo que tenía guardado.'));
    return;
  }
  if (v.kind === 'unavailable') {
    box.append(notice('Ahora no se puede borrar desde acá. ' + MAIL, true));
    return;
  }
  if (v.message) box.append(notice(v.message, v.error));
  if (v.kind === 'out') {
    const g = el('button', { type: 'button', className: 'entrar', onclick: () => void enter() }, googleLogo(), 'Entrar con Google');
    box.append(el('p', {}, 'Primero entrá con tu cuenta de Google para confirmar que es tuya.'), el('p', {}, g));
    return;
  }
  const who = el('p', {}, 'Entraste como ', el('b', {}, v.name || 'tu cuenta'), v.email ? ` (${v.email})` : '', '.');
  const del = el('button', { type: 'button', className: 'borrar', onclick: () => void erase(v.uid) }, 'Borrar mi cuenta');
  const out = el('button', { type: 'button', className: 'salir', onclick: () => void leave() }, 'No soy yo / Salir');
  box.append(who, el('p', {}, del, out));
}

function googleLogo(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  for (const [d, fill] of [
    ['M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z', '#FFC107'],
    ['M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z', '#FF3D00'],
    ['M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z', '#4CAF50'],
    ['M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z', '#1976D2'],
  ]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', fill);
    svg.append(p);
  }
  return svg;
}

async function current(): Promise<Session> {
  const auth = await firebaseAuth();
  await auth.authStateReady();
  const u = auth.currentUser;
  return u ? { kind: 'in', name: u.displayName ?? '', email: u.email ?? '', uid: u.uid } : { kind: 'out' };
}

async function enter() {
  render({ kind: 'busy', text: 'Entrando con Google…' });
  try {
    await signInWithGoogle();
    render(await current());
  } catch (e) {
    render(isCancel(e) ? { kind: 'out' } : { kind: 'out', message: signInError(e), error: true });
  }
}

async function leave() {
  await signOutOfGoogle().catch(() => {});
  render({ kind: 'out' });
}

async function erase(uid: string) {
  if (!confirm('¿Borrar tu cuenta de Trucardo? Se pierden para siempre tus monedas, compras y progreso.')) return;
  render({ kind: 'busy', text: 'Borrando…' });
  const r = await api.remove();
  if (!r.ok) {
    const view = await current();
    if (r.status === 401) {
      await signOutOfGoogle().catch(() => {});
      render({ kind: 'out', message: 'Se venció la sesión: entrá de nuevo con Google y volvé a tocar "Borrar mi cuenta".', error: true });
      return;
    }
    const why = !navigator.onLine ? 'Sin conexión: probá de nuevo cuando tengas internet.' : 'No se pudo borrar la cuenta. Probá de nuevo en un rato.';
    render({ ...view, message: `${why} ${MAIL}`, error: true });
    return;
  }
  try {
    await deleteFirebaseUser();
  } catch (e) {
    // Los datos del juego ya se borraron; falta el usuario de Google en Trucardo (se puede volver a intentar).
    console.warn('Borrar usuario de Firebase', e);
    render({ ...(await current()), message: `Borramos tus datos del juego, pero no pudimos terminar de borrar tu usuario. Probá de nuevo. ${MAIL}`, error: true });
    return;
  }
  await signOutOfGoogle().catch(() => {});
  // Si en este navegador el juego tenía esa cuenta abierta, que no la siga buscando.
  await initStorage().catch(() => {});
  if (read<{ uid?: string }>('account')?.uid === uid) {
    remove('account');
    await flush().catch(() => {});
  }
  render({ kind: 'done' });
}

async function start() {
  if (!ACCOUNTS_URL) {
    render({ kind: 'unavailable' });
    return;
  }
  try {
    render(await current());
  } catch (e) {
    console.warn('Firebase', e);
    render({ kind: 'out', message: 'No se pudo cargar el inicio de sesión. Recargá la página. ' + MAIL, error: true });
  }
}

void start();
