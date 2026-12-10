import { describe, expect, it } from 'vitest';
import { CATALOG, DEFAULT_LOOK, EMPTY_INVENTORY, buy, findItem, keyOf, loadInventory, owns, saveInventory, usable } from './shop';
import { initStorage, memoryBackend } from './storage';

describe('tienda', () => {
  it('el catálogo no repite ids y lo de por defecto es gratis', () => {
    const keys = CATALOG.map(keyOf);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [kind, id] of Object.entries(DEFAULT_LOOK)) expect(findItem(kind as never, id)?.price).toBe(0);
  });

  it('lo gratis se tiene siempre; lo pago, después de comprarlo', () => {
    const azul = findItem('mantel', 'azul')!;
    expect(owns(EMPTY_INVENTORY, findItem('mazo', 'moderno')!)).toBe(true);
    expect(owns(EMPTY_INVENTORY, azul)).toBe(false);
    const inv = buy(EMPTY_INVENTORY, azul)!;
    expect(owns(inv, azul)).toBe(true);
    expect(buy(inv, azul)).toBe(inv);
  });

  it('lo elegido que no se tiene (o no existe) vuelve a lo de por defecto', () => {
    expect(usable(EMPTY_INVENTORY, 'mantel', 'azul')).toBe('verde');
    expect(usable(EMPTY_INVENTORY, 'dorso', 'no-existe')).toBe('rojo');
    expect(usable(EMPTY_INVENTORY, 'mazo', 'moderno')).toBe('moderno');
    const inv = buy(EMPTY_INVENTORY, findItem('mantel', 'azul')!)!;
    expect(usable(inv, 'mantel', 'azul')).toBe('azul');
  });

  it('se guarda y lo roto se limpia', async () => {
    await initStorage(memoryBackend({ 'truco-libre/v1/inventory': JSON.stringify({ coins: -5, owned: ['mantel:azul', 3] }) }));
    expect(loadInventory()).toEqual({ coins: 0, owned: ['mantel:azul'] });
    saveInventory({ coins: 10, owned: ['dorso:oro'] });
    expect(loadInventory()).toEqual({ coins: 10, owned: ['dorso:oro'] });
  });
});
