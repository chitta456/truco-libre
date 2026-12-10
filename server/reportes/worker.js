/**
 * Reportes de "¿Algo que debamos mejorar?" (Cloudflare Worker, un solo archivo sin dependencias).
 *
 * La app hace POST con { message, contact, meta, at, website? } y esto lo manda por mail con Resend.
 * Secretos del Worker (se cargan en Cloudflare, NUNCA en el repo):
 *   RESEND_API_KEY  clave de Resend
 *   REPORT_TO       mail que recibe los reportes (sin dominio propio, Resend solo deja mandar al de la cuenta)
 * Opcional: REPORT_FROM ('Truco Libre <reportes@dominio>' cuando haya dominio; si no, el de prueba de Resend) y un
 * límite por IP con el binding LIMITER (Rate Limiting de Workers).
 */

export const MAX_BODY = 20_000;
export const MAX_MESSAGE = 2000;
export const MAX_CONTACT = 200;
const MAX_META_KEYS = 20;
const MAX_META_VALUE = 1500;

/** Desde dónde se puede usar (la web y la app de Android/iOS; localhost para probar). */
export const ALLOWED_ORIGINS = [
  'https://chitta456.github.io',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
];

/**
 * Valida lo que llegó. Devuelve el reporte limpio, 'spam' (llenó el campo trampa) o un texto de error.
 * @param {unknown} body
 */
export function parseReport(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'cuerpo inválido';
  const b = /** @type {Record<string, unknown>} */ (body);
  if (typeof b.website === 'string' && b.website.trim()) return 'spam';
  if (typeof b.message !== 'string' || !b.message.trim()) return 'falta el mensaje';
  if (b.message.length > MAX_MESSAGE) return 'mensaje muy largo';
  const contact = b.contact ?? '';
  if (typeof contact !== 'string' || contact.length > MAX_CONTACT) return 'contacto inválido';
  const meta = b.meta ?? {};
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return 'datos inválidos';
  /** @type {Record<string, string>} */
  const cleanMeta = {};
  const entries = Object.entries(meta);
  if (entries.length > MAX_META_KEYS) return 'demasiados datos';
  for (const [k, v] of entries) {
    if (typeof v !== 'string' || k.length > 60) return 'datos inválidos';
    cleanMeta[k] = v.slice(0, MAX_META_VALUE);
  }
  const at = typeof b.at === 'string' ? b.at.slice(0, 40) : '';
  return { message: b.message.trim(), contact: contact.trim(), meta: cleanMeta, at };
}

/** Un mail de contacto si lo parece (para "Responder"). */
export function emailIn(contact) {
  const m = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/.exec(contact);
  return m ? m[0] : null;
}

/**
 * Asunto y texto del mail.
 * @param {{message: string, contact: string, meta: Record<string, string>, at: string}} r
 * @param {string} [country] país de la IP según Cloudflare
 */
export function formatEmail(r, country) {
  const first = r.message.replace(/\s+/g, ' ').slice(0, 60);
  const subject = `Truco Libre · reporte: ${first}${r.message.length > 60 ? '…' : ''}`;
  const lines = [
    r.message,
    '',
    '---',
    `Contacto: ${r.contact || '(no dejó)'}`,
    `Enviado: ${r.at || '?'}${country ? ` · desde ${country}` : ''}`,
    '',
    ...Object.entries(r.meta).map(([k, v]) => `${k}: ${v}`),
  ];
  return { subject, text: lines.join('\n') };
}

function cors(origin) {
  /** @type {Record<string, string>} */
  const h = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  if (origin && ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function reply(status, data, origin) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });
}

/**
 * @param {Request} request
 * @param {{RESEND_API_KEY?: string, REPORT_TO?: string, REPORT_FROM?: string, LIMITER?: {limit(o: {key: string}): Promise<{success: boolean}>}}} env
 * @param {typeof fetch} [send] para los tests
 */
export async function handle(request, env, send = fetch) {
  const origin = request.headers.get('Origin');
  // Sin Origin = no es un navegador (curl, pruebas): se deja. Con Origin, solo los conocidos.
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(403, { error: 'origen no permitido' }, null);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (request.method === 'GET') return reply(200, { ok: true, servicio: 'reportes de Truco Libre' }, origin);
  if (request.method !== 'POST') return reply(405, { error: 'solo POST' }, origin);

  if (env.LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'sin-ip';
    const { success } = await env.LIMITER.limit({ key: ip });
    if (!success) return reply(429, { error: 'muchos reportes seguidos, probá en un rato' }, origin);
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(413, { error: 'muy grande' }, origin);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'JSON inválido' }, origin);
  }
  const r = parseReport(body);
  if (r === 'spam') return reply(200, { ok: true }, origin);
  if (typeof r === 'string') return reply(400, { error: r }, origin);
  if (!env.RESEND_API_KEY || !env.REPORT_TO) return reply(503, { error: 'falta configurar el servidor' }, origin);

  const country = /** @type {{cf?: {country?: string}}} */ (request).cf?.country;
  const { subject, text } = formatEmail(r, country);
  const replyTo = emailIn(r.contact);
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.REPORT_FROM || 'Truco Libre <onboarding@resend.dev>',
      to: [env.REPORT_TO],
      subject,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  if (!res.ok) {
    console.error('Resend', res.status, await res.text());
    return reply(502, { error: 'no se pudo mandar el mail' }, origin);
  }
  return reply(200, { ok: true }, origin);
}

export default {
  /** @param {Request} request @param {any} env */
  fetch: (request, env) => handle(request, env),
};
