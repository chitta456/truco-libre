import { useState, type ReactNode } from 'react';
import { parseCode } from '../net/protocol';
import {
  DEFAULT_BUDGET,
  DEFAULT_CONFIG,
  type AiStyle,
  type BudgetConfig,
  type GameConfig,
  type GameMode,
  type TeamConfig,
} from '../engine';

type Variant = 'original' | 'A' | 'C' | 'AC';
type Rival = 'human' | 'net' | 'calculadora' | 'picara';

const RIVALS: { id: Rival; title: string; text: string }[] = [
  { id: 'human', title: 'Otra persona', text: 'Los dos en este dispositivo, pasándose el celular.' },
  { id: 'calculadora', title: 'Calculadora', text: 'La compu juega con todo calculado. No miente.' },
  { id: 'picara', title: 'Pícara', text: 'La compu calcula, pero a veces miente: canta o declara sin tener.' },
  { id: 'net', title: 'En red', text: 'Otra persona, cada uno en su celular con el código de sala (truco normal).' },
];

const MODES: { id: GameMode; title: string; text: string }[] = [
  { id: 'normal', title: 'Truco normal', text: 'Cartas repartidas al azar.' },
  { id: 'libre', title: 'Elección libre', text: 'Las 40 a la vista: elegís cuál tirar.' },
];

const AI_NAME = 'Computadora';
/** Nombres de la compu en equipos: compañeros y rivales. */
export const AI_PARTNER_NAMES = ['Tito', 'Mabel'];
export const AI_RIVAL_NAMES = ['Pocho', 'Nelly', 'Cacho'];

type Size = 1 | 2 | 3;
const SIZES: { id: Size; title: string; text: string }[] = [
  { id: 1, title: '1 contra 1', text: '' },
  { id: 2, title: '2 contra 2', text: '' },
  { id: 3, title: '3 contra 3', text: '' },
];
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
  /** Última partida por equipos (si la última fue por equipos, arranca con eso elegido). */
  initialTeam: TeamConfig | null;
  onStart: (config: GameConfig) => void;
  onStartTeam: (config: TeamConfig) => void;
  /** Crear una sala para jugar en red. */
  onHost: (config: GameConfig) => void;
  /** Crear una sala de equipos (la compu juega en los lugares que queden libres). */
  onHostTeam: (config: TeamConfig) => void;
  onJoin: (code: string, name: string) => void;
}

