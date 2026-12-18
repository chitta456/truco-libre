import { useEffect, useState, type ReactNode } from 'react';
import { parseCode } from '../net/protocol';
import { readWith, write } from '../storage';
import {
  DEFAULT_BUDGET,
  type AiStyle,
  type BudgetConfig,
  type GameConfig,
  type GameMode,
  type TeamConfig,
} from '../engine';
import { CardView } from './CardView';
import { Chips, Field, More, Switch } from './controls';
import { Anotador } from './Anotador';
import { LESSONS, loadDone, type LessonId } from './lessons';
import type { UiPrefs } from './prefs';
import { Shop } from './Shop';
import type { Inventory } from '../shop';
import type { Progress } from '../rewards';
import { PassScreen, PassStrip } from './Pass';
import { Challenges, DailyStrip } from './Rewards';
import { lookOf } from './Shop';
import { AccountCard, type AccountApi } from './Account';
import { FriendsPanel } from './Friends';
import type { FriendsApiHook } from '../app/useFriends';
import { getBoot, type Parked } from '../app/boot';
import { configLabel } from './GameView';
import { teamConfigLabel } from './TeamView';
import type { BuyResult } from '../app/useAccount';
import type { ShopItem } from '../shop';

/*
 * Pantalla de inicio: pestañas abajo (Jugar, Aprender, Personalizar). En Jugar se elige cómo jugar y cada modo abre
 * su pantalla con lo justo; lo que casi nadie toca queda plegado en "Más opciones".
 */

type Variant = 'original' | 'A' | 'C' | 'AC';
type Size = 1 | 2 | 3;
type Points = '15' | '30' | '6';
export type Tab = 'jugar' | 'anotador' | 'aprender' | 'personalizar';
type Screen = 'menu' | 'compu' | 'amigos' | 'celular' | 'desafios' | 'pase';

const AI_NAME = 'Computadora';
/** Nombres de la compu en equipos: compañeros y rivales. */
export const AI_PARTNER_NAMES = ['Tito', 'Mabel'];
export const AI_RIVAL_NAMES = ['Pocho', 'Nelly', 'Cacho'];

const MODES: { id: GameMode; title: string; text: string }[] = [
  { id: 'normal', title: 'Truco normal', text: 'Cartas repartidas al azar.' },
  { id: 'libre', title: 'Elección libre', text: 'Las 40 a la vista: elegís cuál tirar.' },
];

const SIZES: { id: Size; title: string }[] = [
  { id: 1, title: '1 contra 1' },
  { id: 2, title: '2 contra 2' },
  { id: 3, title: '3 contra 3' },
];

const RIVALS: { id: AiStyle; title: string; text: string }[] = [
  { id: 'calculadora', title: 'Calculadora', text: 'Juega con todo calculado. No miente.' },
  { id: 'picara', title: 'Pícara', text: 'Calcula, pero a veces miente: canta o declara sin tener.' },
];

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

/** Lo último que se eligió (vale para todas las pantallas de Jugar). */
interface Choices {
  mode: GameMode;
  size: Size;
  style: AiStyle;
  points: Points;
  deck: boolean;
  flor: boolean;
  pica: boolean;
  variant: Variant;
  budget: BudgetConfig;
  /** El otro jugador en el mismo celular. */
  name2: string;
}

function variantOf(c: GameConfig): Variant {
  if (c.budget && c.persistentDeck) return 'AC';
  if (c.budget) return 'A';
  if (c.persistentDeck) return 'C';
  return 'original';
}

/** Lo guardado, o (la primera vez) lo de la última partida. */
function loadChoices(last: GameConfig | null, team: TeamConfig | null): Choices {
  const fromLast: Choices = {
    mode: team ? 'normal' : last ? (last.mode ?? 'libre') : 'normal',
    size: team ? team.size : 1,
    style: last?.ai?.style ?? team?.ai.find((x) => x !== null) ?? 'calculadora',
    points: last?.exact ? '6' : (team?.target ?? last?.target) === 30 ? '30' : '15',
    deck: team ? team.persistentDeck : last?.mode === 'normal' ? last.persistentDeck : true,
    flor: team ? team.flor : !!last?.flor,
    pica: team?.picaPica ?? true,
    variant: last && last.mode !== 'normal' ? variantOf(last) : 'original',
    budget: last?.budget ?? DEFAULT_BUDGET,
    name2: last && !last.ai && last.mode !== 'normal' ? last.playerNames[1] : 'Jugador 2',
  };
  return readWith('home', fromLast);
}

