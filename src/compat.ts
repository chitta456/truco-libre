/**
 * Versiones de lo online. Subir una SOLO cuando la versión nueva deja de entenderse con la anterior (LANZAMIENTO.md):
 * - NET_VERSION: el juego en red (la forma de los estados y los mensajes entre celulares y web).
 * - API_VERSION: lo que la app habla con el servidor (cuentas, monedas, compras).
 * El servidor publica las de la última versión lanzada en GET /version; si son más altas que las de la app, la app
 * muestra el cartel "Hay una versión nueva" y no deja usar eso hasta actualizar (update.ts).
 */
export const NET_VERSION = 6;
export const API_VERSION = 1;
