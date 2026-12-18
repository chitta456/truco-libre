/**
 * La web también se actualiza sola (18/12/2026). Desde el ícono del iPhone, iOS retoma la página que tenía en memoria
 * y no la vuelve a cargar: Adriano probó los retos con una versión de la web de un día antes (preguntaba cada 15 s y no
 * tenía avisos al instante) y "el reto volvía a tardar 10–20 s". Cada build deja version.json con su commit; al abrir
 * y al volver a la app se compara con el que está corriendo y, si cambió y no hay nada en juego, se recarga.
 * Es un archivo estático de la web (GitHub/Cloudflare Pages): no toca el servidor. En la app de Android no hace falta:
 * el juego va adentro del APK.
 */

/** Marca de "la recargó useWebUpdate": boot.ts la toma como abrir la app (la partida guardada se ofrece, no se retoma). */
export const AUTO_RELOAD = 'trucardo/recarga-sola';
/** Si version.json no contesta en este tiempo, se deja para la próxima. */
const TIMEOUT_MS = 8_000;

/** Lo que escribe el build (vite.config.ts). */
export interface DeployedVersion {
  build: string;
  version?: string;
}

/** El commit de la web publicada, o null si no se pudo saber (sin internet, archivo viejo o roto). */
export async function deployedBuild(send: typeof fetch = (...a) => fetch(...a), base = document.baseURI): Promise<string | null> {
  try {
    const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
    const r = await send(new URL('version.json', base).href, { cache: 'no-store', signal });
    if (!r.ok) return null;
    const data = (await r.json()) as Partial<DeployedVersion> | null;
    return typeof data?.build === 'string' && /^[\w.-]{1,40}$/.test(data.build) ? data.build : null;
  } catch {
    return null;
  }
}

/** ¿Hay que recargar? Solo si se sabe que la publicada es otra (un build local sin commit no cuenta). */
export const isStale = (running: string, deployed: string | null) => deployed !== null && running !== 'local' && deployed !== running;
