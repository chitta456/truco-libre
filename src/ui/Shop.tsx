import { useState, type CSSProperties } from 'react';
import { mantelVars, type MantelLook } from '../looks';
import type { BuyResult } from '../app/useAccount';
import {
  CATALOG,
  KIND_TITLE,
  canAfford,
  forSale,
  owns,
  usable,
  type Inventory,
  type ItemKind,
  type ShopItem,
} from '../shop';
import { CardBack, CardStyleContext, CardView, DorsoContext } from './CardView';
import { Chips } from './controls';
import type { CardStyle, UiPrefs } from './prefs';

type View = 'tienda' | 'inventario';

const VIEWS: { id: View; title: string }[] = [
  { id: 'tienda', title: 'Tienda' },
  { id: 'inventario', title: 'Inventario' },
];

const KINDS: { id: ItemKind; title: string }[] = (['mazo', 'dorso', 'mantel'] as const).map((id) => ({
  id,
  title: KIND_TITLE[id],
}));

/** Lo que se está usando de cada tipo (si algo elegido no se tiene, el de por defecto). */
export function lookOf(prefs: UiPrefs, inv: Inventory): Record<ItemKind, string> {
  return {
    mazo: usable(inv, 'mazo', prefs.cardStyle),
    dorso: usable(inv, 'dorso', prefs.dorso),
    mantel: usable(inv, 'mantel', prefs.mantel),
  };
}

function equip(prefs: UiPrefs, item: ShopItem): UiPrefs {
  if (item.kind === 'mazo') return { ...prefs, cardStyle: item.id as CardStyle };
  if (item.kind === 'dorso') return { ...prefs, dorso: item.id };
  return { ...prefs, mantel: item.id };
}

/** Muestra de un artículo: tres cartas del mazo, tres dorsos, o el mantel con una carta y un dorso. */
export function ItemPreview({ item, look }: { item: ShopItem; look: Record<ItemKind, string> }) {
  if (item.kind === 'mazo')
    return (
      <CardStyleContext.Provider value={item.id as CardStyle}>
        <div className="preview tile-fan" aria-hidden="true">
          {(['3-copa', '1-espada', '12-oro'] as const).map((id) => (
            <CardView key={id} id={id} size="table" />
          ))}
        </div>
      </CardStyleContext.Provider>
    );
  if (item.kind === 'dorso')
    return (
      <DorsoContext.Provider value={item.id}>
        <div className="preview back-fan" aria-hidden="true">
          <CardBack />
          <CardBack />
          <CardBack />
        </div>
      </DorsoContext.Provider>
    );
  return (
    <CardStyleContext.Provider value={look.mazo as CardStyle}>
      <DorsoContext.Provider value={look.dorso}>
        <div
          className="preview mantel-swatch"
          data-mantel={item.id}
          style={item.look ? (mantelVars(item.look as MantelLook) as CSSProperties) : undefined}
          aria-hidden="true"
        >
          <CardBack />
          <CardView id="1-espada" size="table" />
        </div>
      </DorsoContext.Provider>
    </CardStyleContext.Provider>
  );
}

function priceText(item: ShopItem) {
  if (!forSale(item)) return item.unlock?.includes('pase') ? '🎟️ Pase' : '🎁 Regalo';
  return item.price === 0 ? 'Gratis' : `🪙 ${item.price}`;
}

interface Props {
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  inventory: Inventory;
  /** Compra (con cuenta la cobra el servidor). */
  onBuy: (item: ShopItem) => Promise<BuyResult>;
}

