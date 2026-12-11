import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  DEFAULT_LOOK,
  EMPTY_INVENTORY,
  NEW_INVENTORY,
  START_COINS,
  buy,
  findItem,
  keyOf,
  loadInventory,
  owns,
  saveInventory,
  usable,
} from './shop';
import { initStorage, memoryBackend } from './storage';

const rich = { coins: 5000, owned: [] };

describe('tienda', () => {
  it('el catálogo no repite ids y lo de por defecto es gratis', () => {
    const keys = CATALOG.map(keyOf);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [kind, id] of Object.entries(DEFAULT_LOOK)) expect(findItem(kind as never, id)?.price).toBe(0);
  });

  it('con lo de arranque alcanza para lo más barato y nada más', () => {
    const paid = CATALOG.filter((i) => i.price > 0).map((i) => i.price);
    expect(Math.min(...paid)).toBe(START_COINS);
    expect(paid.filter((p) => p <= START_COINS)).toHaveLength(1);
  });

  it('comprar descuenta; sin monedas no se puede; lo gratis se tiene siempre', () => {
    const azul = findItem('mantel', 'azul')!;
    expect(owns(EMPTY_INVENTORY, findItem('mazo', 'moderno')!)).toBe(true);
    expect(owns(EMPTY_INVENTORY, azul)).toBe(false);
    expect(buy(NEW_INVENTORY, azul)).toBeNull();
    const inv = buy(rich, azul)!;
    expect(owns(inv, azul)).toBe(true);
    expect(inv.coins).toBe(5000 - azul.price);
    expect(buy(inv, azul)).toBe(inv);
  });

  it('lo elegido que no se tiene (o no existe) vuelve a lo de por defecto', () => {
    expect(usable(EMPTY_INVENTORY, 'mantel', 'azul')).toBe('verde');
    expect(usable(EMPTY_INVENTORY, 'dorso', 'no-existe')).toBe('rojo');
    expect(usable(EMPTY_INVENTORY, 'mazo', 'moderno')).toBe('moderno');
    const inv = buy(rich, findItem('mantel', 'azul')!)!;
    expect(usable(inv, 'mantel', 'azul')).toBe('azul');
  });

  it('se guarda y lo roto se limpia', async () => {
    await initStorage(
      memoryBackend({ 'truco-libre/version': '2', 'truco-libre/v1/inventory': JSON.stringify({ coins: -5, owned: ['mantel:azul', 3] }) }),
    );
    expect(loadInventory()).toEqual({ coins: 0, owned: ['mantel:azul'] });
    saveInventory({ coins: 10, owned: ['dorso:oro'] });
    expect(loadInventory()).toEqual({ coins: 10, owned: ['dorso:oro'] });
  });

  it('un jugador nuevo arranca con monedas; el que venía de la prueba las recibe y conserva lo comprado', async () => {
    await initStorage(memoryBackend());
    expect(loadInventory()).toEqual(NEW_INVENTORY);
    await initStorage(memoryBackend({ 'truco-libre/v1/inventory': JSON.stringify({ coins: 0, owned: ['dorso:oro'] }) }));
    expect(loadInventory()).toEqual({ coins: START_COINS, owned: ['dorso:oro'] });
  });
});
