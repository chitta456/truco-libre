import { FEEDBACK_URL } from '../feedback';

/**
 * Cuentas con Google (dic 2026): Firebase Authentication (proyecto truco-libre, plan Spark gratis) + nuestro
 * Worker de Cloudflare, que guarda monedas, compras y progreso en D1.
 *
 * Estos datos NO son secretos: identifican el proyecto y van dentro de la app (Firebase está pensado así; lo que
 * protege las cuentas es que el servidor verifica cada token).
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAXHDbFIIiddb5raAbSIHC81fqUda-FkjI',
  authDomain: 'truco-libre.firebaseapp.com',
  projectId: 'truco-libre',
  storageBucket: 'truco-libre.firebasestorage.app',
  messagingSenderId: '493645088751',
  appId: '1:493645088751:web:42d019640136d86a89d81a',
};

/** Cliente "web" de Google: en Android el login nativo lo pide para dar un token que Firebase acepte. */
export const GOOGLE_WEB_CLIENT_ID = '493645088751-318m7agopvv923rhctn0avov0gjfmhru.apps.googleusercontent.com';

/**
 * Servidor de cuentas, amigos y GET /version. Es el mismo Worker que los reportes, salvo en la web y el APK de prueba
 * (rama dev), que compilan con VITE_SERVER_URL = el servidor de prueba (Adriano, 15/12/2026: "Servidor de prueba"; lo
 * publicado no se toca hasta lanzar). Los reportes siguen yendo a FEEDBACK_URL, el que manda los mails.
 */
export const SERVER_URL: string = import.meta.env.VITE_SERVER_URL || FEEDBACK_URL;

/** Sin servidor configurado no hay cuentas. */
export const ACCOUNTS_URL: string = SERVER_URL ? new URL('/cuenta', SERVER_URL).href : '';

/** La web y el APK de prueba (rama dev) van al servidor de prueba: ahí se muestran cosas solo para probar. */
export const TEST_BUILD = SERVER_URL.includes('api-prueba');
