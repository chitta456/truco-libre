import type { Facts, Gain, Progress } from '../rewards';

/** Lo que guarda el servidor de cada cuenta. */
export interface AccountState {
  coins: number;
  owned: string[];
  progress: Progress;
}

export type Result<T> =
  | { ok: true; data: T }
  /** offline: sin internet o el servidor no anda (se reintenta). */
  | { ok: false; offline: boolean; status: number; error?: string; message?: string; state?: AccountState };

export interface Api {
  enter(local: AccountState): Promise<Result<{ state: AccountState; created: boolean }>>;
  facts(facts: Facts[], date: string, lessons: number): Promise<Result<{ state: AccountState; gains: Gain[] }>>;
  buy(kind: string, id: string): Promise<Result<{ state: AccountState }>>;
  remove(): Promise<Result<{ ok: true }>>;
}

type Send = typeof fetch;
export type Call = <T>(method: 'POST' | 'DELETE', path: string, body?: unknown) => Promise<Result<T>>;

/** Una llamada al Worker (/cuenta…) con el token de Firebase. */
export function caller(baseUrl: string, token: () => Promise<string | null>, send: Send = (...a) => fetch(...a)): Call {
  return async function call<T>(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<Result<T>> {
    if (!baseUrl) return { ok: false, offline: true, status: 0 };
    let t: string | null;
    try {
      t = await token();
    } catch {
      return { ok: false, offline: true, status: 0 };
    }
    if (!t) return { ok: false, offline: false, status: 401, error: 'sin sesión' };
    try {
      const res = await send(baseUrl + path, {
        method,
        headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) return { ok: true, data: data as T };
      return {
        ok: false,
        offline: res.status >= 500 || res.status === 429,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : undefined,
        message: typeof data.message === 'string' ? data.message : undefined,
        state: data.state as AccountState | undefined,
      };
    } catch {
      return { ok: false, offline: true, status: 0 };
    }
  };
}

/** Las llamadas al Worker (/cuenta…), con el token de Firebase. */
export function createApi(baseUrl: string, token: () => Promise<string | null>, send: Send = (...a) => fetch(...a)): Api {
  const call = caller(baseUrl, token, send);
  return {
    enter: (local) => call('POST', '', { local }),
    facts: (facts, date, lessons) => call('POST', '/hechos', { facts, date, lessons }),
    buy: (kind, id) => call('POST', '/compra', { kind, id }),
    remove: () => call('DELETE', ''),
  };
}