export function Setup({ initial, initialTeam, onStart, onStartTeam, onHost, onHostTeam, onJoin }: Props) {
  const base = initial ?? DEFAULT_CONFIG;
  const [names, setNames] = useState<[string, string]>(
    base.ai ? [base.playerNames[0], 'Jugador 2'] : base.playerNames,
  );
  const [variant, setVariant] = useState<Variant>(variantOf(base));
  const [budget, setBudget] = useState<BudgetConfig>(base.budget ?? DEFAULT_BUDGET);
  const [points, setPoints] = useState<Points>(pointsOf(base));
  const [rival, setRival] = useState<Rival>(base.ai ? base.ai.style : 'human');
  // Sin partida anterior arranca en el truco normal.
  const [mode, setMode] = useState<GameMode>(initial ? (initial.mode ?? 'libre') : 'normal');
  const [deck, setDeck] = useState(initial?.mode === 'normal' ? initial.persistentDeck : true);
  const [flor, setFlor] = useState(!!initial?.flor);
  const [size, setSize] = useState<Size>(initialTeam ? initialTeam.size : 1);
  const [pica, setPica] = useState(initialTeam?.picaPica ?? true);
  const normal = mode === 'normal';
  // Por ahora los equipos son en el truco normal.
  const teams = normal && size > 1;
  const [code, setCode] = useState('');
  // Con cartas secretas no se puede jugar en el mismo dispositivo; en red, por ahora solo el truco normal.
  const effRival: Rival =
    normal && rival === 'human' ? 'calculadora' : !normal && rival === 'net' ? 'human' : rival;
  const onNet = effRival === 'net';
  const vsAi = effRival === 'calculadora' || effRival === 'picara';
  const single = vsAi || onNet;
  const parsedCode = parseCode(code);

  const usesBudget = !normal && (variant === 'A' || variant === 'AC');

  function num(key: keyof Omit<BudgetConfig, 'mode'>, value: string) {
    const n = Math.max(3, Math.min(200, Math.round(Number(value) || 0)));
    setBudget((b) => ({ ...b, [key]: n }));
  }

  /** Partida de equipos: vos en el asiento 0 y la compu en el resto (en red, la sala reemplaza a la compu por personas). */
  function teamConfig(style: AiStyle): TeamConfig {
    const n = size * 2;
    let partner = 0;
    let rivalN = 0;
    return {
      size: size as 2 | 3,
      flor,
      persistentDeck: deck,
      target: points === '15' ? 15 : 30,
      picaPica: size === 3 && pica,
      names: Array.from({ length: n }, (_, q) =>
        q === 0 ? names[0].trim() || 'Jugador 1' : q % 2 === 0 ? AI_PARTNER_NAMES[partner++] : AI_RIVAL_NAMES[rivalN++],
      ),
      ai: Array.from({ length: n }, (_, q) => (q === 0 ? null : style)),
    };
  }

  function start() {
    if (teams) {
      if (onNet) onHostTeam(teamConfig('calculadora'));
      else onStartTeam(teamConfig(effRival as AiStyle));
      return;
    }
    const config: GameConfig = {
      playerNames: [names[0].trim() || 'Jugador 1', vsAi ? AI_NAME : onNet ? 'Invitado' : names[1].trim() || 'Jugador 2'],
      ai: vsAi ? { player: 1, style: effRival as AiStyle } : null,
      mode,
      flor: normal && flor,
      budget: usesBudget ? budget : null,
      persistentDeck: normal ? deck : variant === 'C' || variant === 'AC',
      target: points === '6' ? 6 : Number(points),
      exact: points === '6',
    };
    if (onNet) onHost(config);
    else onStart(config);
  }

  /** Crear sala directo (en red, por ahora, solo truco normal: con las opciones de mazo, flor y puntos elegidas). */
  function hostNow() {
    if (teams) return onHostTeam(teamConfig('calculadora'));
    onHost({
      playerNames: [names[0].trim() || 'Jugador 1', 'Invitado'],
      ai: null,
      mode: 'normal',
      flor,
      budget: null,
      persistentDeck: deck,
      target: points === '6' ? 6 : Number(points),
      exact: points === '6',
    });
  }

  function pickRival(r: Rival) {
    // En red solo se juega el truco normal por ahora.
    if (r === 'net') setMode('normal');
    setRival(r);
  }

  const rivals = RIVALS.filter((r) => !normal || r.id !== 'human').map((r) =>
    teams && r.id === 'net'
      ? { ...r, text: 'Cada uno en su celular con el código de sala; la compu completa los lugares libres.' }
      : r,
  );
  const points_ = teams ? POINTS.filter((p) => p.id !== '6') : POINTS;
  const rivalText = rivals.find((r) => r.id === effRival)?.text;
  const sizeText = teams && !onNet ? `Vos con ${size === 2 ? 'un compañero' : 'dos compañeros'} de la compu contra la compu.` : '';

  return (
    <div className="setup">
      <section className="setup-felt">
        <Field label="Juego">
          <Chips
            options={MODES}
            value={mode}
            onChange={setMode}
            className="picks-cards"
          />
        </Field>

        {normal && (
          <Field label="Jugadores" hint={sizeText}>
            <Chips
              options={SIZES}
              value={size}
              onChange={(x) => {
                setSize(x);
                if (x > 1 && points === '6') setPoints('30');
              }}
            />
          </Field>
        )}

        <Field label={teams ? 'Con quién' : 'Rival'} hint={rivalText}>
          <Chips options={rivals} value={effRival} onChange={pickRival} cols={rivals.length === 4 ? 2 : undefined} />
        </Field>

        <Field label={single ? 'Tu nombre' : 'Nombres'}>
          <div className={`names ${single ? 'single' : ''}`}>
            {(single ? [0] : [0, 1]).map((i) => (
              <input
                key={i}
                className="setup-name"
                value={names[i]}
                maxLength={16}
                aria-label={single ? 'Tu nombre' : `Jugador ${i + 1}`}
                placeholder={single ? 'Tu nombre' : `Jugador ${i + 1}`}
                onChange={(e) => {
                  const next: [string, string] = [...names];
                  next[i] = e.target.value;
                  setNames(next);
                }}
              />
            ))}
          </div>
        </Field>

        {normal ? (
          <Field label="Opciones">
            <div className="switches">
              {teams && size === 3 && (
                <Switch
                  title="Pica-pica"
                  text={`Entre 5 y ${points === '15' ? 10 : 25} puntos, una mano de cada dos es de a uno contra el de enfrente.`}
                  on={pica}
                  onChange={setPica}
                />
              )}
              <Switch
                title="Mazo que se gasta"
                text={`Lo que se tira o se muestra no vuelve hasta que quedan menos de ${teams ? size * 6 : 6} cartas.`}
                on={deck}
                onChange={setDeck}
              />
              <Switch title="Flor" text="Tres del mismo palo: vale 3 y anula el envido." on={flor} onChange={setFlor} />
            </div>
          </Field>
        ) : (
          <Field label="Variante">
            <Chips options={VARIANTS} value={variant} onChange={setVariant} cols={2} />
            <p className="field-hint">{VARIANTS.find((v) => v.id === variant)?.text}</p>
            {usesBudget && (
              <div className="budget">
                <Chips
                  options={[
                    { id: 'fixed', title: 'Fijas por mano' },
                    { id: 'recharge', title: 'Con recarga' },
                  ]}
                  value={budget.mode}
                  onChange={(m) => setBudget({ ...budget, mode: m as BudgetConfig['mode'] })}
                  small
                />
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
                <p className="field-hint">
                  Costos: ancho de espada 14 · ancho de basto 13 · 7 de espada 12 · 7 de oro 11 · 3 = 10 · 2 = 9 · ancho
                  de copa/oro 8 · 12 = 7 · 11 = 6 · 10 = 5 · 7 de copa/basto 4 · 6 = 3 · 5 = 2 · 4 = 1.
                </p>
              </div>
            )}
          </Field>
        )}

        <Field label="Puntos" hint={POINTS.find((p) => p.id === points)?.text}>
          <Chips options={points_} value={points} onChange={setPoints} />
        </Field>

        <button type="button" className="primary big gold-btn start-btn" onClick={start}>
          {onNet ? 'Crear sala' : 'Empezar partida'}
        </button>
      </section>

      <section className="setup-felt setup-net">
        <h2 className="field-label">Jugar en red</h2>
        {!onNet && (
          <>
            <button type="button" className="ghost-btn" onClick={hostNow}>
              Crear sala
            </button>
            <p className="field-hint">
              Truco normal{teams ? ` ${size} contra ${size}` : ''}, mazo que se gasta {deck ? 'sí' : 'no'}, flor{' '}
              {flor ? 'sí' : 'no'}, a {points}
              {points === '6' ? ' exacto' : ''}. Para cambiarlo, elegí «En red» en {teams ? 'Con quién' : 'Rival'}.
            </p>
          </>
        )}
        <h3 className="join-title">¿Te pasaron un código?</h3>
        <form
          className="join-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (parsedCode) onJoin(parsedCode, names[0].trim() === 'Jugador 1' ? 'Jugador 2' : names[0].trim() || 'Jugador 2');
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Código de sala"
            aria-label="Código de sala"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={8}
          />
          <button type="submit" className="primary" disabled={!parsedCode}>
            Unirme
          </button>
        </form>
        <p className="field-hint">Entrás con tu nombre de arriba. Las opciones las elige el que crea la sala.</p>
      </section>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <h2 className="field-label">{label}</h2>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

/** Opciones excluyentes: fichas en una fila (o en `cols` columnas). La elegida se ve clara sobre el paño. */
function Chips<T extends string | number>({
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

function Switch({ title, text, on, onChange }: { title: string; text: string; on: boolean; onChange: (v: boolean) => void }) {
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