/** Personalizar: la tienda (comprar) y el inventario (elegir qué usar). Todo cosmético. */
export function Shop({ prefs, onPrefs, inventory, onBuy }: Props) {
  const [view, setView] = useState<View>('tienda');
  const [kind, setKind] = useState<ItemKind>('mazo');
  const [open, setOpen] = useState<ShopItem | null>(null);
  const look = lookOf(prefs, inventory);
  const items = CATALOG.filter((i) => i.kind === kind && (view === 'tienda' || owns(inventory, i)));

  function tag(item: ShopItem) {
    if (look[item.kind] === item.id) return 'En uso';
    if (owns(inventory, item)) return view === 'tienda' ? 'Ya es tuyo' : 'Usar';
    return priceText(item);
  }

  return (
    <section className="setup-felt shop">
      <div className="shop-head">
        <Chips options={VIEWS} value={view} onChange={setView} />
        <span className="coins" title="Monedas" aria-label={`${inventory.coins} monedas`}>
          🪙 {inventory.coins}
        </span>
      </div>
      <Chips small options={KINDS} value={kind} onChange={setKind} />
      <div className="shop-grid">
        {items.map((item) => {
          const using = look[item.kind] === item.id;
          const mine = owns(inventory, item);
          return (
            <button
              key={item.id}
              type="button"
              className={`shop-item ${using ? 'on' : ''}`}
              aria-pressed={using}
              onClick={() => (view === 'inventario' ? onPrefs(equip(prefs, item)) : setOpen(item))}
            >
              <ItemPreview item={item} look={look} />
              <strong>{item.name}</strong>
              <span className={`shop-tag ${mine ? '' : !forSale(item) ? 'price special' : canAfford(inventory, item) ? 'price' : 'price short'}`}>
                {tag(item)}
              </span>
            </button>
          );
        })}
      </div>
      {open && (
        <ItemSheet
          item={open}
          look={look}
          inventory={inventory}
          onBuy={() => onBuy(open)}
          onUse={() => onPrefs(equip(prefs, open))}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function ItemSheet({
  item,
  look,
  inventory,
  onBuy,
  onUse,
  onClose,
}: {
  item: ShopItem;
  look: Record<ItemKind, string>;
  inventory: Inventory;
  onBuy: () => Promise<BuyResult>;
  onUse: () => void;
  onClose: () => void;
}) {
  const [bought, setBought] = useState(false);
  const [buying, setBuying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function doBuy() {
    setBuying(true);
    setProblem(null);
    const r = await onBuy();
    setBuying(false);
    if (r === 'ok') setBought(true);
    else if (r === 'offline') setProblem('Sin conexión: para comprar con tu cuenta hace falta internet.');
    else if (r === 'error') setProblem('No se pudo comprar. Probá de nuevo en un rato.');
  }
  const mine = owns(inventory, item);
  const using = look[item.kind] === item.id;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={item.name} onClick={onClose}>
      <div className="modal-body item-sheet" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <ItemPreview item={item} look={look} />
        <h2>{item.name}</h2>
        <p>{item.text}</p>
        {bought && <p className="item-done">¡Es tuyo! Ya está en tu inventario.</p>}
        {!mine && !forSale(item) ? (
          <>
            <button type="button" className="gold-btn" disabled>
              No se vende
            </button>
            <p className="field-hint">{item.unlock}.</p>
          </>
        ) : !mine && !canAfford(inventory, item) ? (
          <>
            <button type="button" className="gold-btn" disabled>
              Te faltan 🪙 {item.price - inventory.coins}
            </button>
            <p className="field-hint">Las monedas se ganan jugando: partidas, desafíos del día y logros (en Jugar › Desafíos).</p>
          </>
        ) : !mine ? (
          <>
            <button type="button" className="gold-btn" disabled={buying} onClick={() => void doBuy()}>
              {buying ? 'Comprando…' : `Comprar por ${priceText(item)}`}
            </button>
            {problem && <p className="field-hint item-problem">{problem}</p>}
          </>
        ) : using ? (
          <button type="button" className="gold-btn" onClick={onClose}>
            Lo estás usando
          </button>
        ) : (
          <button
            type="button"
            className="gold-btn"
            onClick={() => {
              onUse();
              onClose();
            }}
          >
            {bought ? 'Usar ahora' : 'Usar'}
          </button>
        )}
      </div>
    </div>
  );
}
