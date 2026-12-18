import { describe, expect, it } from 'vitest';
import { deployedBuild, isStale } from './webUpdate';

const BASE = 'https://chitta456.github.io/truco-libre/';
const answer = (status: number, body: string) => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('la web se pone al día sola', () => {
  it('lee el commit de version.json, al lado de la página y sin caché', async () => {
    let asked: [string, RequestInit | undefined] | null = null;
    const send = (async (url: string, init?: RequestInit) => {
      asked = [url, init];
      return new Response(JSON.stringify({ build: 'abc1234', version: '0.1.0' }));
    }) as unknown as typeof fetch;
    expect(await deployedBuild(send, BASE)).toBe('abc1234');
    expect(asked![0]).toBe(`${BASE}version.json`);
    expect(asked![1]).toMatchObject({ cache: 'no-store' });
    // Con tiempo límite: un pedido colgado no deja de preguntar para siempre.
    expect(asked![1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('si no se puede saber, no hay versión (y no se recarga)', async () => {
    expect(await deployedBuild(answer(404, 'no'), BASE)).toBeNull();
    expect(await deployedBuild(answer(200, 'no es json'), BASE)).toBeNull();
    expect(await deployedBuild(answer(200, '{"build":"<script>"}'), BASE)).toBeNull();
    expect(await deployedBuild(answer(200, 'null'), BASE)).toBeNull();
    expect(await deployedBuild((async () => { throw new TypeError('sin internet'); }) as unknown as typeof fetch, BASE)).toBeNull();
  });

  it('recarga solo si la publicada es otra', () => {
    expect(isStale('abc1234', 'def5678')).toBe(true);
    expect(isStale('abc1234', 'abc1234')).toBe(false);
    expect(isStale('abc1234', null)).toBe(false);
    expect(isStale('local', 'def5678')).toBe(false);
  });
});
