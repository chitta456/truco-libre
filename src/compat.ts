/**
 * Versiones de lo online. Subir una SOLO cuando la versión nueva deja de entenderse con la anterior (LANZAMIENTO.md):
 * - NET_VERSION: el juego en red (la forma de los estados y los mensajes entre celulares y web).
 * - API_VERSION: lo que la app habla con el servidor (cuentas, monedas, compras).
 * El servidor publica las de la última versión lanzada en GET /version; si son más altas que las de la app, la app
 * muestra el cartel "Hay una versión nueva" y no deja usar eso hasta actualizar (update.ts).
 */
// Sigue en 6 con el servidor de encuentro propio (0.3.0): los mensajes no cambiaron y las salas se anotan también en el de
// PeerJS, donde las encuentran las versiones anteriores (Adriano, 22/12/2026: "Dejarlas jugar").
export const NET_VERSION = 6;
export const API_VERSION = 1;

/**
 * Versión de esta app (la de package.json). Se sube al armar cada versión para Play (LANZAMIENTO.md). El servidor
 * publica la última lanzada; si es más nueva que esta, se sugiere actualizar con un cartelito que se puede cerrar
 * (sin bloquear nada: el bloqueo es solo por NET_VERSION/API_VERSION).
 */
export const APP_VERSION: string = __APP_VERSION__;

/** ¿a es una versión más nueva que b? ("0.10.0" > "0.9.2"; lo que no es número cuenta como 0.) */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}
