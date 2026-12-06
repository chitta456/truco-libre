import { cardName, cost, power, rankOf, suitOf, type CardId, type Suit } from '../engine';

/** Íconos de palo propios (SVG) para que se vean igual en todos los dispositivos. */
export function SuitIcon({ suit }: { suit: Suit }) {
  return (
    <svg viewBox="0 0 24 24" className="suit-icon" aria-hidden="true">
      {suit === 'oro' && (
        <>
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        </>
      )}
      {suit === 'copa' && <path fill="currentColor" d="M5 2.5h14v3.5a7 7 0 0 1-5.6 6.86V18H17v3.5H7V18h3.6v-5.14A7 7 0 0 1 5 6z" />}
      {suit === 'espada' && (
        <path
          fill="currentColor"
          d="M12 1l2.2 3.2V14.5H9.8V4.2zM6.5 14.5h11v2.3h-11zM10.9 16.8h2.2v4.2h-2.2zM12 20.2a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4z"
        />
      )}
      {suit === 'basto' && (
        <g fill="currentColor" transform="rotate(-28 12 12)">
          <path d="M10.7 23.5h2.6l1.9-17.3a3.2 3.2 0 1 0-6.4 0z" />
          <path d="M14.2 10.2l2.9-1.9.9 1.4-2.9 1.9z" />
          <path d="M10 15.6l-2.9-1.6-.8 1.4 2.9 1.6z" />
        </g>
      )}
    </svg>
  );
}

interface Props {
  id: CardId;
  size?: 'pool' | 'table' | 'hand';
  showCost?: boolean;
  /** Muestra la fuerza (1 a 14) en la esquina. */
  showPower?: boolean;
  used?: boolean;
  /** Marcada para tirar (falta confirmar). */
  chosen?: boolean;
  selectable?: boolean;
  dimmed?: boolean;
  /** Carta que tenés en la mano (en el mazo del truco normal). */
  mine?: boolean;
  tag?: string;
  onClick?: () => void;
}

export function CardView({ id, size = 'pool', showCost, showPower, used, chosen, selectable, dimmed, mine, tag, onClick }: Props) {
  const suit = suitOf(id);
  const classes = ['card', `card-${size}`, `suit-${suit}`];
  if (used) classes.push('used');
  if (selectable) classes.push('selectable');
  if (dimmed) classes.push('dimmed');
  if (chosen) classes.push('chosen');
  if (mine) classes.push('mine');
  const corner = showCost ? cost(id) : showPower ? power(id) : null;
  return (
    <button
      type="button"
      className={classes.join(' ')}
      disabled={!selectable}
      onClick={onClick}
      title={cardName(id) + (showCost ? ` · cuesta ${cost(id)}` : showPower ? ` · fuerza ${power(id)}` : '')}
      aria-label={cardName(id)}
    >
      <span className="card-rank">{rankOf(id)}</span>
      <span className="card-suit">
        <SuitIcon suit={suit} />
      </span>
      {corner !== null && <span className="card-cost">{corner}</span>}
      {tag && <span className="card-tag">{tag}</span>}
    </button>
  );
}

export function EmptySlot({ size = 'table' }: { size?: 'pool' | 'table' | 'hand' }) {
  return <div className={`card card-${size} card-empty`} />;
}
