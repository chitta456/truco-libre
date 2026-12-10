import { readWith, write } from './storage';

/**
 * Tienda e inventario (dic 2026). Por ahora todo es cosmético y local: cada uno ve sus cosas (en red el otro no ve
 * tu mazo ni tu mantel). Mientras la prueban amigos y familia las monedas son infinitas (UNLIMITED_COINS).
 */

export type ItemKind = 'mazo' | 'dorso' | 'mantel';

export interface ShopItem {
  kind: ItemKind;
  /** Único dentro de su tipo (es lo que se guarda en prefs: cardStyle, dorso, mantel). */
  id: string;
  name: string;
  text: string;
  /** 0 = viene con el juego. */
  price: number;
}

/** Prueba: todos tienen monedas infinitas (comprar no descuenta). */
export const UNLIMITED_COINS = true;

export const CATALOG: readonly ShopItem[] = [
  { kind: 'mazo', id: 'dibujado', name: 'Clásico', text: 'El naipe español de siempre, dibujado.', price: 0 },
  { kind: 'mazo', id: 'moderno', name: 'Moderno', text: 'Limpio: número grande y el palo.', price: 0 },
  { kind: 'mazo', id: 'antiguo', name: 'Antiguo', text: 'Papel gastado y tintas de almacén de ramos generales.', price: 300 },
  { kind: 'mazo', id: 'acuarela', name: 'Acuarela', text: 'Colores suaves, pintados a mano.', price: 400 },
  { kind: 'mazo', id: 'noche', name: 'Nocturno', text: 'Cartas oscuras con pintas que brillan.', price: 600 },
  { kind: 'mazo', id: 'lujo', name: 'De lujo', text: 'Marfil con filete de oro.', price: 900 },

  { kind: 'dorso', id: 'rojo', name: 'Rojo clásico', text: 'El de toda la vida.', price: 0 },
  { kind: 'dorso', id: 'azul', name: 'Azul', text: 'El mismo dibujo, en azul.', price: 150 },
  { kind: 'dorso', id: 'guarda', name: 'Guarda verde', text: 'Rombos en verde y crema.', price: 250 },
  { kind: 'dorso', id: 'celeste', name: 'Celeste y blanco', text: 'Franjas con un sol en el medio.', price: 350 },
  { kind: 'dorso', id: 'oro', name: 'Negro y oro', text: 'Negro con doble filete dorado.', price: 500 },
  { kind: 'dorso', id: 'fileteado', name: 'Fileteado', text: 'Volutas de colores, como en los carros porteños.', price: 700 },

  { kind: 'mantel', id: 'verde', name: 'Paño verde', text: 'La mesa de siempre.', price: 0 },
  { kind: 'mantel', id: 'azul', name: 'Paño azul', text: 'Azul noche.', price: 200 },
  { kind: 'mantel', id: 'bordo', name: 'Paño bordó', text: 'Rojo vino, de club.', price: 300 },
  { kind: 'mantel', id: 'grafito', name: 'Grafito', text: 'Gris casi negro: las cartas resaltan.', price: 400 },
  { kind: 'mantel', id: 'cuero', name: 'Cuero', text: 'Cuero curtido con costura.', price: 600 },
  { kind: 'mantel', id: 'bodegon', name: 'Mantel de bodegón', text: 'Cuadros rojos, como en la cantina.', price: 800 },
];

export const KIND_TITLE: Record<ItemKind, string> = { mazo: 'Cartas', dorso: 'Dorsos', mantel: 'Manteles' };

/** Lo que se usa si no hay nada elegido (o si lo elegido no se tiene). */
export const DEFAULT_LOOK: Record<ItemKind, string> = { mazo: 'dibujado', dorso: 'rojo', mantel: 'verde' };

export const keyOf = (item: Pick<ShopItem, 'kind' | 'id'>): string => `${item.kind}:${item.id}`;

export function findItem(kind: ItemKind, id: string): ShopItem | undefined {
  return CATALOG.find((i) => i.kind === kind && i.id === id);
}

export interface Inventory {
  /** Monedas (con UNLIMITED_COINS no se usan). */
  coins: number;
  /** Lo comprado, como 'mantel:azul'. Lo gratis se tiene siempre aunque no esté. */
  owned: string[];
}

export const EMPTY_INVENTORY: Inventory = { coins: 0, owned: [] };

export function owns(inv: Inventory, item: ShopItem): boolean {
  return item.price === 0 || inv.owned.includes(keyOf(item));
}

export function canAfford(inv: Inventory, item: ShopItem): boolean {
  return UNLIMITED_COINS || inv.coins >= item.price;
}

/** Inventario nuevo con la compra hecha, o null si no alcanza. Comprar algo que ya se tiene no cambia nada. */
export function buy(inv: Inventory, item: ShopItem): Inventory | null {
  if (owns(inv, item)) return inv;
  if (!canAfford(inv, item)) return null;
  return {
    coins: UNLIMITED_COINS ? inv.coins : inv.coins - item.price,
    owned: [...inv.owned, keyOf(item)],
  };
}

/** El id elegido si existe y se tiene; si no, el de por defecto. */
export function usable(inv: Inventory, kind: ItemKind, id: string | undefined): string {
  const item = id ? findItem(kind, id) : undefined;
  return item && owns(inv, item) ? item.id : DEFAULT_LOOK[kind];
}

export function loadInventory(): Inventory {
  const inv = readWith('inventory', EMPTY_INVENTORY);
  return {
    coins: typeof inv.coins === 'number' && inv.coins >= 0 ? inv.coins : 0,
    owned: Array.isArray(inv.owned) ? inv.owned.filter((k): k is string => typeof k === 'string') : [],
  };
}

export const saveInventory = (inv: Inventory): void => write('inventory', inv);
