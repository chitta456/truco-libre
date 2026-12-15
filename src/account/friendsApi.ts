import type { ChallengeRules, FriendsState, Person } from '../friends';
import { caller, type Result } from './api';

/** Amigos y retos (server/src/amigos.ts). */
export interface FriendsApi {
  /** El estado; además marca "conectado" (y "jugando", con la sala si deja mirar). */
  state(name: string, playing: boolean, watch?: string | null): Promise<Result<FriendsState>>;
  search(q: string): Promise<Result<{ results: Person[] }>>;
  ask(code: string): Promise<Result<{ ok: true; friends?: boolean }>>;
  answer(code: string, accept: boolean): Promise<Result<{ ok: true }>>;
  remove(code: string): Promise<Result<{ ok: true }>>;
  block(code: string): Promise<Result<{ ok: true }>>;
  unblock(code: string): Promise<Result<{ ok: true }>>;
  challenge(code: string, room: string, rules: ChallengeRules): Promise<Result<{ id: string }>>;
  act(id: string, action: 'aceptar' | 'rechazar' | 'cancelar'): Promise<Result<{ ok: true; room?: string }>>;
  result(id: string, n: number, won: boolean): Promise<Result<{ ok: true }>>;
}

export function createFriendsApi(baseUrl: string, token: () => Promise<string | null>, send?: typeof fetch): FriendsApi {
  const call = caller(baseUrl, token, send);
  const post = <T>(path: string, body: unknown) => call<T>('POST', `/amigos${path}`, body);
  return {
    state: (name, playing, watch) => post('', { name, playing, ...(watch ? { watch } : {}) }),
    search: (q) => post('/buscar', { q }),
    ask: (code) => post('/pedir', { code }),
    answer: (code, accept) => post('/responder', { code, accept }),
    remove: (code) => post('/borrar', { code }),
    block: (code) => post('/bloquear', { code }),
    unblock: (code) => post('/desbloquear', { code }),
    challenge: (code, room, rules) => post('/retar', { code, room, ...rules }),
    act: (id, action) => post('/reto', { id, action }),
    result: (id, n, won) => post('/resultado', { id, n, won }),
  };
}
