import { cardName, cost, rankOf, suitOf, type CardId, type Suit } from '../engine';

export const SUIT_EMOJI: Record<Suit, string> = {
  espada: '🗡️',
  basto: '🪵',
  oro: '🪙',
  copa: '🏆',
};

interface Props {
  id: CardId;
  size?: 'pool' | 'table';
  showCost?: boolean;
  used?: boolean;
  selectable?: boolean;
  dimmed?: boolean;
  tag?: string;
  onClick?: () => void;
}

export function CardView({ id, size = 'pool', showCost, used, selectable, dimmed, tag, onClick }: Props) {
  const suit = suitOf(id);
  const classes = ['card', `card-${size}`, `suit-${suit}`];
  if (used) classes.push('used');
  if (selectable) classes.push('selectable');
  if (dimmed) classes.push('dimmed');
  return (
    <button
      type="button"
      className={classes.join(' ')}
      disabled={!selectable}
      onClick={onClick}
      title={cardName(id) + (showCost ? ` · cuesta ${cost(id)}` : '')}
      aria-label={cardName(id)}
    >
      <span className="card-rank">{rankOf(id)}</span>
      <span className="card-suit">{SUIT_EMOJI[suit]}</span>
      {showCost && <span className="card-cost">{cost(id)}</span>}
      {tag && <span className="card-tag">{tag}</span>}
    </button>
  );
}

export function EmptySlot({ size = 'table' }: { size?: 'pool' | 'table' }) {
  return <div className={`card card-${size} card-empty`} />;
}
