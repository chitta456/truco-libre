import type { ReactElement } from 'react';
import type { ReactionId } from '../reactions';

/*
 * Stickers dibujados (SVG propio, sin imágenes), simples y animados con CSS (styles/reactions.css). Cada uno en un
 * cuadro de 64×64. Con prefers-reduced-motion quedan quietos.
 */

function Mate() {
  return (
    <svg viewBox="0 0 64 64" className="stk stk-mate" aria-hidden="true">
      <g className="stk-steam" fill="none" stroke="#f5f5f4" strokeWidth="2.5" strokeLinecap="round" opacity="0.85">
        <path d="M27 18c-3-3 3-5 0-9" />
        <path d="M35 16c-3-3 3-5 0-9" />
      </g>
      <path d="M38 6 L33 30" stroke="#d6d3d1" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 30 Q16 56 32 58 Q48 56 47 30 Z" fill="#8a5a2b" stroke="#3f2a14" strokeWidth="2" />
      <ellipse cx="32" cy="30" rx="15" ry="5" fill="#4d7c0f" stroke="#3f2a14" strokeWidth="2" />
      <path d="M18 40 Q32 46 46 40" fill="none" stroke="#c99a5b" strokeWidth="3" />
      <path d="M22 50 Q32 54 42 50" fill="none" stroke="#c99a5b" strokeWidth="2" opacity="0.7" />
    </svg>
  );
}

function Fosforo() {
  return (
    <svg viewBox="0 0 64 64" className="stk stk-fosforo" aria-hidden="true">
      <rect x="29" y="24" width="6" height="36" rx="2" fill="#f3d9a4" stroke="#8a6a3a" strokeWidth="1.5" transform="rotate(12 32 42)" />
      <ellipse cx="29.5" cy="23" rx="5" ry="6" fill="#b91c1c" transform="rotate(12 32 42)" />
      <g className="stk-flame">
        <path d="M29 4 C38 13 38 20 29 23 C20 20 21 12 29 4 Z" fill="#f59e0b" />
        <path d="M29 11 C33 16 33 19 29 21 C25 19 26 15 29 11 Z" fill="#fde68a" />
      </g>
    </svg>
  );
}

/** Carta con cara: los ojos y la boca cambian según el ánimo. */
function CardFace({ mood }: { mood: 'risa' | 'llanto' }) {
  return (
    <svg viewBox="0 0 64 64" className={`stk stk-card stk-${mood}`} aria-hidden="true">
      <g className="stk-body">
        <rect x="14" y="6" width="36" height="52" rx="5" fill="#fffdf6" stroke="#1c1917" strokeWidth="2.5" />
        <rect x="18" y="10" width="28" height="44" rx="3" fill="none" stroke="#b45309" strokeWidth="1.5" opacity="0.6" />
        {mood === 'risa' ? (
          <>
            <path d="M22 26 q4 -5 8 0" fill="none" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M34 26 q4 -5 8 0" fill="none" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M22 34 Q32 50 42 34 Z" fill="#7f1d1d" stroke="#1c1917" strokeWidth="2" />
            <path d="M26 41 Q32 45 38 41" fill="#f87171" />
            <path className="stk-tear" d="M19 28 q-3 5 0 7 q3 -2 0 -7" fill="#60a5fa" />
            <path className="stk-tear stk-tear2" d="M45 28 q-3 5 0 7 q3 -2 0 -7" fill="#60a5fa" />
          </>
        ) : (
          <>
            <path d="M22 24 l8 3" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M42 24 l-8 3" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="26" cy="31" r="2.5" fill="#1c1917" />
            <circle cx="38" cy="31" r="2.5" fill="#1c1917" />
            <path d="M24 46 Q32 38 40 46" fill="none" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
            <path className="stk-drop" d="M25 35 q-3 5 0 7 q3 -2 0 -7" fill="#60a5fa" />
            <path className="stk-drop stk-drop2" d="M39 35 q-3 5 0 7 q3 -2 0 -7" fill="#60a5fa" />
          </>
        )}
      </g>
    </svg>
  );
}

function Macho() {
  return (
    <svg viewBox="0 0 64 64" className="stk stk-macho" aria-hidden="true">
      <g className="stk-body">
        <rect x="14" y="6" width="36" height="52" rx="5" fill="#fffdf6" stroke="#1d4ed8" strokeWidth="2.5" />
        <path d="M32 12 L35 40 L29 40 Z" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="24" y="40" width="16" height="4" rx="2" fill="#f59e0b" stroke="#92400e" strokeWidth="1" />
        <rect x="30" y="44" width="4" height="8" rx="1.5" fill="#92400e" />
        <text x="18" y="19" fontSize="9" fontWeight="900" fill="#1d4ed8" fontFamily="system-ui, sans-serif">1</text>
      </g>
      <g className="stk-shine" fill="#fde047">
        <path d="M52 8 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" />
        <path d="M10 40 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5 Z" />
      </g>
    </svg>
  );
}

function Saludo() {
  return (
    <svg viewBox="0 0 64 64" className="stk stk-saludo" aria-hidden="true">
      <g className="stk-hat">
        <ellipse cx="32" cy="34" rx="26" ry="7" fill="#3f2a14" />
        <path d="M18 33 Q18 14 32 14 Q46 14 46 33 Z" fill="#57391c" />
        <path d="M18.5 29 Q32 33 45.5 29 L46 33 Q32 37 18 33 Z" fill="#b91c1c" />
      </g>
      <path d="M26 52 q6 6 12 0" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

const STICKERS: Partial<Record<ReactionId, () => ReactElement>> = {
  's:mate': Mate,
  's:fosforo': Fosforo,
  's:risa': () => <CardFace mood="risa" />,
  's:llanto': () => <CardFace mood="llanto" />,
  's:macho': Macho,
  's:saludo': Saludo,
};

export function Sticker({ id }: { id: ReactionId }) {
  const S = STICKERS[id];
  return S ? <S /> : null;
}
