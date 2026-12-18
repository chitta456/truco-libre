/**
 * Todo lo que la app guarda en el dispositivo pasa por acá.
 *
 * Las lecturas salen de una copia en memoria, así que son sincrónicas (React arma el estado inicial con ellas); las
 * escrituras van a la copia y, en orden, al almacenamiento de fondo. En la web el fondo es localStorage. En la app
 * (Capacitor) va a ser Preferences: el sistema puede borrar el localStorage de una WebView si le falta espacio.
 * main.tsx llama a initStorage() antes de mostrar nada.
 */

/** Cada cosa que se guarda. Las claves reales son 'truco-libre/v1/<clave>' (las de siempre). */
export type StoreKey =
  /** Partida 1 contra 1 sin red, y sus opciones. */
  | 'game'
  | 'config'
  /** Partida por equipos sin red, y sus opciones. */
  | 'team'
  | 'teamconfig'
  /** Partida en red en curso (para retomarla). */
  | 'net'
  /** Lo elegido en las pantallas del inicio. */
  | 'home'
  | 'prefs'
  | 'sound'
  /** Lecciones hechas. */
  | 'learn'
  | 'anotador'
  /** Reportes que no se pudieron mandar (sin internet): se reintentan solos. */
  | 'feedback'
  /** Tienda: monedas y lo comprado (lo que se usa va en prefs). */
  | 'inventory'
  /** Desafíos, logros y estadísticas (rewards.ts). */
  | 'progress'
  /** Cuenta con Google: quién entró y lo que falta mandar al servidor (account/sync.ts). */
  | 'account'
  /** Entrada con Google esperando la vuelta (iPhone desde el ícono: account/handoff.ts). */
  | 'login'
  /** Versión nueva que el jugador dejó para después (el cartelito no vuelve a salir por esa). */
  | 'update'
  /** Última versión cuyas novedades ya se vieron (novedades.ts: la ventana sale una vez por versión). */
  | 'novedades';

const PREFIX = 'truco-libre/v1/';
const VERSION_KEY = 'truco-libre/version';

/**
 * Versión de lo guardado. Si cambia la forma de algo, se sube y se agrega una migración: MIGRATIONS[n] pasa de la
 * versión n + 1 a la n + 2 (la 1 es la de antes de esta capa).
 */
export const STORAGE_VERSION = 3;
type Migration = (data: Map<StoreKey, unknown>) => void;
const MIGRATIONS: Migration[] = [
  // 1 -> 2 (dic 2026): se terminan las monedas infinitas de la prueba. Lo comprado queda; a los que ya tenían
  // inventario se les dan las monedas de arranque (los nuevos arrancan con ellas).
  (data) => {
    const inv = data.get('inventory') as { coins?: unknown } | undefined;
    if (inv && typeof inv === 'object') data.set('inventory', { ...inv, coins: (typeof inv.coins === 'number' ? inv.coins : 0) + 300 });
  },
  // 2 -> 3 (12/12/2026): la voz de los cantos pasa a venir prendida; se prende una vez a todos (la venía apagada
  // por defecto y casi nadie la encontraba). Después, si alguien la apaga, queda apagada.
  (data) => {
    const sound = data.get('sound') as { voice?: unknown } | undefined;
    if (sound && typeof sound === 'object') data.set('sound', { ...sound, voice: true });
  },
];

/** Almacenamiento de fondo: claves completas y texto. */
export interface Backend {
  /** Todo lo guardado (puede ser asincrónico, como Preferences). */
  readAll(): Map<string, string> | Promise<Map<string, string>>;
  set(key: string, value: string): void | Promise<void>;
  remove(key: string): void | Promise<void>;
}

/** localStorage, o nada si no está (tests, navegación privada que lo bloquea). */
export function webBackend(): Backend {
  let ls: Storage | null = null;
  try {
    ls = typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    ls = null;
  }
  if (!ls) return memoryBackend();
  const store = ls;
  return {
    readAll() {
      const all = new Map<string, string>();
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        const v = k === null ? null : store.getItem(k);
        if (k !== null && v !== null && k.startsWith('truco-libre/')) all.set(k, v);
      }
      return all;
    },
    set: (k, v) => store.setItem(k, v),
    remove: (k) => store.removeItem(k),
  };
}

/** En memoria (tests). */
export function memoryBackend(initial: Record<string, string> = {}): Backend & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    readAll: () => new Map(data),
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

let backend: Backend | null = null;
const cache = new Map<StoreKey, unknown>();
/** Escrituras pendientes, en orden (Preferences es asincrónico). */
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => void | Promise<void>) {
  queue = queue.then(job).catch((e: unknown) => {
    // Sin lugar o sin permiso: la app sigue con lo que tiene en memoria.
    console.warn('No se pudo guardar', e);
  });
}

/**
 * Carga todo lo guardado y aplica las migraciones que falten. Con un fondo sincrónico (localStorage) termina en el
 * momento, sin esperar.
 */
export async function initStorage(b: Backend = webBackend()): Promise<void> {
  backend = b;
  cache.clear();
  const r = b.readAll();
  const all = r instanceof Map ? r : await r;
  for (const [k, raw] of all) {
    if (!k.startsWith(PREFIX)) continue;
    try {
      cache.set(k.slice(PREFIX.length) as StoreKey, JSON.parse(raw));
    } catch {
      // Roto: como si no estuviera.
    }
  }
  const from = Number(all.get(VERSION_KEY) ?? 1) || 1;
  if (from < STORAGE_VERSION) {
    const before = new Map(cache);
    for (let v = from; v < STORAGE_VERSION; v++) MIGRATIONS[v - 1]?.(cache);
    for (const [k, value] of cache) if (before.get(k) !== value) persist(k, value);
    for (const k of before.keys()) if (!cache.has(k)) persist(k, undefined);
  }
  if (from !== STORAGE_VERSION) enqueue(() => b.set(VERSION_KEY, String(STORAGE_VERSION)));
}

function persist(key: StoreKey, value: unknown) {
  const b = backend;
  if (!b) return;
  const full = PREFIX + key;
  if (value === null || value === undefined) enqueue(() => b.remove(full));
  else {
    const text = JSON.stringify(value);
    enqueue(() => b.set(full, text));
  }
}

/** Lo guardado (una copia: cambiarla no cambia lo guardado), o null. */
export function read<T>(key: StoreKey): T | null {
  if (!backend) void initStorage();
  const v = cache.get(key) as T | undefined;
  return v === undefined ? null : structuredClone(v);
}

/** Un objeto guardado completado con los valores por defecto (lo que se agregó después no rompe lo viejo). */
export function readWith<T extends object>(key: StoreKey, defaults: T): T {
  const v = read<Partial<T>>(key);
  return v && typeof v === 'object' && !Array.isArray(v) ? { ...defaults, ...v } : defaults;
}

/** Guarda (null o undefined = borrar). */
export function write(key: StoreKey, value: unknown): void {
  if (!backend) void initStorage();
  if (value === null || value === undefined) cache.delete(key);
  else cache.set(key, value);
  persist(key, value);
}

export const remove = (key: StoreKey): void => write(key, null);

/** Espera a que se terminen de guardar las escrituras pendientes (tests, antes de cerrar). */
export function flush(): Promise<void> {
  return queue;
}
