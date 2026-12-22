/**
 * Cuentas (dic 2026): monedas, compras y progreso de cada jugador en D1, con el uid de Firebase Authentication.
 * El servidor es el que manda: las compras se cobran acá y las monedas que se ganan se recalculan acá con la misma
 * lógica que la app (src/rewards.ts), a partir de lo que pasó en las partidas. Como las partidas contra la compu
 * se juegan en el celular, eso igual lo informa la app: por eso se revisa y hay un tope por día de monedas por
 * partidas.
 *
 * Rutas (todas con "Authorization: Bearer <token de Firebase>"):
 *   POST   /cuenta          entrar: devuelve la cuenta; si no existe la crea con lo que tenía el celular
 *   POST   /cuenta/hechos   { facts, date, lessons } -> suma premios
 *   POST   /cuenta/compra   { kind, id } -> compra en la tienda
 *   DELETE /cuenta          borra la cuenta y todo lo guardado (también lo de amigos)
 *   POST   /cuenta/amigos…  amigos y retos (server/src/amigos.ts)
 *   GET    /cuenta/amigos/avisos  WebSocket de avisos (server/src/buzon.ts); el token va en el subprotocolo
 *
 * Regalo de la beta: mientras la variable REGALO_FUNDADOR del Worker no sea "no", cada cuenta recibe el mazo
 * Fundador al entrar o sincronizar. El día del lanzamiento se pone REGALO_FUNDADOR = no en el panel.
 */
import { freeItemsUpTo, levelFor } from '../../src/pass';
import { applyFacts, cleanPass, cleanProgress, sanitizeFacts, type Progress } from '../../src/rewards';
import { SEASONS } from '../../src/seasons';
import { BETA_GIFT } from '../../src/seasons/t0-beta';
import { START_COINS, buy, cleanInventory, findItem, forSale, grant, itemByKey, type ItemKind } from '../../src/shop';
import { FRIENDS_ALTER, FRIENDS_SCHEMA, deleteFriends, handleFriends } from './amigos';
import { NOTICE_PROTOCOL, connectNotices, notifier, type BuzonNamespace, type Notify } from './buzon';
import { googleKeys, verifyIdToken, type KeySource } from './token';
import { HANDOFF_SCHEMA, handoff } from './traspaso';

export const PROJECT_ID = 'truco-libre';
/** Al crear la cuenta se traen las monedas del celular, hasta esto (lo local se puede tocar a mano). */
export const IMPORT_MAX_COINS = 2000;
/** Tope de monedas por partidas en un día (desafíos y logros ya tienen su propio límite). */
export const MAX_MATCH_COINS_PER_DAY = 500;
/** XP del pase que se trae del celular al crear la cuenta (unos 10 niveles). */
export const IMPORT_MAX_PASS_XP = 3000;
export { BETA_GIFT };
const MAX_BODY = 64_000;

// --- D1 (solo lo que se usa) ---

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
}

export interface AccountEnv {
  DB?: D1;
  /** Durable Object de los avisos (clase Buzon). Sin él, amigos anda igual y la app pregunta más seguido. */
  BUZON?: BuzonNamespace;
  /** "no" = se terminó la beta: ya no se regala el mazo Fundador. */
  REGALO_FUNDADOR?: string;
}

export const giftOn = (env: AccountEnv): boolean => (env.REGALO_FUNDADOR ?? '').trim().toLowerCase() !== 'no';

export interface Deps {
  keys: KeySource;
  /** En milisegundos. */
  now: () => number;
  /**
   * Trabajo que sigue después de contestar (ctx.waitUntil en el Worker): los avisos al buzón. Así la respuesta no
   * espera al buzón y su demora no deja adivinar si el otro tiene la app abierta. Sin esto (pruebas), se espera.
   */
  defer?: (work: Promise<unknown>) => void;
}

export const defaultDeps: Deps = { keys: () => googleKeys(), now: () => Date.now() };