/** Dónde estabas (al volver de una partida se vuelve ahí). */
const nav: { tab: Tab; screen: Screen } = { tab: 'jugar', screen: 'menu' };
/** Con un link de amigo (?amigo=) se abre directo en "Con amigos" (una vez; getBoot recién después de initStorage). */
let friendLinkSeen = false;
function startNav() {
  if (!friendLinkSeen) {
    friendLinkSeen = true;
    if (getBoot().friend) Object.assign(nav, { tab: 'jugar', screen: 'amigos' });
  }
  return nav;
}

interface Props {
  lastConfig: GameConfig | null;
  lastTeam: TeamConfig | null;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  inventory: Inventory;
  onBuy: (item: ShopItem) => Promise<BuyResult>;
  account: AccountApi;
  progress: Progress;
  onStart: (config: GameConfig) => void;
  onStartTeam: (config: TeamConfig) => void;
  onHost: (config: GameConfig) => void;
  onHostTeam: (config: TeamConfig) => void;
  onJoin: (code: string, name: string) => void;
  /** Mirar la partida de otros con el código de la sala (sin jugar). */
  onWatch: (code: string, name: string) => void;
  onRules: () => void;
  onLesson: (id: LessonId) => void;
  friends: FriendsApiHook;
  /** Partida sin terminar de antes de cerrar la app. */
  parked: Parked | null;
  onResume: () => void;
  /** Volver a ver "¿Qué hay de nuevo?" (null = no hay novedades). */
  onNovedades: (() => void) | null;
}

