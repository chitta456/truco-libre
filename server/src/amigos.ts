/**
 * Amigos (14/12/2026): perfil público (nombre de Personalizar + código de amigo), pedidos de amistad, bloqueos, retos
 * a partidas 1 contra 1 y ganadas/perdidas entre amigos. Sin chat. La partida en sí sigue siendo P2P: el que reta
 * abre una sala y el servidor solo le pasa el código al retado si acepta.
 *
 * Rutas (dentro de /cuenta, con el token de Firebase; todas POST):
 *   /cuenta/amigos              { name, playing } -> FriendsState (la app pregunta cada tanto; también marca "conectado").
 *                               Con el buzón (BUZON) trae push: true y la app abre el WebSocket de avisos.
 *   GET /cuenta/amigos/avisos   el WebSocket de avisos (server/src/buzon.ts; lo atiende cuentas.ts)
 *   /cuenta/amigos/buscar       { q } -> { results: Person[] }
 *   /cuenta/amigos/pedir        { code }        pedir amistad (si el otro ya te había pedido, quedan amigos)
 *   /cuenta/amigos/responder    { code, accept }
 *   /cuenta/amigos/borrar       { code }        borra la amistad o el pedido que mandaste
 *   /cuenta/amigos/bloquear     { code }        y desbloquear { code }
 *   /cuenta/amigos/retar        { code, room, points, flor } -> { id }
 *     (409 si el otro ya te retó y su reto sigue pendiente: se acepta el suyo)
 *   /cuenta/amigos/reto         { id, action: 'aceptar' | 'rechazar' | 'cancelar' } -> { room? }
 *   /cuenta/amigos/resultado    { id, n, won }  la partida n de ese reto (revanchas: 2, 3…)
 */
import {
  CHALLENGE_TTL_MS,
  MAX_FRIENDS,
  ONLINE_MS,
  SEARCH_MIN,
  cleanName,
  cleanRules,
  parseFriendCode,
  randomFriendCode,
  searchKey,
  type ChallengeStatus,
  type Friend,
  type FriendsState,
  type Person,
} from '../../src/friends';
import { parseCode } from '../../src/net/protocol';
import type { Notify } from './buzon';
import type { D1 } from './cuentas';

type Out = (status: number, data: unknown) => Response;

