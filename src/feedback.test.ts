import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushReports, pendingReports, queueReport, sendReport, type Report } from './feedback';
import { initStorage, memoryBackend } from './storage';

const URL = 'https://reportes.example/';
const report = (message: string): Report => ({ message, contact: '', meta: {}, at: '2026-12-10T12:00:00Z' });
const answer = (status: number) => vi.fn(async () => new Response('{}', { status }));

describe('reportes', () => {
  beforeEach(async () => {
    await initStorage(memoryBackend());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('distingue llegó / reintentar / rechazado', async () => {
    vi.stubGlobal('fetch', answer(200));
    expect(await sendReport(report('a'), URL)).toBe('ok');
    vi.stubGlobal('fetch', answer(503));
    expect(await sendReport(report('a'), URL)).toBe('offline');
    vi.stubGlobal('fetch', answer(429));
    expect(await sendReport(report('a'), URL)).toBe('offline');
    vi.stubGlobal('fetch', answer(400));
    expect(await sendReport(report('a'), URL)).toBe('rejected');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await sendReport(report('a'), URL)).toBe('offline');
  });

  it('guarda sin internet y manda al volver', async () => {
    queueReport(report('uno'));
    queueReport(report('dos'));
    expect(pendingReports().map((r) => r.message)).toEqual(['uno', 'dos']);

    // Sigue sin andar: quedan los dos.
    vi.stubGlobal('fetch', answer(503));
    await flushReports(URL);
    expect(pendingReports()).toHaveLength(2);

    const ok = answer(200);
    vi.stubGlobal('fetch', ok);
    await flushReports(URL);
    expect(ok).toHaveBeenCalledTimes(2);
    expect(pendingReports()).toEqual([]);
  });

  it('no manda repetido si se pide dos veces a la vez', async () => {
    queueReport(report('uno'));
    const ok = answer(200);
    vi.stubGlobal('fetch', ok);
    await Promise.all([flushReports(URL), flushReports(URL)]);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(pendingReports()).toEqual([]);
  });

  it('guarda como mucho 20', () => {
    for (let i = 0; i < 25; i++) queueReport(report(String(i)));
    expect(pendingReports()).toHaveLength(20);
    expect(pendingReports()[0].message).toBe('5');
  });
});
