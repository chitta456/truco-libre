/**
 * Traspaso del login (iPhone, app abierta desde el ícono de la pantalla de inicio): ahí la ventana de Google se abre
 * en Safari, que no comparte nada con la app. La página a la que vuelve Google deja acá el token CIFRADO (la clave
 * la tiene solo la app, viaja en el `state` de Google y nunca llega a este servidor) y la app lo retira una sola vez.
 * Sin sesión: todavía no la hay. Dura 10 minutos.
 */
import type { D1 } from './cuentas';

export const HANDOFF_SCHEMA = `CREATE TABLE IF NOT EXISTS traspasos (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  at INTEGER NOT NULL
)`;

export const HANDOFF_TTL = 10 * 60_000;
const ID = /^[0-9a-f]{32}$/;
const DATA = /^[A-Za-z0-9_-]{16,4000}$/;

type Out = (status: number, data: unknown) => Response;

export async function handoff(db: D1, path: string, body: Record<string, unknown>, now: number, json: Out): Promise<Response> {
  const id = typeof body.id === 'string' ? body.id : '';
  if (!ID.test(id)) return json(400, { error: 'id inválido' });
  await db.prepare('DELETE FROM traspasos WHERE at < ?').bind(now - HANDOFF_TTL).run();
  if (path === '/cuenta/traspaso') {
    const data = typeof body.data === 'string' ? body.data : '';
    if (!DATA.test(data)) return json(400, { error: 'datos inválidos' });
    // El primero que llega queda (nadie más conoce el id).
    await db.prepare('INSERT OR IGNORE INTO traspasos (id, data, at) VALUES (?, ?, ?)').bind(id, data, now).run();
    return json(200, { ok: true });
  }
  const row = await db.prepare('SELECT data FROM traspasos WHERE id = ?').bind(id).first<{ data: string }>();
  if (!row) return json(200, { data: null });
  await db.prepare('DELETE FROM traspasos WHERE id = ?').bind(id).run();
  return json(200, { data: row.data });
}
