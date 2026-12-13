import { createContext, useContext, type CSSProperties, type ReactElement } from 'react';
import { cardName, cost, power, rankOf, suitOf, type CardId, type Suit } from '../engine';
import { deckVars, dorsoVars, type DeckLook, type DorsoLook, type DorsoPattern } from '../looks';
import { findItem } from '../shop';
import type { CardStyle } from './prefs';

/** Mazo o dorso definido con datos (los de temporada), o null si es uno dibujado en el código. */
function dataLook<T>(kind: 'mazo' | 'dorso', id: string): T | null {
  return (findItem(kind, id)?.look as T | undefined) ?? null;
}

/** Mazo de las cartas grandes (mesa y mano); lo elige cada uno (tienda / Ajustes). */
export const CardStyleContext = createContext<CardStyle>('dibujado');
/** Dorso de las cartas (de la tienda). */
export const DorsoContext = createContext<string>('rojo');

/** Dibujo del palo en un cuadro de 24 x 24 (color = currentColor). */
function SuitShape({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'oro':
      return (
        <>
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        </>
      );
    case 'copa':
      return <path fill="currentColor" d="M5 2.5h14v3.5a7 7 0 0 1-5.6 6.86V18H17v3.5H7V18h3.6v-5.14A7 7 0 0 1 5 6z" />;
    case 'espada':
      return (
        <path
          fill="currentColor"
          d="M12 1l2.2 3.2V14.5H9.8V4.2zM6.5 14.5h11v2.3h-11zM10.9 16.8h2.2v4.2h-2.2zM12 20.2a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4z"
        />
      );
    case 'basto':
      return (
        <g fill="currentColor" transform="rotate(-28 12 12)">
          <path d="M10.7 23.5h2.6l1.9-17.3a3.2 3.2 0 1 0-6.4 0z" />
          <path d="M14.2 10.2l2.9-1.9.9 1.4-2.9 1.9z" />
          <path d="M10 15.6l-2.9-1.6-.8 1.4 2.9 1.6z" />
        </g>
      );
  }
}

/** Íconos de palo propios (SVG) para que se vean igual en todos los dispositivos. */
export function SuitIcon({ suit }: { suit: Suit }) {
  return (
    <svg viewBox="0 0 24 24" className="suit-icon" aria-hidden="true">
      <SuitShape suit={suit} />
    </svg>
  );
}

/** Pinta "dibujada" (a color, con contorno), en un cuadro de 24 x 24. */
function DrawnPip({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'oro':
      return (
        <g className="pip-oro">
          <circle cx="12" cy="12" r="10.2" className="pip-fill" />
          <circle cx="12" cy="12" r="6.4" className="pip-line" />
          <circle cx="12" cy="12" r="2.2" className="pip-dark" />
        </g>
      );
    case 'copa':
      return (
        <g className="pip-copa">
          <path className="pip-fill" d="M4.5 3h15v3.4a7.5 7.5 0 0 1-5.9 7.3V18.2H17.4v3.6H6.6v-3.6h3.8v-4.5A7.5 7.5 0 0 1 4.5 6.4z" />
          <rect className="pip-gold" x="4.5" y="3" width="15" height="2.4" />
          <rect className="pip-gold" x="6.6" y="19" width="10.8" height="1.6" />
        </g>
      );
    case 'espada':
      return (
        <g className="pip-espada" transform="rotate(-18 12 12)">
          <path className="pip-fill" d="M12 .6l2.1 3.4v10.4H9.9V4z" />
          <rect className="pip-gold" x="6.4" y="14.3" width="11.2" height="2.4" rx="1" />
          <rect className="pip-dark" x="10.9" y="16.7" width="2.2" height="4.2" />
          <circle className="pip-gold" cx="12" cy="21.8" r="1.7" />
        </g>
      );
    case 'basto':
      return (
        <g className="pip-basto" transform="rotate(-24 12 12)">
          <path className="pip-fill" d="M10.5 23.6h3l2-17.4a3.5 3.5 0 1 0-7 0z" />
          <path className="pip-leaf" d="M14.6 9.6l3.4-2.6c.6 1.4.2 2.4-1 2.9z" />
          <path className="pip-leaf" d="M9.4 15.2l-3.5-2.1c-.4 1.4.1 2.4 1.3 2.8z" />
        </g>
      );
  }
}

