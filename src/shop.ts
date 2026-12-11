import type { DeckLook, DorsoLook, MantelLook } from './looks';
import { unlockText } from './pass';
import { SEASONS } from './seasons';
import { read, write } from './storage';

/**
 * Tienda e inventario (dic 2026). Por ahora todo es cosmético y local: cada uno ve sus cosas (en red el otro no ve
 * tu mazo ni tu mantel). Las monedas se ganan jugando (rewards.ts); más adelante también mirando un video (si el
 * jugador quiere) o comprándolas.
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
  /** Cómo se consigue lo que no se vende (pase de temporada o regalo). */
  unlock?: string;
  /** Colores y dibujo de los artículos definidos con datos (los de temporada; ver looks.ts). */
  look?: DeckLook | DorsoLook | MantelLook;
}

/** Con lo que arranca un jugador nuevo: alcanza justo para lo más barato (así conoce la tienda el primer día). */
export const START_COINS = 300;

const STORE: readonly ShopItem[] = [
  { kind: 'mazo', id: 'dibujado', name: 'Clásico', text: 'El naipe español de siempre, dibujado.', price: 0 },
  { kind: 'mazo', id: 'moderno', name: 'Moderno', text: 'Limpio: número grande y el palo.', price: 0 },
  { kind: 'mazo', id: 'antiguo', name: 'Antiguo', text: 'Papel gastado y tintas de almacén de ramos generales.', price: 600 },
  { kind: 'mazo', id: 'acuarela', name: 'Acuarela', text: 'Colores suaves, pintados a mano.', price: 800 },
  { kind: 'mazo', id: 'noche', name: 'Nocturno', text: 'Cartas oscuras con pintas que brillan.', price: 1200 },
  { kind: 'mazo', id: 'lujo', name: 'De lujo', text: 'Marfil con filete de oro.', price: 2000 },

  { kind: 'dorso', id: 'rojo', name: 'Rojo clásico', text: 'El de toda la vida.', price: 0 },
  { kind: 'dorso', id: 'azul', name: 'Azul', text: 'El mismo dibujo, en azul.', price: 300 },
  { kind: 'dorso', id: 'guarda', name: 'Guarda verde', text: 'Rombos en verde y crema.', price: 500 },
  { kind: 'dorso', id: 'celeste', name: 'Celeste y blanco', text: 'Franjas con un sol en el medio.', price: 700 },
  { kind: 'dorso', id: 'oro', name: 'Negro y oro', text: 'Negro con doble filete dorado.', price: 1000 },
  { kind: 'dorso', id: 'fileteado', name: 'Fileteado', text: 'Volutas de colores, como en los carros porteños.', price: 1500 },

  { kind: 'mantel', id: 'verde', name: 'Paño verde', text: 'La mesa de siempre.', price: 0 },
  { kind: 'mantel', id: 'azul', name: 'Paño azul', text: 'Azul noche.', price: 400 },
  { kind: 'mantel', id: 'bordo', name: 'Paño bordó', text: 'Rojo vino, de club.', price: 600 },
  { kind: 'mantel', id: 'grafito', name: 'Grafito', text: 'Gris casi negro: las cartas resaltan.', price: 800 },
  { kind: 'mantel', id: 'cuero', name: 'Cuero', text: 'Cuero curtido con costura.', price: 1200 },
  { kind: 'mantel', id: 'bodegon', name: 'Mantel de bodegón', text: 'Cuadros rojos, como en la cantina.', price: 1800 },
];

/** Todo: lo de la tienda y lo de las temporadas (que no se vende: sale del pase o es un regalo). */
export const CATALOG: readonly ShopItem[] = [
  ...STORE,
  ...SEASONS.flatMap((s) => s.items.map((i): ShopItem => ({ ...i, price: 0, unlock: unlockText(s, i.kind, i.id) }))),
];

export const KIND_TITLE: Record<ItemKind, string> = { mazo: 'Cartas', dorso: 'Dorsos', mantel: 'Manteles' };

/** Lo que se usa si no hay nada elegido (o si lo elegido no se tiene). */
export const DEFAULT_LOOK: Record<ItemKind, string> = { mazo: 'dibujado', dorso: 'rojo', mantel: 'verde' };

export const keyOf = (item: Pick<ShopItem, 'kind' | 'id'>): string => `${item.kind}:${item.id}`;

export function findItem(kind: ItemKind, id: string): ShopItem | undefined {
  return CATALOG.find((i) => i.kind === kind && i.id === id);
}

/** Un artículo por su clave ('dorso:beta'). */
export const itemByKey = (key: string): ShopItem | undefined => CATALOG.find((i) => keyOf(i) === key);

export interface Inventory {
  /** Monedas. */
  coins: number;
  /** Lo comprado, como 'mantel:azul'. Lo gratis se tiene siempre aunque no esté. */
  owned: string[];
}

export const EMPTY_INVENTORY: Inventory = { coins: 0, owned: [] };
/** El de un jugador nuevo. */
export const NEW_INVENTORY: Inventory = { coins: START_COINS, owned: [] };

export function owns(inv: Inventory, item: ShopItem): boolean {
  return (item.price === 0 && !item.unlock) || inv.owned.includes(keyOf(item));
}

/** Se puede comprar con monedas (lo de temporada no). */
export const forSale = (item: ShopItem): boolean => !item.unlock;

/** Suma artículos (premios del pase, regalos) sin repetir. */
export function grant(inv: Inventory, keys: string[]): Inventory {
  const fresh = keys.filter((k) => !inv.owned.includes(k));
  return fresh.length ? { ...inv, owned: [...inv.owned, ...fresh] } : inv;
}

export function canAfford(inv: Inventory, item: ShopItem): boolean {
  return inv.coins >= item.price;
}

/** Inventario nuevo con la compra hecha, o null si no alcanza. Comprar algo que ya se tiene no cambia nada. */
export function buy(inv: Inventory, item: ShopItem): Inventory | null {
  if (owns(inv, item)) return inv;
  if (!forSale(item) || !canAfford(inv, item)) return null;
  return {
    coins: inv.coins - item.price,
    owned: [...inv.owned, keyOf(item)],
  };
}

/** El id elegido si existe y se tiene; si no, el de por defecto. */
export function usable(inv: Inventory, kind: ItemKind, id: string | undefined): string {
  const item = id ? findItem(kind, id) : undefined;
  return item && owns(inv, item) ? item.id : DEFAULT_LOOK[kind];
}

/** Un inventario armado con lo que se pueda rescatar (sin monedas negativas ni cosas que no existen). */
export function cleanInventory(raw: unknown, fallback: Inventory = EMPTY_INVENTORY): Inventory {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const inv = raw as Partial<Record<keyof Inventory, unknown>>;
  const coins = typeof inv.coins === 'number' && Number.isFinite(inv.coins) && inv.coins >= 0 ? Math.floor(inv.coins) : 0;
  const keys = new Set(CATALOG.map(keyOf));
  const owned = Array.isArray(inv.owned) ? inv.owned.filter((k): k is string => typeof k === 'string' && keys.has(k)) : [];
  return { coins, owned: [...new Set(owned)] };
}

export function loadInventory(): Inventory {
  return cleanInventory(read('inventory'), NEW_INVENTORY);
}

export const saveInventory = (inv: Inventory): void => write('inventory', inv);

/** Suma (o resta) monedas. */
export const addCoins = (inv: Inventory, n: number): Inventory => ({ ...inv, coins: Math.max(0, inv.coins + n) });
