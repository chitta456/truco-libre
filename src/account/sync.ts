import { applyFacts, cleanProgress, type Facts } from '../rewards';
import { cleanInventory } from '../shop';
import { read, write } from '../storage';
import type { AccountState, Api } from './api';

/**
 * La cuenta en este celular: quién entró y lo que todavía no llegó al servidor. Mientras hay cuenta, las monedas,
 * compras y progreso del celular son una copia de los del servidor (más lo pendiente); sin internet se sigue
 * jugando y los premios se mandan después.
 */
export interface SavedAccount {
  uid: string;
  name: string;
  /** Ya se entró al servidor alguna vez (si no, falta crear la cuenta o traerla). */
  synced: boolean;
  /** Manos y partidas que todavía no llegaron. */
  pending: Facts[];
  /** Hay algo para mandar aunque no haya hechos nuevos (logro de lecciones). */
  poke?: boolean;
}

const MAX_PENDING = 300;
const BATCH = 50;

export function loadAccount(): SavedAccount | null {
  const a = read<SavedAccount>('account');
  if (!a || typeof a !== 'object' || typeof a.uid !== 'string' || !a.uid) return null;
  return {
    uid: a.uid,
    name: typeof a.name === 'string' ? a.name : '',
    synced: a.synced === true,
    pending: Array.isArray(a.pending) ? a.pending.slice(-MAX_PENDING) : [],
    poke: a.poke === true,
  };
}

export const saveAccount = (a: SavedAccount | null): void => write('account', a);

/** Suma hechos a lo pendiente (sin repetir). */
export function queue(a: SavedAccount, facts: Facts[]): SavedAccount {
  const keys = new Set(a.pending.map((f) => f.key));
  const fresh = facts.filter((f) => !keys.has(f.key));
  return { ...a, pending: [...a.pending, ...fresh].slice(-MAX_PENDING) };
}

/** Lo que se muestra: lo del servidor más lo que todavía no llegó (calculado igual que allá). */
export function withPending(raw: AccountState, pending: Facts[], date: string, lessons: number): AccountState {
  // Lo del servidor puede venir de un Worker más viejo que la app (sin el pase, por ejemplo): se completa siempre.
  const state = { ...cleanInventory(raw), progress: cleanProgress(raw.progress) };
  if (!pending.length) return state;
  const { progress, gains } = applyFacts(state.progress, pending, date, lessons);
  const owned = [...new Set([...state.owned, ...gains.flatMap((g) => (g.item ? [g.item] : []))])];
  return { coins: state.coins + gains.reduce((a, g) => a + g.coins, 0), owned, progress };
}

export interface SyncResult {
  /** Se entró al servidor (en esta vuelta o antes). */
  synced: boolean;
  /** Claves de lo que llegó (sacarlas de pendientes). */
  sent: Set<string>;
  poked: boolean;
  /** Lo último que dijo el servidor (null si no se pudo hablar). */
  state: AccountState | null;
  created?: boolean;
  offline: boolean;
  error?: string;
}

/**
 * Lleva al servidor lo que falta: entrar (creando la cuenta con lo del celular si no existe) y los premios
 * pendientes. get() se vuelve a leer en cada vuelta: lo que se agregue mientras tanto también sale.
 */
export async function sync(
  get: () => SavedAccount,
  local: () => AccountState,
  api: Api,
  date: () => string,
  lessons: () => number,
): Promise<SyncResult> {
  const out: SyncResult = { synced: get().synced, sent: new Set(), poked: false, state: null, offline: false };
  if (!out.synced) {
    const r = await api.enter(local());
    if (!r.ok) return { ...out, offline: r.offline, error: r.offline ? undefined : (r.error ?? 'error') };
    out.synced = true;
    out.state = r.data.state;
    out.created = r.data.created;
  }
  for (let round = 0; round < 20; round++) {
    const a = get();
    const batch = a.pending.filter((f) => !out.sent.has(f.key)).slice(0, BATCH);
    if (!batch.length && (!a.poke || out.poked)) break;
    const r = await api.facts(batch, date(), lessons());
    if (!r.ok) return { ...out, offline: r.offline, error: r.offline ? undefined : (r.error ?? 'error') };
    out.state = r.data.state;
    out.poked = true;
    for (const f of batch) out.sent.add(f.key);
  }
  return out;
}

/** La cuenta después de una vuelta de sync (con lo que se haya agregado mientras tanto). */
export function afterSync(a: SavedAccount, r: SyncResult): SavedAccount {
  return { ...a, synced: a.synced || r.synced, pending: a.pending.filter((f) => !r.sent.has(f.key)), poke: r.poked ? false : a.poke };
}
