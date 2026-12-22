import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { HEARTBEAT } from './heartbeat';

/** Si peerjs cambia su latido, el servidor propio dejaría de contestarlo sin despertar la sala (y costaría plata). */
it('el latido es letra por letra el que manda la versión instalada de peerjs', () => {
  const root = dirname(createRequire(import.meta.url).resolve('peerjs/package.json'));
  const code = readFileSync(join(root, 'dist/bundler.mjs'), 'utf8');
  const type = /ServerMessageType\["Heartbeat"\] = "(\w+)"|\.Heartbeat="(\w+)"/.exec(code) ?? /\["?Heartbeat"?\]?\s*=\s*"(\w+)"/.exec(code);
  const value = type?.[1] ?? type?.[2];
  expect(value).toBeTruthy();
  expect(JSON.stringify({ type: value })).toBe(HEARTBEAT);
  expect(code).toMatch(/const message = JSON\.stringify\(\{\s*type: \(0, \$[\w$]+\)\.Heartbeat\s*\}\)/);
});
