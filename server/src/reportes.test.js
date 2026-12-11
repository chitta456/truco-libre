import { describe, expect, it, vi } from 'vitest';
import { emailIn, formatEmail, handle, parseReport } from './reportes.js';

const env = { RESEND_API_KEY: 'k', REPORT_TO: 'yo@ejemplo.com' };
const good = { message: '  No me dejó cantar envido  ', contact: 'Ana ana@x.com', meta: { version: '0.1.0 (abc)' }, at: '2026-12-10T12:00:00Z' };
const post = (body, origin = 'https://localhost') =>
  new Request('https://r.example/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const okFetch = () => vi.fn(async () => new Response('{}', { status: 200 }));

describe('reportes', () => {
  it('valida el cuerpo', () => {
    expect(parseReport(null)).toBe('cuerpo inválido');
    expect(parseReport({ message: '   ' })).toBe('falta el mensaje');
    expect(parseReport({ message: 'x'.repeat(2001) })).toBe('mensaje muy largo');
    expect(parseReport({ message: 'hola', meta: { a: 1 } })).toBe('datos inválidos');
    expect(parseReport({ message: 'hola', website: 'http://spam' })).toBe('spam');
    expect(parseReport(good)).toEqual({ message: 'No me dejó cantar envido', contact: 'Ana ana@x.com', meta: good.meta, at: good.at });
  });

  it('arma el mail', () => {
    const r = /** @type {any} */ (parseReport(good));
    const { subject, text } = formatEmail(r, 'AR');
    expect(subject).toBe('Truco Libre · reporte: No me dejó cantar envido');
    expect(text).toContain('Contacto: Ana ana@x.com');
    expect(text).toContain('desde AR');
    expect(text).toContain('version: 0.1.0 (abc)');
    expect(emailIn('Ana ana@x.com')).toBe('ana@x.com');
    expect(emailIn('Ana, 11 5555')).toBeNull();
  });

  it('manda con Resend y contesta con CORS', async () => {
    const send = okFetch();
    const res = await handle(post(good), env, send);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    const sent = JSON.parse(init.body);
    expect(sent.to).toEqual(['yo@ejemplo.com']);
    expect(sent.reply_to).toBe('ana@x.com');
    expect(init.headers.Authorization).toBe('Bearer k');
  });

  it('rechaza orígenes desconocidos, spam silencioso y sin configurar', async () => {
    const send = okFetch();
    expect((await handle(post(good, 'https://otro.com'), env, send)).status).toBe(403);
    expect((await handle(post({ ...good, website: 'x' }), env, send)).status).toBe(200);
    expect((await handle(post('{no'), env, send)).status).toBe(400);
    expect((await handle(post(good), {}, send)).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it('respeta el límite por IP y avisa si Resend falla', async () => {
    const limited = { ...env, LIMITER: { limit: async () => ({ success: false }) } };
    expect((await handle(post(good), limited, okFetch())).status).toBe(429);
    const bad = vi.fn(async () => new Response('nope', { status: 422 }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await handle(post(good), env, bad)).status).toBe(502);
    err.mockRestore();
    const pre = await handle(new Request('https://r.example/', { method: 'OPTIONS', headers: { Origin: 'https://chitta456.github.io' } }), env);
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('https://chitta456.github.io');
  });
});
