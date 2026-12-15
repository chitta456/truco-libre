import { Capacitor } from '@capacitor/core';
import type { Auth } from 'firebase/auth';
import { FIREBASE_CONFIG, GOOGLE_WEB_CLIENT_ID } from './config';

/**
 * Inicio de sesión con Google. Firebase se carga recién cuando hace falta (pesa). En la web: ventana de Google
 * (popup). En la app: Google no deja iniciar sesión dentro de una WebView, así que el plugin nativo
 * (@capgo/capacitor-social-login, Credential Manager) da un token de Google y con eso se entra a Firebase.
 */

let authPromise: Promise<Auth> | null = null;
const native = () => Capacitor.isNativePlatform();

export function firebaseAuth(): Promise<Auth> {
  authPromise ??= (async () => {
    const [{ initializeApp }, fa] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    const app = initializeApp(FIREBASE_CONFIG);
    return fa.initializeAuth(app, {
      persistence: [fa.indexedDBLocalPersistence, fa.browserLocalPersistence],
      ...(native() ? {} : { popupRedirectResolver: fa.browserPopupRedirectResolver }),
    });
  })();
  return authPromise;
}

export interface GoogleUser {
  uid: string;
  name: string;
}

let nativeReady: Promise<unknown> | null = null;

async function nativeGoogleToken(): Promise<string> {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  nativeReady ??= SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID } });
  await nativeReady;
  const res = await SocialLogin.login({ provider: 'google', options: {} });
  const token = (res.result as { idToken?: string | null }).idToken;
  if (!token) throw new Error('Google no devolvió el token');
  return token;
}

export async function signInWithGoogle(): Promise<GoogleUser> {
  const auth = await firebaseAuth();
  const fa = await import('firebase/auth');
  let user;
  if (native()) {
    user = (await fa.signInWithCredential(auth, fa.GoogleAuthProvider.credential(await nativeGoogleToken()))).user;
  } else {
    const provider = new fa.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    user = (await fa.signInWithPopup(auth, provider)).user;
  }
  return { uid: user.uid, name: user.displayName ?? '' };
}

/** Entrar a Firebase con un token de Google conseguido aparte (iPhone desde el ícono: ver handoff.ts). */
export async function signInWithIdToken(token: string): Promise<GoogleUser> {
  const auth = await firebaseAuth();
  const fa = await import('firebase/auth');
  const { user } = await fa.signInWithCredential(auth, fa.GoogleAuthProvider.credential(token));
  return { uid: user.uid, name: user.displayName ?? '' };
}

export async function signOutOfGoogle(): Promise<void> {
  const auth = await firebaseAuth();
  await auth.signOut();
  if (native()) {
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    await SocialLogin.logout({ provider: 'google' }).catch(() => {});
  }
}

/** El token para el servidor (Firebase lo renueva solo), o null si no hay sesión. */
export async function idToken(): Promise<string | null> {
  // Solo para la prueba de amigos de punta a punta (e2e/amigos.cjs): una build con VITE_TEST_AUTH=1 usa el token
  // que deja la prueba (firmado por un "Google" de mentira que solo conoce el servidor de prueba). En las builds de
  // verdad esta línea no existe: Vite la saca al compilar.
  if (import.meta.env.VITE_TEST_AUTH === '1') return localStorage.getItem('prueba/token');
  const auth = await firebaseAuth();
  await auth.authStateReady();
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

/** Borra el usuario de Firebase (si hace mucho que entró, Google pide entrar de nuevo antes). */
export async function deleteFirebaseUser(): Promise<void> {
  const auth = await firebaseAuth();
  const fa = await import('firebase/auth');
  await auth.authStateReady();
  if (!auth.currentUser) return;
  try {
    await fa.deleteUser(auth.currentUser);
  } catch (e) {
    if ((e as { code?: string }).code !== 'auth/requires-recent-login') throw e;
    await signInWithGoogle();
    if (auth.currentUser) await fa.deleteUser(auth.currentUser);
  }
}

/** El jugador cerró la ventana de Google o canceló: no es un error para mostrar. */
export function isCancel(e: unknown): boolean {
  const code = (e as { code?: string }).code ?? '';
  const msg = e instanceof Error ? e.message : String(e);
  return /popup-closed-by-user|cancelled-popup-request|user-cancelled/.test(code) || /cancel/i.test(msg);
}

/** Un mensaje entendible para un error al entrar. */
export function signInError(e: unknown): string {
  const code = (e as { code?: string }).code ?? '';
  if (code === 'auth/popup-blocked') return 'El navegador bloqueó la ventana de Google: permitila y probá de nuevo.';
  if (code === 'auth/unauthorized-domain') return 'Esta página no está autorizada en Firebase (falta agregar el dominio).';
  if (code === 'auth/network-request-failed') return 'Sin conexión: probá de nuevo cuando tengas internet.';
  return 'No se pudo entrar con Google. Probá de nuevo en un rato.';
}
