import { useState, type ReactNode } from 'react';

/** Un grupo de opciones con su etiqueta dorada y, si hace falta, la explicación de lo elegido abajo. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <h2 className="field-label">{label}</h2>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

/** Opciones excluyentes: fichas en una fila (o en `cols` columnas). La elegida se ve clara sobre el paño. */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  cols,
  className = '',
  small = false,
}: {
  options: readonly { id: T; title: string; text?: string }[];
  value: T;
  onChange: (v: T) => void;
  cols?: number;
  className?: string;
  small?: boolean;
}) {
  const cards = className.includes('picks-cards');
  return (
    <div
      className={`picks ${small ? 'small' : ''} ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}
      role="radiogroup"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className={`pick ${value === o.id ? 'on' : ''}`}
          onClick={() => onChange(o.id)}
        >
          <strong>{o.title}</strong>
          {cards && o.text && <span>{o.text}</span>}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  title,
  text,
  on,
  onChange,
}: {
  title: string;
  text: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch-row" onClick={() => onChange(!on)}>
      <span className="switch-text">
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      <span className={`switch ${on ? 'on' : ''}`} aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

/** Opciones que casi nadie toca: plegadas, con un resumen de cómo están. */
export function More({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`more ${open ? 'open' : ''}`}>
      <button type="button" className="more-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="more-title">Más opciones</span>
        {!open && <span className="more-summary">{summary}</span>}
        <i aria-hidden="true">›</i>
      </button>
      {open && <div className="more-body">{children}</div>}
    </div>
  );
}
