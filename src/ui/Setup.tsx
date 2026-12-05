import { useState } from 'react';
import { DEFAULT_BUDGET, DEFAULT_CONFIG, type AiStyle, type BudgetConfig, type GameConfig } from '../engine';

type Variant = 'original' | 'A' | 'C' | 'AC';
type Rival = 'human' | 'calculadora' | 'picara';

const RIVALS: { id: Rival; title: string; text: string }[] = [
  { id: 'human', title: 'Otra persona', text: 'Los dos en este dispositivo.' },
  { id: 'calculadora', title: 'Computadora calculadora', text: 'Juega con todo calculado. No miente.' },
  { id: 'picara', title: 'Computadora pícara', text: 'Calcula, pero a veces miente: canta o declara sin tener.' },
];

const AI_NAME = 'Computadora';
type Points = '15' | '30' | '6';

const VARIANTS: { id: Variant; title: string; text: string }[] = [
  { id: 'original', title: 'Original', text: 'Elección libre de las 40 cartas.' },
  { id: 'A', title: 'A · Fichas', text: 'Cada carta cuesta fichas según su fuerza.' },
  { id: 'C', title: 'C · Mazo que se gasta', text: 'Las cartas tiradas no vuelven hasta que se termina el mazo.' },
  { id: 'AC', title: 'A + C', text: 'Fichas y mazo que se gasta.' },
];

const POINTS: { id: Points; title: string; text: string }[] = [
  { id: '15', title: 'A 15', text: '' },
  { id: '30', title: 'A 30', text: '' },
  { id: '6', title: 'A 6 exacto', text: 'Se suma todo al final de la mano; si te pasás, perdés. Sin mazo ni falta envido.' },
];

function variantOf(c: GameConfig): Variant {
  if (c.budget && c.persistentDeck) return 'AC';
  if (c.budget) return 'A';
  if (c.persistentDeck) return 'C';
  return 'original';
}

function pointsOf(c: GameConfig): Points {
  if (c.exact) return '6';
  return c.target === 30 ? '30' : '15';
}

interface Props {
  initial: GameConfig | null;
  onStart: (config: GameConfig) => void;
}

export function Setup({ initial, onStart }: Props) {
  const base = initial ?? DEFAULT_CONFIG;
  const [names, setNames] = useState<[string, string]>(
    base.ai ? [base.playerNames[0], 'Jugador 2'] : base.playerNames,
  );
  const [variant, setVariant] = useState<Variant>(variantOf(base));
  const [budget, setBudget] = useState<BudgetConfig>(base.budget ?? DEFAULT_BUDGET);
  const [points, setPoints] = useState<Points>(pointsOf(base));
  const [rival, setRival] = useState<Rival>(base.ai ? base.ai.style : 'human');
  const vsAi = rival !== 'human';

  const usesBudget = variant === 'A' || variant === 'AC';

  function num(key: keyof Omit<BudgetConfig, 'mode'>, value: string) {
    const n = Math.max(3, Math.min(200, Math.round(Number(value) || 0)));
    setBudget((b) => ({ ...b, [key]: n }));
  }

  function start() {
    onStart({
      playerNames: [names[0].trim() || 'Jugador 1', vsAi ? AI_NAME : names[1].trim() || 'Jugador 2'],
      ai: vsAi ? { player: 1, style: rival as AiStyle } : null,
      budget: usesBudget ? budget : null,
      persistentDeck: variant === 'C' || variant === 'AC',
      target: points === '6' ? 6 : Number(points),
      exact: points === '6',
    });
  }

  return (
    <div className="setup">
      <section className="panel">
        <h2>Rival</h2>
        <div className="options options-row">
          {RIVALS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`option ${rival === r.id ? 'selected' : ''}`}
              onClick={() => setRival(r.id)}
            >
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>{vsAi ? 'Tu nombre' : 'Jugadores'}</h2>
        <div className="names">
          {(vsAi ? [0] : [0, 1]).map((i) => (
            <label key={i} className={`name-input p${i}`}>
              <span>{vsAi ? 'Vos' : `Jugador ${i + 1}`}</span>
              <input
                value={names[i]}
                maxLength={16}
                onChange={(e) => {
                  const next: [string, string] = [...names];
                  next[i] = e.target.value;
                  setNames(next);
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Variante</h2>
        <div className="options">
          {VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`option ${variant === v.id ? 'selected' : ''}`}
              onClick={() => setVariant(v.id)}
            >
              <strong>{v.title}</strong>
              <span>{v.text}</span>
            </button>
          ))}
        </div>

        {usesBudget && (
          <div className="budget">
            <div className="segmented">
              <button
                type="button"
                className={budget.mode === 'fixed' ? 'selected' : ''}
                onClick={() => setBudget({ ...budget, mode: 'fixed' })}
              >
                Fijas por mano
              </button>
              <button
                type="button"
                className={budget.mode === 'recharge' ? 'selected' : ''}
                onClick={() => setBudget({ ...budget, mode: 'recharge' })}
              >
                Con recarga
              </button>
            </div>
            {budget.mode === 'fixed' ? (
              <div className="fields">
                <label>
                  Fichas por mano
                  <input type="number" min={3} value={budget.perHand} onChange={(e) => num('perHand', e.target.value)} />
                </label>
              </div>
            ) : (
              <div className="fields">
                <label>
                  Iniciales
                  <input type="number" min={3} value={budget.start} onChange={(e) => num('start', e.target.value)} />
                </label>
                <label>
                  Recarga por mano
                  <input type="number" min={3} value={budget.recharge} onChange={(e) => num('recharge', e.target.value)} />
                </label>
                <label>
                  Tope
                  <input type="number" min={3} value={budget.cap} onChange={(e) => num('cap', e.target.value)} />
                </label>
              </div>
            )}
            <p className="hint">
              Costos: ancho de espada 14 · ancho de basto 13 · 7 de espada 12 · 7 de oro 11 · 3 = 10 · 2 = 9 · ancho
              de copa/oro 8 · 12 = 7 · 11 = 6 · 10 = 5 · 7 de copa/basto 4 · 6 = 3 · 5 = 2 · 4 = 1.
            </p>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Puntos</h2>
        <div className="options options-row">
          {POINTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`option ${points === p.id ? 'selected' : ''}`}
              onClick={() => setPoints(p.id)}
            >
              <strong>{p.title}</strong>
              {p.text && <span>{p.text}</span>}
            </button>
          ))}
        </div>
      </section>

      <button type="button" className="primary big" onClick={start}>
        Empezar partida
      </button>
    </div>
  );
}
