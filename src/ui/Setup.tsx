import { useState } from 'react';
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
  { id: 'human', title: 'Otra persona', text: 'Los dos en este dispositivo.' },
  { id: 'calculadora', title: 'Calculadora', text: 'La compu juega con todo calculado. No miente.' },
  { id: 'picara', title: 'Pícara', text: 'La compu calcula, pero a veces miente: canta o declara sin tener.' },
  { id: 'net', title: 'En red', text: 'Otra persona, cada uno en su celular o compu (truco normal).' },
];

const MODES: { id: GameMode; title: string; text: string }[] = [
  { id: 'normal', title: 'Truco normal', text: 'Cartas repartidas al azar. Contra la compu o en red.' },
  { id: 'libre', title: 'Elección libre', text: 'Las 40 cartas a la vista: elegís cuál tirar.' },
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

  return (
    <div className="setup">
      <section className="panel">
        <h2>Juego</h2>
        <div className="options options-row options-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`option ${mode === m.id ? 'selected' : ''}`}
              onClick={() => setMode(m.id)}
            >
              <strong>{m.title}</strong>
              <span>{m.text}</span>
            </button>
          ))}
        </div>
      </section>

      {normal && (
        <section className="panel">
          <h2>Jugadores</h2>
          <div className="options options-row">
            {SIZES.map((x) => (
              <button
                key={x.id}
                type="button"
                className={`option ${size === x.id ? 'selected' : ''}`}
                onClick={() => {
                  setSize(x.id);
                  if (x.id > 1 && points === '6') setPoints('30');
                }}
              >
                <strong>{x.title}</strong>
              </button>
            ))}
          </div>
          {teams && !onNet && (
            <p className="hint">Vos con {size === 2 ? 'un compañero' : 'dos compañeros'} de la compu contra la compu.</p>
          )}
        </section>
      )}

      <section className="panel">
        <h2>{teams ? 'Con quién' : 'Rival'}</h2>
        <div className={`options options-row ${rivals.length % 2 === 0 ? 'options-2' : ''}`}>
          {rivals.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`option ${effRival === r.id ? 'selected' : ''}`}
              onClick={() => pickRival(r.id)}
            >
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>{single ? 'Tu nombre' : 'Jugadores'}</h2>
        <div className="names">
          {(single ? [0] : [0, 1]).map((i) => (
            <label key={i} className={`name-input p${i}`}>
              <span>{single ? 'Vos' : `Jugador ${i + 1}`}</span>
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

      {normal ? (
        <section className="panel">
          <h2>Opciones</h2>
          <div className="toggles">
            {teams && size === 3 && (
              <div className="toggle-row">
                <div>
                  <strong>Pica-pica</strong>
                  <span>
                    Entre 5 y {points === '15' ? 10 : 25} puntos, una mano de cada dos se juega de a uno contra el de
                    enfrente.
                  </span>
                </div>
                <div className="seg">
                  <button type="button" className={pica ? 'on' : ''} onClick={() => setPica(true)}>
                    Sí
                  </button>
                  <button type="button" className={pica ? '' : 'on'} onClick={() => setPica(false)}>
                    No
                  </button>
                </div>
              </div>
            )}
            <div className="toggle-row">
              <div>
                <strong>Mazo que se gasta</strong>
                <span>
                  Las cartas que se tiran o se muestran no vuelven hasta que quedan menos de {teams ? size * 6 : 6}.
                </span>
              </div>
              <div className="seg">
                <button type="button" className={deck ? 'on' : ''} onClick={() => setDeck(true)}>
                  Sí
                </button>
                <button type="button" className={deck ? '' : 'on'} onClick={() => setDeck(false)}>
                  No
                </button>
              </div>
            </div>
            <div className="toggle-row">
              <div>
                <strong>Flor</strong>
                <span>Tres del mismo palo: vale 3 y anula el envido.</span>
              </div>
              <div className="seg">
                <button type="button" className={flor ? 'on' : ''} onClick={() => setFlor(true)}>
                  Sí
                </button>
                <button type="button" className={flor ? '' : 'on'} onClick={() => setFlor(false)}>
                  No
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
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
      )}

      <section className="panel">
        <h2>Puntos</h2>
        <div className={`options options-row ${points_.length === 2 ? 'options-2' : ''}`}>
          {points_.map((p) => (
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
        {onNet ? 'Crear sala' : 'Empezar partida'}
      </button>

      <section className="panel join">
        <h2>Jugar en red</h2>
        {!onNet && (
          <>
            <button type="button" className="big" onClick={hostNow}>
              Crear sala
            </button>
            <p className="hint">
              Truco normal{teams ? ` ${size} contra ${size}` : ''} con mazo que se gasta {deck ? 'sí' : 'no'}, flor{' '}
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
        <p className="hint">Entrás con el nombre de arriba. Las opciones de la partida las elige el que crea la sala.</p>
      </section>
    </div>
  );
}
