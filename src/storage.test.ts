import { beforeEach, describe, expect, it } from 'vitest';
import { flush, initStorage, memoryBackend, read, readWith, remove, write } from './storage';

describe('storage', () => {
  let b: ReturnType<typeof memoryBackend>;
  beforeEach(async () => {
    b = memoryBackend({
      'truco-libre/v1/prefs': JSON.stringify({ name: 'Ana' }),
      'truco-libre/v1/learn': '["cartas"]',
      'truco-libre/v1/game': '{roto',
      'otra-app/algo': '"x"',
    });
    await initStorage(b);
  });

  it('lee lo guardado con las claves de siempre', () => {
    expect(read<string[]>('learn')).toEqual(['cartas']);
    expect(read('anotador')).toBeNull();
  });

  it('lo roto cuenta como vacío', () => {
    expect(read('game')).toBeNull();
  });

  it('completa con los valores por defecto', () => {
    expect(readWith('prefs', { name: '', tips: false })).toEqual({ name: 'Ana', tips: false });
    expect(readWith('sound', { muted: true })).toEqual({ muted: true });
  });

  it('escribe y borra en el fondo, en orden', async () => {
    write('learn', ['cartas', 'bazas']);
    write('learn', ['cartas', 'bazas', 'truco']);
    remove('prefs');
    await flush();
    expect(b.data.get('truco-libre/v1/learn')).toBe('["cartas","bazas","truco"]');
    expect(b.data.has('truco-libre/v1/prefs')).toBe(false);
    expect(read('prefs')).toBeNull();
    expect(b.data.get('otra-app/algo')).toBe('"x"');
  });

  it('lo leído es una copia', () => {
    const l = read<string[]>('learn')!;
    l.push('truco');
    expect(read('learn')).toEqual(['cartas']);
  });

  it('anda con un fondo asincrónico (como Preferences)', async () => {
    const data = new Map([
      ['truco-libre/version', '3'],
      ['truco-libre/v1/sound', '{"muted":false}'],
    ]);
    await initStorage({
      readAll: async () => new Map(data),
      set: async (k, v) => void data.set(k, v),
      remove: async (k) => void data.delete(k),
    });
    expect(read('sound')).toEqual({ muted: false });
    write('sound', { muted: true });
    await flush();
    expect(data.get('truco-libre/v1/sound')).toBe('{"muted":true}');
  });

  it('2 -> 3: la voz de los cantos se prende una vez y después se respeta si la apagan', async () => {
    const b2 = memoryBackend({ 'truco-libre/version': '2', 'truco-libre/v1/sound': '{"music":false,"voice":false}' });
    await initStorage(b2);
    expect(read('sound')).toEqual({ music: false, voice: true });
    write('sound', { music: false, voice: false });
    await flush();
    await initStorage(b2);
    expect(read('sound')).toEqual({ music: false, voice: false });
  });
});
