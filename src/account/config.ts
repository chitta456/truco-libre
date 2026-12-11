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

/** Las cuentas viven en el mismo Worker que los reportes (/cuenta). Sin servidor configurado no hay cuentas. */
export const ACCOUNTS_URL: string = FEEDBACK_URL ? new URL('/cuenta', FEEDBACK_URL).href : '';