/** Una pinta en (x, y) del naipe (100 x 150), de tamaño s. */
function pipAt(suit: Suit, x: number, y: number, s: number, key: number | string, drawn: boolean): ReactElement {
  const k = s / 24;
  return (
    <g key={key} transform={`translate(${x - s / 2} ${y - s / 2}) scale(${k})`}>
      {drawn ? <DrawnPip suit={suit} /> : <SuitShape suit={suit} />}
    </g>
  );
}

/** Dónde van las pintas de cada número, como en el naipe español. */
const LAYOUT: Record<number, { s: number; at: [number, number][] }> = {
  1: { s: 50, at: [[50, 75]] },
  2: { s: 28, at: [[50, 44], [50, 106]] },
  3: { s: 26, at: [[50, 40], [50, 75], [50, 110]] },
  4: { s: 24, at: [[33, 46], [67, 46], [33, 104], [67, 104]] },
  5: { s: 23, at: [[33, 44], [67, 44], [50, 75], [33, 106], [67, 106]] },
  6: { s: 20, at: [[32, 42], [68, 42], [32, 75], [68, 75], [32, 108], [68, 108]] },
  7: { s: 19, at: [[32, 40], [68, 40], [50, 57], [32, 75], [68, 75], [32, 110], [68, 110]] },
};

const SKIN = '#f2cfa7';

/** Figuras propias, en un cuadro de 40 x 56. */
function Figure({ rank }: { rank: number }) {
  if (rank === 11)
    return (
      <g>
        <path
          className="fig-main"
          d="M12 55 L35 55 C36 46 35 30 31 18 L30 5 L24.5 11.5 C20.5 11.5 16.5 14.5 13.5 18.5 L5 28.5 C4 31.5 6 34.5 9 34.5 L17 31.5 C17 39.5 13 46.5 12 55 Z"
        />
        <path className="fig-detail" d="M31 18 C33 24 35 30 35 40 L33 40 C32 32 30 26 28 20 Z" />
        <circle cx="20" cy="20" r="1.6" className="fig-ink" />
        <path className="fig-gold" d="M10 31 L22 25 L22.8 26.6 L10.8 32.6 Z" />
      </g>
    );
  if (rank === 12)
    return (
      <g>
        <path className="fig-main" d="M4 56 C5 44 11 35 20 35 C29 35 35 44 36 56 Z" />
        <ellipse cx="20" cy="36" rx="9" ry="3" className="fig-white" />
        <circle cx="20" cy="25" r="7.5" fill={SKIN} className="fig-outline" />
        <path className="fig-white fig-outline" d="M13.5 27 C14.5 36 25.5 36 26.5 27 C24 30 16 30 13.5 27 Z" />
        <path className="fig-gold fig-outline" d="M12 19 L11.5 9 L16 13.5 L20 6.5 L24 13.5 L28.5 9 L28 19 Z" />
        <circle cx="20" cy="12.5" r="1.4" className="fig-jewel" />
      </g>
    );
  // 10: sota
  return (
    <g>
      <path className="fig-main" d="M9 56 L12.5 37 C14.5 33.5 25.5 33.5 27.5 37 L31 56 Z" />
      <ellipse cx="20" cy="34.5" rx="6.5" ry="2.2" className="fig-white" />
      <circle cx="20" cy="26" r="6.5" fill={SKIN} className="fig-outline" />
      <path className="fig-detail fig-outline" d="M12.5 23.5 C12.5 15.5 27.5 15.5 27.5 23.5 Z" />
      <path className="fig-gold" d="M26 19.5 C31.5 13 34 8.5 33.5 3.5 C30.5 8.5 28 13 24.5 18.5 Z" />
    </g>
  );
}

/** Cortes del marco según el palo (las "pintas" del naipe español): oro ninguno, copa 1, espada 2, basto 3. */
const BREAKS: Record<Suit, number> = { oro: 0, copa: 1, espada: 2, basto: 3 };

