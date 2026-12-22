/**
 * El latido de PeerJS, tal cual lo manda la librería. El servidor propio lo contesta sin despertar la sala solo si
 * coincide letra por letra (server/src/sala.ts); si una versión nueva de peerjs lo cambia, avisa heartbeat.test.ts.
 */
export const HEARTBEAT = '{"type":"HEARTBEAT"}';
/** Cada cuánto, con el servidor propio (PeerJS trae 5 s). Cloudflare corta a los 100 s sin tráfico. */
export const HEARTBEAT_MS = 30_000;