export const FRIENDS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS perfiles (
  uid TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  busca TEXT NOT NULL,
  visto INTEGER NOT NULL DEFAULT 0,
  jugando INTEGER NOT NULL DEFAULT 0
)`,
  // a pidió, b contesta. estado: 'pedido' | 'amigos'.
  `CREATE TABLE IF NOT EXISTS amistades (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  estado TEXT NOT NULL,
  desde INTEGER NOT NULL,
  PRIMARY KEY (a, b)
)`,
  'CREATE INDEX IF NOT EXISTS amistades_b ON amistades (b)',
  'CREATE TABLE IF NOT EXISTS bloqueos (uid TEXT NOT NULL, otro TEXT NOT NULL, PRIMARY KEY (uid, otro))',
  `CREATE TABLE IF NOT EXISTS retos (
  id TEXT PRIMARY KEY,
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  sala TEXT NOT NULL,
  puntos INTEGER NOT NULL,
  flor INTEGER NOT NULL,
  estado TEXT NOT NULL,
  creado INTEGER NOT NULL
)`,
  'CREATE INDEX IF NOT EXISTS retos_para ON retos (para, estado)',
  'CREATE INDEX IF NOT EXISTS retos_de ON retos (de, creado)',
  `CREATE TABLE IF NOT EXISTS partidas_amigos (
  reto TEXT NOT NULL,
  n INTEGER NOT NULL,
  ganador TEXT NOT NULL,
  perdedor TEXT NOT NULL,
  PRIMARY KEY (reto, n)
)`,
  'CREATE INDEX IF NOT EXISTS partidas_ganador ON partidas_amigos (ganador)',
  'CREATE INDEX IF NOT EXISTS partidas_perdedor ON partidas_amigos (perdedor)',
];

/**
 * Columnas agregadas después (la tabla ya existía): se intentan agregar al arrancar y, si ya están, falla y se sigue.
 * sala: la sala que se puede mirar (la partida en red que estás jugando, si deja mirar), solo para tus amigos.
 */
export const FRIENDS_ALTER = [
  'ALTER TABLE perfiles ADD COLUMN sala TEXT',
  // ws: 1 mientras tiene el WebSocket de avisos abierto (lo escribe su buzón al entrar y al irse).
  'ALTER TABLE perfiles ADD COLUMN ws INTEGER NOT NULL DEFAULT 0',
];

/** La marca de "conectado" se escribe como mucho cada esto (cada escritura cuenta en el plan gratis de D1). */
const SEEN_EVERY_MS = 45_000;
/**
 * Con el WebSocket abierto el "conectado" lo lleva el buzón (ws = 1); "visto" se renueva solo cada tanto, por si el
 * buzón no pudo anotar que se fue: pasado WS_FRESH_MS sin renovar, deja de contar.
 */
const WS_SEEN_EVERY_MS = 20 * 60_000;
const WS_FRESH_MS = 30 * 60_000;

/** Conectado: con el WebSocket de avisos abierto, o preguntó hace poco (sin avisos). */
const isOnline = (p: { visto: number; ws: number | null }, now: number) =>
  (p.ws === 1 && p.visto >= now - WS_FRESH_MS) || p.visto >= now - ONLINE_MS;
/** Retos por minuto que puede mandar uno (para que no se use para molestar). */
const MAX_CHALLENGES_PER_MIN = 5;
const MAX_MATCHES_PER_CHALLENGE = 100;

interface Profile {
  uid: string;
  codigo: string;
  nombre: string;
  visto: number;
  jugando: number;
  sala: string | null;
  ws: number | null;
}

const profileByUid = (db: D1, uid: string) =>
  db.prepare('SELECT uid, codigo, nombre, visto, jugando, sala, ws FROM perfiles WHERE uid = ?').bind(uid).first<Profile>();
const profileByCode = (db: D1, code: string) =>
  db.prepare('SELECT uid, codigo, nombre, visto, jugando, sala, ws FROM perfiles WHERE codigo = ?').bind(code).first<Profile>();

const person = (p: { codigo: string; nombre: string }): Person => ({ code: p.codigo, name: p.nombre });

async function blockedEither(db: D1, a: string, b: string): Promise<boolean> {
  const r = await db.prepare('SELECT 1 AS x FROM bloqueos WHERE (uid = ? AND otro = ?) OR (uid = ? AND otro = ?)').bind(a, b, b, a).first();
  return !!r;
}

async function friendship(db: D1, a: string, b: string) {
  return db
    .prepare('SELECT a, b, estado FROM amistades WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)')
    .bind(a, b, b, a)
    .first<{ a: string; b: string; estado: string }>();
}

const removeFriendship = (db: D1, a: string, b: string) =>
  db.prepare('DELETE FROM amistades WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)').bind(a, b, b, a).run();

/** Un reto pendiente que ya pasó su tiempo cuenta como vencido. */
const statusOf = (estado: string, creado: number, now: number): ChallengeStatus =>
  estado === 'pendiente' && creado < now - CHALLENGE_TTL_MS ? 'vencido' : (estado as ChallengeStatus);

/** Crea el perfil (con un código nuevo) o actualiza el nombre, la marca de conectado y la sala para mirar. */
async function touchProfile(db: D1, uid: string, name: string, playing: boolean, room: string | null, now: number): Promise<Profile> {
  const p = await profileByUid(db, uid);
  const sala = playing ? room : null;
  if (!p) {
    for (let i = 0; i < 8; i++) {
      const code = randomFriendCode();
      const r = await db
        .prepare('INSERT INTO perfiles (uid, codigo, nombre, busca, visto, jugando, sala) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
        .bind(uid, code, name, searchKey(name), now, playing ? 1 : 0, sala)
        .run();
      if (r.meta.changes === 1) return { uid, codigo: code, nombre: name, visto: now, jugando: playing ? 1 : 0, sala, ws: 0 };
      const again = await profileByUid(db, uid);
      if (again) return again;
    }
    throw new Error('no se pudo crear el código de amigo');
  }
  const changedName = p.nombre !== name;
  const changedPlaying = p.jugando !== (playing ? 1 : 0);
  const changedRoom = (p.sala ?? null) !== sala;
  const every = p.ws === 1 ? WS_SEEN_EVERY_MS : SEEN_EVERY_MS;
  if (changedName || changedPlaying || changedRoom || p.visto < now - every) {
    await db
      .prepare('UPDATE perfiles SET nombre = ?, busca = ?, visto = ?, jugando = ?, sala = ? WHERE uid = ?')
      .bind(name, searchKey(name), now, playing ? 1 : 0, sala, uid)
      .run();
    return { ...p, nombre: name, visto: now, jugando: playing ? 1 : 0, sala };
  }
  return p;
}

async function stateOf(db: D1, me: Profile, now: number): Promise<FriendsState> {
  const rows = (
    await db
      .prepare(
        `SELECT f.a, f.b, f.estado, p.codigo, p.nombre, p.visto, p.jugando, p.sala, p.ws FROM amistades f
         JOIN perfiles p ON p.uid = CASE WHEN f.a = ? THEN f.b ELSE f.a END
         WHERE f.a = ? OR f.b = ? ORDER BY p.busca`,
      )
      .bind(me.uid, me.uid, me.uid)
      .all<{ a: string; b: string; estado: string; codigo: string; nombre: string; visto: number; jugando: number; sala: string | null; ws: number | null }>()
  ).results;
  const record = new Map<string, { won: number; lost: number }>();
  const games = (
    await db
      .prepare('SELECT ganador, perdedor, COUNT(*) AS c FROM partidas_amigos WHERE ganador = ? OR perdedor = ? GROUP BY ganador, perdedor')
      .bind(me.uid, me.uid)
      .all<{ ganador: string; perdedor: string; c: number }>()
  ).results;
  for (const g of games) {
    const other = g.ganador === me.uid ? g.perdedor : g.ganador;
    const r = record.get(other) ?? { won: 0, lost: 0 };
    if (g.ganador === me.uid) r.won += Number(g.c);
    else r.lost += Number(g.c);
    record.set(other, r);
  }
  const friends: Friend[] = [];
  const received: Person[] = [];
  const sent: Person[] = [];
  for (const r of rows) {
    const other = r.a === me.uid ? r.b : r.a;
    const online = isOnline(r, now);
    const playing = online && r.jugando === 1;
    if (r.estado === 'amigos')
      friends.push({
        ...person(r),
        online,
        playing,
        ...(record.get(other) ?? { won: 0, lost: 0 }),
        ...(playing && r.sala ? { watch: r.sala } : {}),
      });
    else if (r.a === me.uid) sent.push(person(r));
    else received.push(person(r));
  }
  const blocked = (
    await db
      .prepare('SELECT p.codigo, p.nombre FROM bloqueos k JOIN perfiles p ON p.uid = k.otro WHERE k.uid = ? ORDER BY p.busca')
      .bind(me.uid)
      .all<{ codigo: string; nombre: string }>()
  ).results.map(person);
  const challenges = (
    await db
      .prepare(
        `SELECT r.id, r.puntos, r.flor, p.codigo, p.nombre FROM retos r JOIN perfiles p ON p.uid = r.de
         WHERE r.para = ? AND r.estado = 'pendiente' AND r.creado >= ? ORDER BY r.creado DESC LIMIT 5`,
      )
      .bind(me.uid, now - CHALLENGE_TTL_MS)
      .all<{ id: string; puntos: number; flor: number; codigo: string; nombre: string }>()
  ).results.map((r) => ({ id: r.id, ...person(r), points: r.puntos === 30 ? (30 as const) : (15 as const), flor: r.flor === 1 }));
  const last = await db
    .prepare(
      `SELECT r.id, r.estado, r.creado, p.codigo, p.nombre FROM retos r JOIN perfiles p ON p.uid = r.para
       WHERE r.de = ? ORDER BY r.creado DESC LIMIT 1`,
    )
    .bind(me.uid)
    .first<{ id: string; estado: string; creado: number; codigo: string; nombre: string }>();
  return {
    me: person(me),
    friends,
    received,
    sent,
    blocked,
    challenges,
    mine: last ? { id: last.id, ...person(last), status: statusOf(last.estado, last.creado, now) } : null,
  };
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * notify: avisa por el buzón (sin buzón no avisa y la app pregunta más seguido). No se avisa al bloquear: bloquear
 * no le cuenta nada al otro.
 */
export async function handleFriends(
  db: D1,
  uid: string,
  path: string,
  body: Record<string, unknown>,
  now: number,
  json: Out,
  notify?: Notify,
): Promise<Response> {
  const tell: Notify = notify ?? (() => Promise.resolve());
  if (path === '/cuenta/amigos') {
    const name = cleanName(body.name);
    if (!name) return json(400, { error: 'nombre', message: 'Poné un nombre de 2 a 20 letras en Personalizar.' });
    const room = typeof body.watch === 'string' ? parseCode(body.watch) : null;
    const me = await touchProfile(db, uid, name, body.playing === true, room, now);
    const state = await stateOf(db, me, now);
    return json(200, notify ? { ...state, push: true } : state);
  }

  const me = await profileByUid(db, uid);
  if (!me) return json(409, { error: 'sin perfil' });
  const target = async () => {
    const code = parseFriendCode(body.code);
    const p = code ? await profileByCode(db, code) : null;
    return p && p.uid !== uid ? p : null;
  };

  switch (path) {
    case '/cuenta/amigos/buscar': {
      const q = typeof body.q === 'string' ? searchKey(body.q).slice(0, 20) : '';
      if (q.length < SEARCH_MIN) return json(200, { results: [] });
      const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const results = (
        await db
          .prepare(
            `SELECT p.codigo, p.nombre FROM perfiles p WHERE p.busca LIKE ? ESCAPE '\\' AND p.uid != ?
             AND NOT EXISTS (SELECT 1 FROM bloqueos k WHERE (k.uid = p.uid AND k.otro = ?) OR (k.uid = ? AND k.otro = p.uid))
             ORDER BY p.busca LIMIT 10`,
          )
          .bind(like, uid, uid, uid)
          .all<{ codigo: string; nombre: string }>()
      ).results.map(person);
      return json(200, { results });
    }

    case '/cuenta/amigos/pedir': {
      const other = await target();
      if (!other) return json(404, { error: 'no existe', message: 'No hay nadie con ese código.' });
      // Si hay un bloqueo se contesta igual que si se hubiera mandado: no se avisa que te bloquearon.
      if (await blockedEither(db, uid, other.uid)) return json(200, { ok: true });
      const f = await friendship(db, uid, other.uid);
      if (f?.estado === 'amigos') return json(200, { ok: true });
      if (f && f.a === other.uid) {
        await db.prepare("UPDATE amistades SET estado = 'amigos', desde = ? WHERE a = ? AND b = ?").bind(now, other.uid, uid).run();
        await tell(other.uid, other.ws);
        return json(200, { ok: true, friends: true });
      }
      if (f) return json(200, { ok: true });
      const count = await db.prepare('SELECT COUNT(*) AS c FROM amistades WHERE a = ? OR b = ?').bind(uid, uid).first<{ c: number }>();
      if (Number(count?.c ?? 0) >= MAX_FRIENDS) return json(409, { error: 'lleno', message: `Podés tener hasta ${MAX_FRIENDS} amigos.` });
      await db.prepare("INSERT INTO amistades (a, b, estado, desde) VALUES (?, ?, 'pedido', ?) ON CONFLICT DO NOTHING").bind(uid, other.uid, now).run();
      await tell(other.uid, other.ws);
      return json(200, { ok: true });
    }

    case '/cuenta/amigos/responder': {
      const other = await target();
      if (!other) return json(404, { error: 'no existe' });
      if (body.accept === true) {
        const u = await db.prepare("UPDATE amistades SET estado = 'amigos', desde = ? WHERE a = ? AND b = ? AND estado = 'pedido'").bind(now, other.uid, uid).run();
        if (u.meta.changes === 1) await tell(other.uid, other.ws);
      } else await db.prepare("DELETE FROM amistades WHERE a = ? AND b = ? AND estado = 'pedido'").bind(other.uid, uid).run();
      return json(200, { ok: true });
    }

    case '/cuenta/amigos/borrar': {
      const other = await target();
      if (!other) return json(404, { error: 'no existe' });
      const removed = await removeFriendship(db, uid, other.uid);
      // Solo si había algo (si no, cualquiera con tu código podría hacerte preguntar una y otra vez).
      if (removed.meta.changes > 0) await tell(other.uid, other.ws);
      return json(200, { ok: true });
    }

    case '/cuenta/amigos/bloquear': {
      const other = await target();
      if (!other) return json(404, { error: 'no existe' });
      await db.prepare('INSERT INTO bloqueos (uid, otro) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(uid, other.uid).run();
      await removeFriendship(db, uid, other.uid);
      await db
        .prepare("UPDATE retos SET estado = 'cancelado' WHERE estado = 'pendiente' AND ((de = ? AND para = ?) OR (de = ? AND para = ?))")
        .bind(uid, other.uid, other.uid, uid)
        .run();
      return json(200, { ok: true });
    }

    case '/cuenta/amigos/desbloquear': {
      const other = await target();
      if (!other) return json(404, { error: 'no existe' });
      await db.prepare('DELETE FROM bloqueos WHERE uid = ? AND otro = ?').bind(uid, other.uid).run();
      return json(200, { ok: true });
    }

    case '/cuenta/amigos/retar': {
      const other = await target();
      const room = parseCode(typeof body.room === 'string' ? body.room : '');
      const rules = cleanRules(body);
      if (!other || !room || !rules) return json(400, { error: 'datos' });
      const f = await friendship(db, uid, other.uid);
      if (f?.estado !== 'amigos' || (await blockedEither(db, uid, other.uid))) return json(403, { error: 'no son amigos' });
      const recent = await db.prepare('SELECT COUNT(*) AS c FROM retos WHERE de = ? AND creado >= ?').bind(uid, now - 60_000).first<{ c: number }>();
      if (Number(recent?.c ?? 0) >= MAX_CHALLENGES_PER_MIN) return json(429, { error: 'muchos retos', message: 'Esperá un minuto para retar de nuevo.' });
      // Si el otro ya te retó, no se lo puede retar (0.1.1: los dos avisos se pisaban): se acepta el suyo. En una sola
      // sentencia, así si los dos retan a la vez entra uno solo.
      const id = newId();
      const added = await db
        .prepare(
          `INSERT INTO retos (id, de, para, sala, puntos, flor, estado, creado) SELECT ?, ?, ?, ?, ?, ?, 'pendiente', ?
           WHERE NOT EXISTS (SELECT 1 FROM retos WHERE de = ? AND para = ? AND estado = 'pendiente' AND creado >= ?)`,
        )
        .bind(id, uid, other.uid, room, rules.points, rules.flor ? 1 : 0, now, other.uid, uid, now - CHALLENGE_TTL_MS)
        .run();
      if (!added.meta.changes) return json(409, { error: 'te retó', message: `${other.nombre} ya te está retando: aceptá su reto.` });
      // Un reto por vez: los anteriores que no contestaron se cancelan (si la misma cuenta reta dos veces a la vez, queda
      // el último; con "id <> ?" se cancelaban los dos).
      await db
        .prepare("UPDATE retos SET estado = 'cancelado' WHERE de = ? AND estado = 'pendiente' AND rowid < (SELECT rowid FROM retos WHERE id = ?)")
        .bind(uid, id)
        .run();
      await tell(other.uid, other.ws);
      return json(200, { id });
    }

    case '/cuenta/amigos/reto': {
      const id = typeof body.id === 'string' ? body.id : '';
      const r = await db.prepare('SELECT id, de, para, sala, estado, creado FROM retos WHERE id = ?').bind(id).first<{
        id: string;
        de: string;
        para: string;
        sala: string;
        estado: string;
        creado: number;
      }>();
      if (!r || (r.de !== uid && r.para !== uid)) return json(404, { error: 'no existe' });
      const status = statusOf(r.estado, r.creado, now);
      const action = body.action;
      if (action === 'cancelar' && r.de === uid) {
        if (status === 'pendiente') {
          await db.prepare("UPDATE retos SET estado = 'cancelado' WHERE id = ?").bind(id).run();
          await tell(r.para);
        }
        return json(200, { ok: true });
      }
      if ((action === 'aceptar' || action === 'rechazar') && r.para === uid) {
        if (status !== 'pendiente') return json(409, { error: status, message: status === 'vencido' ? 'El reto se venció.' : 'El reto ya no está.' });
        const next = action === 'aceptar' ? 'aceptado' : 'rechazado';
        const u = await db.prepare("UPDATE retos SET estado = ? WHERE id = ? AND estado = 'pendiente'").bind(next, id).run();
        if (u.meta.changes !== 1) return json(409, { error: 'ya no está', message: 'El reto ya no está.' });
        await tell(r.de);
        return json(200, action === 'aceptar' ? { ok: true, room: r.sala } : { ok: true });
      }
      return json(400, { error: 'acción' });
    }

    case '/cuenta/amigos/resultado': {
      const id = typeof body.id === 'string' ? body.id : '';
      const n = body.n;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_MATCHES_PER_CHALLENGE || typeof body.won !== 'boolean')
        return json(400, { error: 'datos' });
      const r = await db.prepare('SELECT de, para, estado FROM retos WHERE id = ?').bind(id).first<{ de: string; para: string; estado: string }>();
      if (!r || r.estado !== 'aceptado' || (r.de !== uid && r.para !== uid)) return json(404, { error: 'no existe' });
      const other = r.de === uid ? r.para : r.de;
      // La primera que llega vale (las dos puntas mandan la misma partida).
      await db
        .prepare('INSERT INTO partidas_amigos (reto, n, ganador, perdedor) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
        .bind(id, n, body.won ? uid : other, body.won ? other : uid)
        .run();
      return json(200, { ok: true });
    }
  }
  return json(404, { error: 'no existe' });
}

/** Al borrar la cuenta: el perfil, las amistades, los bloqueos, los retos y las partidas entre amigos. */
export async function deleteFriends(db: D1, uid: string): Promise<void> {
  await db.prepare('DELETE FROM perfiles WHERE uid = ?').bind(uid).run();
  await db.prepare('DELETE FROM amistades WHERE a = ? OR b = ?').bind(uid, uid).run();
  await db.prepare('DELETE FROM bloqueos WHERE uid = ? OR otro = ?').bind(uid, uid).run();
  await db.prepare('DELETE FROM retos WHERE de = ? OR para = ?').bind(uid, uid).run();
  await db.prepare('DELETE FROM partidas_amigos WHERE ganador = ? OR perdedor = ?').bind(uid, uid).run();
}