function frameLine(y: number, breaks: number): string {
  const gap = 5;
  const step = 10;
  const xs: number[] = [7];
  for (let i = 0; i < breaks; i++) {
    const c = 50 + (i - (breaks - 1) / 2) * step;
    xs.push(c - gap / 2, c + gap / 2);
  }
  xs.push(93);
  let d = '';
  for (let i = 0; i < xs.length; i += 2) d += `M${xs[i]} ${y}H${xs[i + 1]}`;
  return d;
}

function DrawnFace({ id, seal }: { id: CardId; seal?: string }) {
  const suit = suitOf(id);
  const rank = rankOf(id);
  const b = BREAKS[suit];
  const layout = LAYOUT[rank];
  return (
    <svg viewBox="0 0 100 150" className="face face-drawn" aria-hidden="true">
      <rect x="0.75" y="0.75" width="98.5" height="148.5" rx="9" className="face-bg" />
      <path className="face-frame" d={`${frameLine(7, b)}${frameLine(143, b)}M7 7V143M93 7V143`} />
      <text x="14" y="27" className="face-index">
        {rank}
      </text>
      <text x="14" y="27" className="face-index" transform="rotate(180 50 75)">
        {rank}
      </text>
      {layout ? (
        <>
          {rank === 1 && <ellipse cx="50" cy="75" rx="31" ry="38" className="face-halo" />}
          {layout.at.map(([x, y], i) => pipAt(suit, x, y, layout.s, i, true))}
        </>
      ) : (
        <>
          <rect x="21" y="31" width="58" height="88" rx="4" className="face-panel" />
          <g transform="translate(24 38) scale(1.3)">
            <Figure rank={rank} />
          </g>
          {pipAt(suit, 66, 106, 20, 'p', true)}
        </>
      )}
      {seal && (
        // Abajo a la izquierda: a la derecha está el número dado vuelta (el 12 llega hasta x≈60).
        <text x="13" y="138" className="face-seal" textLength={Math.min(seal.length * 5.2, 44)} lengthAdjust="spacingAndGlyphs">
          {seal}
        </text>
      )}
    </svg>
  );
}