export const SCHEMA = `CREATE TABLE IF NOT EXISTS cuentas (
  uid TEXT PRIMARY KEY,
  coins INTEGER NOT NULL,
  owned TEXT NOT NULL,
  progress TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT '',
  day_coins INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
)`;

/** Lo que ve la app. */
export interface AccountState {
  coins: number;
  owned: string[];
  progress: Progress;
}

interface Stored extends AccountState {
  day: string;
  dayCoins: number;
  version: number;
}

interface Row {
  coins: number;
  owned: string;
  progress: string;
  day: string;
  day_coins: number;
  version: number;
}

const ready = new WeakMap<D1, Promise<unknown>>();
/** La tabla se crea sola la primera vez (no hace falta correr nada a mano en el panel). */
function ensureSchema(db: D1) {
  let p = ready.get(db);
  if (!p) {
    p = db
      .prepare(SCHEMA)
      .run()
      .then(() => db.prepare(HANDOFF_SCHEMA).run())
      .then(async () => {
        for (const sql of FRIENDS_SCHEMA) await db.prepare(sql).run();
        // Si la columna ya está, D1 contesta "duplicate column": se sigue.
        for (const sql of FRIENDS_ALTER) await db.prepare(sql).run().catch(() => {});
      });
    // Si falla (error pasajero de D1), el próximo pedido vuelve a intentar: no queda roto hasta que se recicle el isolate.
    p.catch(() => ready.delete(db));
    ready.set(db, p);
  }
  return p;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function load(db: D1, uid: string): Promise<Stored | null> {
  const r = await db.prepare('SELECT coins, owned, progress, day, day_coins, version FROM cuentas WHERE uid = ?').bind(uid).first<Row>();
  if (!r) return null;
  const inv = cleanInventory({ coins: r.coins, owned: parseJson(r.owned) });
  return { ...inv, progress: cleanProgress(parseJson(r.progress)), day: r.day, dayCoins: r.day_coins, version: r.version };
}

const view = (s: AccountState): AccountState => ({ coins: s.coins, owned: s.owned, progress: s.progress });

/** Guarda si nadie la cambió mientras tanto (dos celulares a la vez); si no, vuelve a intentar. */
async function mutate(db: D1, uid: string, now: number, json: Out, change: (s: Stored) => Stored | Response): Promise<Stored | Response> {
  for (let i = 0; i < 4; i++) {
    const s = await load(db, uid);
    if (!s) return json(404, { error: 'no hay cuenta' });
    const next = change(s);
    if (next instanceof Response) return next;
    const r = await db
      .prepare(
        'UPDATE cuentas SET coins = ?, owned = ?, progress = ?, day = ?, day_coins = ?, version = version + 1, updated = ? WHERE uid = ? AND version = ?',
      )
      .bind(next.coins, JSON.stringify(next.owned), JSON.stringify(next.progress), next.day, next.dayCoins, now, uid, s.version)
      .run();
    if (r.meta.changes === 1) return next;
  }
  return json(409, { error: 'probá de nuevo' });
}

/** Día del servidor (UTC). */
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * El día de los desafíos: el del jugador si está a un día del UTC (husos horarios), nunca para atrás (si no,
 * cambiando la fecha se podrían volver a cobrar los desafíos).
 */
export function challengeDay(asked: unknown, stored: string, nowMs: number): string {
  const today = utcDay(nowMs);
  let day = today;
  if (typeof asked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asked)) {
    const diff = Math.abs(Date.parse(`${asked}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`));
    if (diff <= 86_400_000) day = asked;
  }
  return stored > day ? stored : day;
}

// --- Respuestas ---

/** Arma las respuestas de un pedido (con los encabezados CORS de su origen). */
type Out = (status: number, data: unknown) => Response;

function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

/** Los avisos, después de contestar (si hay con qué). */
function deferred(notify: Notify, defer?: (work: Promise<unknown>) => void): Notify {
  if (!defer) return notify;
  return (uid, ws) => {
    defer(notify(uid, ws));
    return Promise.resolve();
  };
}