export function Home(props: Props) {
  const { lastConfig, lastTeam, prefs, onPrefs } = props;
  const [tab, setTabState] = useState<Tab>(() => startNav().tab);
  const [screen, setScreenState] = useState<Screen>(nav.screen);
  const [c, setChoices] = useState<Choices>(() => loadChoices(lastConfig, lastTeam));

  function setTab(t: Tab) {
    nav.tab = t;
    setTabState(t);
    window.scrollTo(0, 0);
  }
  function setScreen(s: Screen) {
    nav.screen = s;
    setScreenState(s);
    window.scrollTo(0, 0);
  }
  // Las pantallas de cada modo entran en el historial: "atrás" (también el del celular) vuelve al menú.
  function open(s: Screen) {
    history.pushState({ trucoScreen: s }, '');
    setScreen(s);
  }
  function back() {
    if ((history.state as { trucoScreen?: Screen } | null)?.trucoScreen) history.back();
    else setScreen('menu');
  }
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setScreen((e.state as { trucoScreen?: Screen } | null)?.trucoScreen ?? 'menu');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // El nombre antes se escribía en cada partida: si todavía no hay uno guardado, se toma el de la última.
  useEffect(() => {
    const last = lastConfig?.playerNames[0];
    if (!prefs.name && last && last !== 'Jugador 1') onPrefs({ ...prefs, name: last });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function set(patch: Partial<Choices>) {
    setChoices((old) => {
      const next = { ...old, ...patch };
      write('home', next);
      return next;
    });
  }

  const me = prefs.name.trim() || 'Jugador 1';
  const changeName = () => setTab('personalizar');

  const titles: Record<Exclude<Screen, 'menu'>, string> = {
    compu: 'Contra la compu',
    amigos: 'Con amigos',
    celular: 'En este celular',
    desafios: 'Desafíos',
    pase: 'Pase de temporada',
  };

  return (
    <div className="home">
      <div className="home-body setup">
        {tab === 'jugar' &&
          (screen === 'menu' ? (
            <PlayMenu
              onOpen={open}
              onLearn={() => setTab('aprender')}
              strip={
                <>
                  {props.parked && <ResumeCard parked={props.parked} onResume={props.onResume} />}
                  <PassStrip progress={props.progress} onOpen={() => open('pase')} />
                  <DailyStrip coins={props.inventory.coins} progress={props.progress} onOpen={() => open('desafios')} />
                </>
              }
            />
          ) : (
            <>
              <div className="screen-head">
                <button type="button" className="back-btn" onClick={back} aria-label="Volver">
                  ‹
                </button>
                <h2>{titles[screen]}</h2>
              </div>
              {screen === 'compu' && <VsCompu c={c} set={set} me={me} {...props} />}
              {screen === 'amigos' && <WithFriends c={c} set={set} me={me} onChangeName={changeName} {...props} />}
              {screen === 'celular' && <SameDevice c={c} set={set} me={me} onStart={props.onStart} />}
              {screen === 'desafios' && (
                <Challenges coins={props.inventory.coins} progress={props.progress} onShop={() => setTab('personalizar')} />
              )}
              {screen === 'pase' && (
                <PassScreen
                  progress={props.progress}
                  inventory={props.inventory}
                  look={lookOf(prefs, props.inventory)}
                  accounts={props.account.available}
                  signedIn={!!props.account.account}
                  onAccount={() => setTab('personalizar')}
                />
              )}
            </>
          ))}
        {tab === 'anotador' && <Anotador />}
        {tab === 'aprender' && <Learn prefs={prefs} onPrefs={onPrefs} onRules={props.onRules} onLesson={props.onLesson} />}
        {tab === 'personalizar' && (
          <Customize prefs={prefs} onPrefs={onPrefs} inventory={props.inventory} onBuy={props.onBuy} account={props.account} onNovedades={props.onNovedades} />
        )}
      </div>

      <nav className="tabbar" aria-label="Secciones">
        {(
          [
            ['jugar', 'Jugar', <IconCards key="i" />],
            ['anotador', 'Anotador', <IconMatches key="i" />],
            ['aprender', 'Aprender', <IconBook key="i" />],
            ['personalizar', 'Personalizar', <IconPalette key="i" />],
          ] as [Tab, string, ReactNode][]
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            className={`tab ${tab === id ? 'on' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => (tab === id && id === 'jugar' ? back() : setTab(id))}
          >
            <span className="tab-icon">{icon}</span>
            <span className="tab-label">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

// --- Jugar ---

function PlayMenu({ onOpen, onLearn, strip }: { onOpen: (s: Screen) => void; onLearn: () => void; strip: ReactNode }) {
  return (
    <div className="play-menu">
      <div className="hero-fan" aria-hidden="true">
        {(['7-oro', '1-espada', '1-basto'] as const).map((id) => (
          <CardView key={id} id={id} size="table" />
        ))}
      </div>
      {strip}
      <ModeCard icon="🤖" title="Contra la compu" text="Truco normal o elección libre, de 1 contra 1 a 3 contra 3." onClick={() => onOpen('compu')} />
      <ModeCard icon="👥" title="Con amigos" text="Cada uno en su celular, con un código de sala." onClick={() => onOpen('amigos')} />
      <ModeCard icon="📱" title="En este celular" text="Elección libre de a dos, pasándose el celular." onClick={() => onOpen('celular')} />
      <button type="button" className="learn-link" onClick={onLearn}>
        ¿No sabés jugar? <b>Aprendé acá</b>
      </button>
    </div>
  );
}

/** "Seguir la partida": la que quedó sin terminar al cerrar la app (contra la compu o en este celular). */
function ResumeCard({ parked, onResume }: { parked: Parked; onResume: () => void }) {
  let score: string;
  let label: string;
  if (parked.team) {
    const t = parked.team;
    score = `Nosotros ${t.scores[0]} – ${t.scores[1]} Ellos`;
    label = teamConfigLabel(t.config);
  } else {
    const g = parked.game!;
    const ai = g.config.ai?.player;
    const me = ai === undefined ? 0 : 1 - ai;
    const you = ai === undefined ? g.config.playerNames[0] : 'Vos';
    score = `${you} ${g.scores[me]} – ${g.scores[1 - me]} ${g.config.playerNames[1 - me]}`;
    label = configLabel(g.config);
  }
  return (
    <button type="button" className="mode-card resume-card" onClick={onResume}>
      <span className="mode-icon" aria-hidden="true">
        ▶
      </span>
      <span className="mode-text">
        <strong>Seguir la partida</strong>
        <span>
          {score} · {label}
        </span>
      </span>
      <i className="mode-go" aria-hidden="true">
        ›
      </i>
    </button>
  );
}

function ModeCard({ icon, title, text, onClick }: { icon: string; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" className="mode-card" onClick={onClick}>
      <span className="mode-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="mode-text">
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      <i className="mode-go" aria-hidden="true">
        ›
      </i>
    </button>
  );
}

interface ScreenProps {
  c: Choices;
  set: (patch: Partial<Choices>) => void;
  me: string;
}

/** Puntos de una partida de equipos (no hay "a 6 exacto"). */
const teamPoints = (p: Points) => (p === '15' ? 15 : 30);

/** Partida de equipos: vos en el asiento 0 y la compu en el resto (en red, la sala reemplaza a la compu por personas). */
function teamConfig(c: Choices, me: string, style: AiStyle): TeamConfig {
  const size = c.size as 2 | 3;
  const n = size * 2;
  let partner = 0;
  let rival = 0;
  return {
    size,
    flor: c.flor,
    persistentDeck: c.deck,
    target: teamPoints(c.points),
    picaPica: size === 3 && c.pica,
    names: Array.from({ length: n }, (_, q) =>
      q === 0 ? me : q % 2 === 0 ? AI_PARTNER_NAMES[partner++] : AI_RIVAL_NAMES[rival++],
    ),
    ai: Array.from({ length: n }, (_, q) => (q === 0 ? null : style)),
  };
}

function libreRules(c: Choices): Pick<GameConfig, 'budget' | 'persistentDeck'> {
  const fichas = c.variant === 'A' || c.variant === 'AC';
  return { budget: fichas ? c.budget : null, persistentDeck: c.variant === 'C' || c.variant === 'AC' };
}

function pointsRules(p: Points): Pick<GameConfig, 'target' | 'exact'> {
  return { target: p === '6' ? 6 : Number(p), exact: p === '6' };
}

function normalSummary(c: Choices, teams: boolean): string {
  const parts = [c.deck ? 'Mazo que se gasta' : 'Mazo completo', c.flor ? 'con flor' : 'sin flor'];
  if (teams && c.size === 3) parts.push(c.pica ? 'pica-pica' : 'sin pica-pica');
  return parts.join(' · ');
}

function NormalOptions({ c, set, teams }: { c: Choices; set: ScreenProps['set']; teams: boolean }) {
  return (
    <div className="switches">
      {teams && c.size === 3 && (
        <Switch
          title="Pica-pica"
          text={`Entre 5 y ${c.points === '15' ? 10 : 25} puntos, una mano de cada dos es de a uno contra el de enfrente.`}
          on={c.pica}
          onChange={(pica) => set({ pica })}
        />
      )}
      <Switch
        title="Mazo que se gasta"
        text={`Lo que se tira o se muestra no vuelve hasta que quedan menos de ${teams ? c.size * 6 : 6} cartas.`}
        on={c.deck}
        onChange={(deck) => set({ deck })}
      />
      <Switch title="Flor" text="Tres del mismo palo: vale 3 y anula el envido." on={c.flor} onChange={(flor) => set({ flor })} />
    </div>
  );
}

function VariantOptions({ c, set }: { c: Choices; set: ScreenProps['set'] }) {
  const budget = c.budget;
  const num = (key: keyof Omit<BudgetConfig, 'mode'>, value: string) =>
    set({ budget: { ...budget, [key]: Math.max(3, Math.min(200, Math.round(Number(value) || 0))) } });
  const fichas = c.variant === 'A' || c.variant === 'AC';
  return (
    <Field label="Variante">
      <Chips options={VARIANTS} value={c.variant} onChange={(variant) => set({ variant })} cols={2} />
      <p className="field-hint">{VARIANTS.find((v) => v.id === c.variant)?.text}</p>
      {fichas && (
        <div className="budget">
          <Chips
            options={[
              { id: 'fixed', title: 'Fijas por mano' },
              { id: 'recharge', title: 'Con recarga' },
            ]}
            value={budget.mode}
            onChange={(m) => set({ budget: { ...budget, mode: m as BudgetConfig['mode'] } })}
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
            Costos: ancho de espada 14 · ancho de basto 13 · 7 de espada 12 · 7 de oro 11 · 3 = 10 · 2 = 9 · ancho de
            copa/oro 8 · 12 = 7 · 11 = 6 · 10 = 5 · 7 de copa/basto 4 · 6 = 3 · 5 = 2 · 4 = 1.
          </p>
        </div>
      )}
    </Field>
  );
}

function VsCompu({ c, set, me, onStart, onStartTeam }: ScreenProps & Pick<Props, 'onStart' | 'onStartTeam'>) {
  const normal = c.mode === 'normal';
  const teams = normal && c.size > 1;
  const points = teams ? POINTS.filter((p) => p.id !== '6') : POINTS;
  const pts: Points = teams && c.points === '6' ? '30' : c.points;
  const sizeText = teams ? `Vos con ${c.size === 2 ? 'un compañero' : 'dos compañeros'} de la compu contra la compu.` : '';

  function start() {
    if (teams) return onStartTeam(teamConfig(c, me, c.style));
    onStart({
      playerNames: [me, AI_NAME],
      ai: { player: 1, style: c.style },
      mode: c.mode,
      flor: normal && c.flor,
      ...(normal ? { budget: null, persistentDeck: c.deck } : libreRules(c)),
      ...pointsRules(pts),
    });
  }

  return (
    <section className="setup-felt">
      <Field label="Juego">
        <Chips options={MODES} value={c.mode} onChange={(mode) => set({ mode })} className="picks-cards" />
      </Field>
      {normal && (
        <Field label="Jugadores" hint={sizeText}>
          <Chips options={SIZES} value={c.size} onChange={(size) => set({ size })} />
        </Field>
      )}
      <Field label="Rival" hint={RIVALS.find((r) => r.id === c.style)?.text}>
        <Chips options={RIVALS} value={c.style} onChange={(style) => set({ style })} />
      </Field>
      <Field label="Puntos" hint={POINTS.find((p) => p.id === pts)?.text}>
        <Chips options={points} value={pts} onChange={(points) => set({ points })} />
      </Field>
      <More summary={normal ? normalSummary(c, teams) : VARIANTS.find((v) => v.id === c.variant)!.title}>
        {normal ? <NormalOptions c={c} set={set} teams={teams} /> : <VariantOptions c={c} set={set} />}
      </More>
      <button type="button" className="primary big gold-btn start-btn" onClick={start}>
        Empezar partida
      </button>
    </section>
  );
}

function WithFriends({
  c,
  set,
  me,
  onHost,
  onHostTeam,
  onJoin,
  onWatch,
  onChangeName,
  friends,
  account,
}: ScreenProps & Pick<Props, 'onHost' | 'onHostTeam' | 'onJoin' | 'onWatch' | 'friends' | 'account'> & { onChangeName: () => void }) {
  const [code, setCode] = useState('');
  const parsed = parseCode(code);
  const teams = c.size > 1;
  const points = teams ? POINTS.filter((p) => p.id !== '6') : POINTS;
  const pts: Points = teams && c.points === '6' ? '30' : c.points;

  function host() {
    if (teams) return onHostTeam(teamConfig(c, me, 'calculadora'));
    onHost({
      playerNames: [me, 'Invitado'],
      ai: null,
      mode: 'normal',
      flor: c.flor,
      budget: null,
      persistentDeck: c.deck,
      ...pointsRules(pts),
    });
  }

  return (
    <>
      <FriendsPanel
        f={friends}
        account={account}
        defaults={{ points: c.points === '30' ? 30 : 15, flor: c.flor }}
        onChangeName={onChangeName}
      />

      <section className="setup-felt">
        <h2 className="field-label">Sala con código</h2>
        <p className="screen-intro">Truco normal, cada uno en su celular. Creás la sala y les pasás el código o el link.</p>
        <Field label="Jugadores" hint={teams ? 'La compu juega en los lugares que nadie ocupe.' : ''}>
          <Chips options={SIZES} value={c.size} onChange={(size) => set({ size })} />
        </Field>
        <Field label="Puntos" hint={POINTS.find((p) => p.id === pts)?.text}>
          <Chips options={points} value={pts} onChange={(points) => set({ points })} />
        </Field>
        <More summary={normalSummary(c, teams)}>
          <NormalOptions c={c} set={set} teams={teams} />
        </More>
        <button type="button" className="primary big gold-btn" onClick={host}>
          Crear sala
        </button>
      </section>

      <section className="setup-felt setup-net">
        <h2 className="field-label">¿Te pasaron un código?</h2>
        <form
          className="join-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (parsed) onJoin(parsed, me === 'Jugador 1' ? 'Jugador 2' : me);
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
          <button type="submit" className="primary" disabled={!parsed}>
            Unirme
          </button>
          <button type="button" className="watch-btn" disabled={!parsed} onClick={() => parsed && onWatch(parsed, me)}>
            👀 Mirar
          </button>
        </form>
        <p className="field-hint">Las opciones las elige el que crea la sala. Con «Mirar» ves la partida sin jugar, si la sala lo deja.</p>
      </section>

      <p className="play-as">
        Jugás como <b>{me}</b> ·{' '}
        <button type="button" className="link-btn" onClick={onChangeName}>
          cambiar
        </button>
      </p>
    </>
  );
}

function SameDevice({ c, set, me, onStart }: ScreenProps & Pick<Props, 'onStart'>) {
  const [name1, setName1] = useState(me);

  function start() {
    onStart({
      playerNames: [name1.trim() || 'Jugador 1', c.name2.trim() || 'Jugador 2'],
      ai: null,
      mode: 'libre',
      flor: false,
      ...libreRules(c),
      ...pointsRules(c.points),
    });
  }

  return (
    <section className="setup-felt">
      <p className="screen-intro">Elección libre: las 40 cartas a la vista, nadie esconde nada. Se pasan el celular.</p>
      <Field label="Nombres">
        <div className="names">
          <input
            className="setup-name"
            value={name1}
            maxLength={16}
            aria-label="Jugador 1"
            placeholder="Jugador 1"
            onChange={(e) => setName1(e.target.value)}
          />
          <input
            className="setup-name"
            value={c.name2}
            maxLength={16}
            aria-label="Jugador 2"
            placeholder="Jugador 2"
            onChange={(e) => set({ name2: e.target.value })}
          />
        </div>
      </Field>
      <Field label="Puntos" hint={POINTS.find((p) => p.id === c.points)?.text}>
        <Chips options={POINTS} value={c.points} onChange={(points) => set({ points })} />
      </Field>
      <More summary={VARIANTS.find((v) => v.id === c.variant)!.title}>
        <VariantOptions c={c} set={set} />
      </More>
      <button type="button" className="primary big gold-btn start-btn" onClick={start}>
        Empezar partida
      </button>
    </section>
  );
}

// --- Aprender ---

interface LearnProps {
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  onRules: () => void;
  onLesson: (id: LessonId) => void;
}

function Learn({ prefs, onPrefs, onRules, onLesson }: LearnProps) {
  const [done] = useState(loadDone);
  const first = LESSONS.find((l) => !done.includes(l.id));
  return (
    <div className="learn">
      <section className="setup-felt">
        <h2 className="field-label">Aprender a jugar</h2>
        <p className="screen-intro">Cinco lecciones cortas: la compu te explica cada jugada mientras jugás.</p>
        <ol className="lessons">
          {LESSONS.map((l, k) => {
            const ok = done.includes(l.id);
            return (
              <li key={l.id}>
                <button type="button" className={`lesson-row ${ok ? 'done' : ''} ${first?.id === l.id ? 'next' : ''}`} onClick={() => onLesson(l.id)}>
                  <span className="lesson-num" aria-hidden="true">
                    {ok ? '✓' : k + 1}
                  </span>
                  <span className="mode-text">
                    <strong>{l.title}</strong>
                    <span>{l.blurb}</span>
                  </span>
                  <i className="mode-go" aria-hidden="true">
                    ›
                  </i>
                </button>
              </li>
            );
          })}
        </ol>
        <Switch
          title="Consejos"
          text="Contra la compu en truco normal (1 contra 1), te sugiere qué tirar o cantar y por qué."
          on={prefs.tips}
          onChange={(tips) => onPrefs({ ...prefs, tips })}
        />
      </section>
      <section className="setup-felt">
        <h2 className="field-label">Reglas</h2>
        <button type="button" className="mode-card" onClick={onRules}>
          <span className="mode-icon" aria-hidden="true">
            📖
          </span>
          <span className="mode-text">
            <strong>Reglas completas</strong>
            <span>Truco normal, elección libre, equipos, pica-pica y señas.</span>
          </span>
          <i className="mode-go" aria-hidden="true">
            ›
          </i>
        </button>
      </section>
    </div>
  );
}

// --- Personalizar ---

function Customize({
  prefs,
  onPrefs,
  inventory,
  onBuy,
  account,
  onNovedades,
}: {
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  inventory: Inventory;
  onBuy: (item: ShopItem) => Promise<BuyResult>;
  account: AccountApi;
  onNovedades: (() => void) | null;
}) {
  return (
    <div className="customize">
      <AccountCard a={account} />
      <section className="setup-felt">
        <Field label="Tu nombre" hint="Es el que ven los demás cuando jugás en red.">
          <input
            className="setup-name"
            value={prefs.name}
            maxLength={16}
            aria-label="Tu nombre"
            placeholder="Jugador 1"
            onChange={(e) => onPrefs({ ...prefs, name: e.target.value })}
          />
        </Field>
      </section>
      <Shop prefs={prefs} onPrefs={onPrefs} inventory={inventory} onBuy={onBuy} />
      <a className="legal-link" href="./privacidad.html">
        Política de privacidad
      </a>
      {onNovedades && (
        <button type="button" className="legal-link novedades-link" onClick={onNovedades}>
          ¿Qué hay de nuevo?
        </button>
      )}
      {/* Para saber qué versión corre (18/12/2026: el iPhone seguía con la web de un día antes). */}
      <p className="build-tag">
        Versión {__APP_VERSION__} · {__BUILD_ID__}
      </p>
    </div>
  );
}

// --- Íconos de la barra ---

function IconCards() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.2" y="5.5" width="10" height="14" rx="1.8" transform="rotate(-12 8.2 12.5)" />
      <rect x="10.5" y="4" width="10" height="14" rx="1.8" transform="rotate(9 15.5 11)" />
    </svg>
  );
}

/** Un cuadrado de fósforos, como en el anotador. */
function IconMatches() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 19V5.5M5 5h13.5M19 5v13.5M19 19H5.5M6.5 17.5l11-11" />
      <circle cx="5" cy="5" r="1.6" className="fill" />
      <circle cx="19" cy="5" r="1.6" className="fill" />
      <circle cx="19" cy="19" r="1.6" className="fill" />
      <circle cx="5" cy="19" r="1.6" className="fill" />
    </svg>
  );
}

function IconBook() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 5.6c2.7-1.1 5.7-1 9 1 3.3-2 6.3-2.1 9-1v13c-2.7-1.1-5.7-1-9 1-3.3-2-6.3-2.1-9-1z" />
      <path d="M12 6.6v13" />
    </svg>
  );
}

function IconPalette() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-1.4-1.2-1.7-1.2-2.9 0-1.1.9-1.9 2-1.9h2.3A3.9 3.9 0 0 0 21 10.5C21 6.4 17 3 12 3z" />
      <circle cx="7.6" cy="11" r="1.2" className="fill" />
      <circle cx="10" cy="7" r="1.2" className="fill" />
      <circle cx="14.6" cy="7" r="1.2" className="fill" />
    </svg>
  );
}