function ModernFace({ id }: { id: CardId }) {
  const suit = suitOf(id);
  const rank = rankOf(id);
  return (
    <svg viewBox="0 0 100 150" className="face face-modern" aria-hidden="true">
      <rect x="0.75" y="0.75" width="98.5" height="148.5" rx="10" className="face-bg" />
      <text x="11" y="45" className="face-rank">
        {rank}
      </text>
      <g className="face-ink">{pipAt(suit, 24, 62, 20, 's', false)}</g>
      <g className="face-ink face-big">{pipAt(suit, 62, 104, 54, 'b', false)}</g>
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
  className?: string;
  style?: React.CSSProperties;
  /** Dorso encima de la cara: en el reparto la carta llega boca abajo y se da vuelta (lo anima el CSS de .deal). */
  cover?: boolean;
  onClick?: () => void;
}

export function CardView({
  id,
  size = 'pool',
  showCost,
  showPower,
  used,
  chosen,
  selectable,
  dimmed,
  mine,
  tag,
  className,
  style,
  cover,
  onClick,
}: Props) {
  const cardStyle = useContext(CardStyleContext);
  const suit = suitOf(id);
  const big = size !== 'pool';
  const deck = big ? dataLook<DeckLook>('mazo', cardStyle) : null;
  const classes = ['card', `card-${size}`, `suit-${suit}`];
  if (big) classes.push('card-face', `style-${cardStyle}`);
  if (deck) classes.push('deck-data');
  if (used) classes.push('used');
  if (selectable) classes.push('selectable');
  if (dimmed) classes.push('dimmed');
  if (chosen) classes.push('chosen');
  if (mine) classes.push('mine');
  if (className) classes.push(className);
  const corner = showCost ? cost(id) : showPower ? power(id) : null;
  return (
    <button
      type="button"
      className={classes.join(' ')}
      style={deck ? ({ ...deckVars(deck), ...style } as CSSProperties) : style}
      disabled={!selectable}
      onClick={onClick}
      title={cardName(id) + (showCost ? ` · cuesta ${cost(id)}` : showPower ? ` · fuerza ${power(id)}` : '')}
      aria-label={cardName(id)}
    >
      {big ? (
        cardStyle === 'moderno' ? (
          <ModernFace id={id} />
        ) : (
          <DrawnFace id={id} seal={deck?.seal} />
        )
      ) : (
        <>
          <span className="card-rank">{rankOf(id)}</span>
          <span className="card-suit">
            <SuitIcon suit={suit} />
          </span>
        </>
      )}
      {cover && <CardBack className="card-cover" />}
      {corner !== null && <span className="card-cost">{corner}</span>}
      {tag && <span className="card-tag">{tag}</span>}
    </button>
  );
}

export function EmptySlot({ size = 'table' }: { size?: 'pool' | 'table' | 'hand' }) {
  return <div className={`card card-${size} card-empty`} />;
}

/** Dibujos de los dorsos definidos con datos (looks.ts), con las mismas clases que los dibujados. */
function DataPattern({ look }: { look: DorsoLook }) {
  const pattern: DorsoPattern = look.pattern;
  switch (pattern) {
    case 'rombos':
      return <BackPattern dorso="guarda" />;
    case 'franja':
      return <BackPattern dorso="celeste" />;
    case 'gema':
      return <BackPattern dorso="oro" />;
    case 'sello':
      return (
        <>
          <circle cx="10" cy="15" r="5.2" className="back-ring" />
          <text x="10" y="17.4" className="back-text" textAnchor="middle">
            {look.text ?? ''}
          </text>
        </>
      );
    default:
      return <BackPattern dorso="rojo" />;
  }
}

/** Dibujo del dorso arriba del fondo (cuadro de 20 x 30). */
function BackPattern({ dorso }: { dorso: string }) {
  switch (dorso) {
    case 'guarda':
      return <path className="back-line" d="M10 4.5l3.4 5.2L10 15l-3.4-5.3zM10 15l3.4 5.3L10 25.5l-3.4-5.2zM4.5 15h2.1M13.4 15h2.1" />;
    case 'celeste':
      return (
        <>
          <rect x="2.5" y="11" width="15" height="8" className="back-band" />
          <circle cx="10" cy="15" r="2.5" className="back-sun" />
        </>
      );
    case 'oro':
      return (
        <>
          <rect x="4.3" y="4.3" width="11.4" height="21.4" rx="1" className="back-line" />
          <path className="back-gem" d="M10 10.5l2.8 4.5-2.8 4.5-2.8-4.5z" />
        </>
      );
    case 'fileteado':
      return (
        <>
          <path className="back-curl c1" d="M4.6 9.5c-.4-3 2.6-5 4.8-3.4 1.6 1.2.6 3.4-1 2.8" />
          <path className="back-curl c2" d="M15.4 20.5c.4 3-2.6 5-4.8 3.4-1.6-1.2-.6-3.4 1-2.8" />
          <path className="back-curl c3" d="M15.4 9.5c.4-3-2.6-5-4.8-3.4" />
          <path className="back-curl c4" d="M4.6 20.5c-.4 3 2.6 5 4.8 3.4" />
          <path className="back-gem" d="M10 12.5l1.8 2.5-1.8 2.5-1.8-2.5z" />
        </>
      );
    default:
      return <path className="back-line" d="M4 6l12 18M16 6L4 24M10 4v22" />;
  }
}

/** Dorso de carta (las del rival que todavía no tiró). */
export function CardBack({ className, style }: { className?: string; style?: CSSProperties }) {
  const dorso = useContext(DorsoContext);
  const look = dataLook<DorsoLook>('dorso', dorso);
  return (
    <svg
      viewBox="0 0 20 30"
      className={`card-back back-${dorso} ${look ? 'back-data' : ''} ${className ?? ''}`}
      style={look ? ({ ...dorsoVars(look), ...style } as CSSProperties) : style}
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="19" height="29" rx="2.5" className="back-bg" />
      <rect x="2.5" y="2.5" width="15" height="25" rx="1.5" className="back-inner" />
      {look ? <DataPattern look={look} /> : <BackPattern dorso={dorso} />}
    </svg>
  );
}