// --- Rutas ---

export async function handleAccount(request: Request, env: AccountEnv, origins: string[], deps: Deps = defaultDeps): Promise<Response> {
  const origin = request.headers.get('Origin');
  const headers = corsHeaders(origin, origins);
  const json: Out = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
  try {
    return await route(request, env, origins, deps, origin, headers, json);
  } catch (e) {
    // Con los encabezados CORS, para que la app vea un error del servidor y no uno de conexión.
    console.error('cuentas', e);
    return json(500, { error: 'error del servidor' });
  }
}

async function route(
  request: Request,
  env: AccountEnv,
  origins: string[],
  deps: Deps,
  origin: string | null,
  headers: Record<string, string>,
  json: Out,
): Promise<Response> {
  if (origin && !origins.includes(origin)) return json(403, { error: 'origen no permitido' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const db = env.DB;
  if (!db) return json(503, { error: 'falta la base de datos (binding DB)' });

  let body: Record<string, unknown> = {};
  if (request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json(413, { error: 'muy grande' });
    const parsed = raw ? parseJson(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json(400, { error: 'JSON inválido' });
    body = parsed as Record<string, unknown>;
  }
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const now = deps.now();

  // El traspaso del login va sin sesión (es para conseguirla).
  if (path === '/cuenta/traspaso' || path === '/cuenta/traspaso/buscar') {
    if (request.method !== 'POST') return json(405, { error: 'solo POST' });
    await ensureSchema(db);
    return handoff(db, path, body, now, json);
  }

  // El WebSocket de avisos: el navegador no deja mandar Authorization, el token viene como segundo subprotocolo.
  if (path === '/cuenta/amigos/avisos') {
    if (!env.BUZON) return json(404, { error: 'sin avisos' });
    if ((request.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') return json(426, { error: 'solo WebSocket' });
    const offered = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(',').map((x) => x.trim());
    const wsToken = offered[0] === NOTICE_PROTOCOL ? (offered[1] ?? '') : '';
    const wsUid = wsToken ? await verifyIdToken(wsToken, PROJECT_ID, deps.keys, now / 1000).catch(() => null) : null;
    if (!wsUid) return json(401, { error: 'sesión vencida o inválida' });
    await ensureSchema(db);
    return connectNotices(env.BUZON, wsUid, request);
  }

  const auth = request.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const uid = token ? await verifyIdToken(token, PROJECT_ID, deps.keys, now / 1000).catch(() => null) : null;
  if (!uid) return json(401, { error: 'sesión vencida o inválida' });

  await ensureSchema(db);

  const gifts = giftOn(env) ? [BETA_GIFT] : [];
  if (path === '/cuenta' && request.method === 'POST') return enter(db, uid, body, now, json, gifts);
  if (path === '/cuenta' && request.method === 'DELETE') {
    await db.prepare('DELETE FROM cuentas WHERE uid = ?').bind(uid).run();
    await deleteFriends(db, uid);
    return json(200, { ok: true });
  }
  if ((path === '/cuenta/amigos' || path.startsWith('/cuenta/amigos/')) && request.method === 'POST')
    return handleFriends(db, uid, path, body, now, json, env.BUZON ? deferred(notifier(env.BUZON, db), deps.defer) : undefined);
  if (path === '/cuenta/hechos' && request.method === 'POST') return facts(db, uid, body, now, json, gifts);
  if (path === '/cuenta/compra' && request.method === 'POST') return purchase(db, uid, body, now, json);
  return json(404, { error: 'no existe' });
}

/** Entrar: la cuenta, o una nueva con lo que tenía el celular (monedas hasta IMPORT_MAX_COINS). */
async function enter(db: D1, uid: string, body: Record<string, unknown>, now: number, json: Out, gifts: string[]): Promise<Response> {
  const existing = await load(db, uid);
  if (existing) {
    if (gifts.every((k) => existing.owned.includes(k))) return json(200, { state: view(existing), created: false });
    const r = await mutate(db, uid, now, json, (s) => ({ ...s, ...grant(s, gifts) }));
    if (r instanceof Response) return r;
    return json(200, { state: view(r), created: false });
  }
  const local = (body.local && typeof body.local === 'object' ? body.local : null) as Record<string, unknown> | null;
  const imported = local ? cleanInventory(local) : { coins: START_COINS, owned: [] };
  const progress = cleanProgress(local?.progress);
  // Del pase se trae poco (lo local se puede tocar): lo de temporada se vuelve a dar según ese nivel.
  progress.pass = cleanPass(progress.pass, IMPORT_MAX_PASS_XP);
  const season = SEASONS.find((x) => x.id === progress.pass.season);
  if (season) progress.pass.level = levelFor(season, progress.pass.xp);
  const store = imported.owned.filter((k) => {
    const item = itemByKey(k);
    return item && forSale(item);
  });
  const inv = grant({ coins: imported.coins, owned: store }, [...(season ? freeItemsUpTo(season, progress.pass.level) : []), ...gifts]);
  const coins = Math.min(inv.coins, IMPORT_MAX_COINS);
  const r = await db
    .prepare(
      'INSERT INTO cuentas (uid, coins, owned, progress, day, day_coins, version, created, updated) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?) ON CONFLICT(uid) DO NOTHING',
    )
    .bind(uid, coins, JSON.stringify(inv.owned), JSON.stringify(progress), '', now, now)
    .run();
  const s = await load(db, uid);
  if (!s) return json(500, { error: 'no se pudo crear la cuenta' });
  return json(200, { state: view(s), created: r.meta.changes === 1 });
}

async function facts(db: D1, uid: string, body: Record<string, unknown>, now: number, json: Out, gifts: string[]): Promise<Response> {
  const list = sanitizeFacts(body.facts);
  const lessons = typeof body.lessons === 'number' && body.lessons >= 0 ? Math.min(5, Math.floor(body.lessons)) : 0;
  let gains: { coins: number; item?: string; text: string }[] = [];
  const r = await mutate(db, uid, now, json, (s) => {
    const date = challengeDay(body.date, s.progress.daily.date, now);
    const applied = applyFacts(s.progress, list, date, lessons);
    const day = utcDay(now);
    const used = s.day === day ? s.dayCoins : 0;
    let room = Math.max(0, MAX_MATCH_COINS_PER_DAY - used);
    gains = [];
    let earned = 0;
    let matchCoins = 0;
    for (const g of applied.gains) {
      let coins = g.coins;
      if (g.source === 'match') {
        coins = Math.min(coins, room);
        room -= coins;
        matchCoins += coins;
      }
      earned += coins;
      if (coins > 0 || g.item) gains.push({ coins, ...(g.item ? { item: g.item } : {}), text: g.text });
    }
    const items = [...applied.gains.flatMap((g) => (g.item ? [g.item] : [])), ...gifts];
    return { ...s, ...grant(s, items), coins: s.coins + earned, progress: applied.progress, day, dayCoins: used + matchCoins };
  });
  if (r instanceof Response) return r;
  return json(200, { state: view(r), gains, accepted: list.length });
}

async function purchase(db: D1, uid: string, body: Record<string, unknown>, now: number, json: Out): Promise<Response> {
  const item = typeof body.kind === 'string' && typeof body.id === 'string' ? findItem(body.kind as ItemKind, body.id) : undefined;
  if (!item) return json(400, { error: 'no existe ese artículo' });
  if (!forSale(item)) return json(400, { error: 'no se vende' });
  const r = await mutate(db, uid, now, json, (s) => {
    const next = buy(s, item);
    if (!next) return json(409, { error: 'no alcanza', state: view(s) });
    return { ...s, ...next };
  });
  if (r instanceof Response) return r;
  return json(200, { state: view(r) });
}
