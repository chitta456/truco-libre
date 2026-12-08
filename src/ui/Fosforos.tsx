/** Tanteador con fósforos: cuadrados de 5 (4 lados y la diagonal). A 30 se separan malas y buenas. */
interface Props {
  points: number;
  target: number;
}

/** Cada fósforo: de (x1, y1) a (x2, y2), con la cabeza en la punta final. */
const STICKS: [number, number, number, number][] = [
  [4, 21, 4, 4],
  [4, 3, 20, 3],
  [21, 4, 21, 20],
  [20, 21, 4, 21],
  [6, 19, 19, 6],
];

function Square({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 25 25" className="fosforo-sq" aria-hidden="true">
      <rect x="4" y="4" width="17" height="17" className="fosforo-ghost" />
      {STICKS.slice(0, n).map(([x1, y1, x2, y2], i) => (
        <g key={i} className="fosforo">
          <line x1={x1} y1={y1} x2={x2} y2={y2} className="fosforo-palo" />
          <circle cx={x2} cy={y2} r="1.9" className="fosforo-cabeza" />
        </g>
      ))}
    </svg>
  );
}

export function Fosforos({ points, target }: Props) {
  const squares = Math.max(1, Math.ceil(target / 5));
  const items = Array.from({ length: squares }, (_, i) => Math.max(0, Math.min(5, points - i * 5)));
  const split = target === 30;
  return (
    <div className={`fosforos ${split ? 'split' : ''}`} aria-label={`${points} puntos`} role="img">
      {split ? (
        <>
          <div className="fosforos-row">{items.slice(0, 3).map((n, i) => <Square key={i} n={n} />)}</div>
          <div className="fosforos-row buenas">{items.slice(3).map((n, i) => <Square key={i} n={n} />)}</div>
        </>
      ) : (
        <div className="fosforos-row">{items.map((n, i) => <Square key={i} n={n} />)}</div>
      )}
    </div>
  );
}
