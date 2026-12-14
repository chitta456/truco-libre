import { envidoOf, type CardId, type EnvidoCall, type GameState, type PlayerId, type Seat, type TeamState } from './engine';
import { DAILY_XP, EMPTY_PASS, levelFor, matchXp, seasonAt, type PassProgress } from './pass';
import { SEASONS } from './seasons';
import { read, write } from './storage';

/**
 * Monedas que se ganan jugando (dic 2026): por partida terminada, desafíos del día (uno fácil, uno medio y uno
 * difícil, cambian a medianoche) y logros (una sola vez). Todo local por ahora: con cuentas pasa al servidor.
 * La idea (pedido del usuario): que jugar siempre alcance para ir comprando, pero que no sea muy fácil tener todo.
 * Los números están juntos acá para ajustarlos.
 */

// --- Lo que pasó ---

/** Una mano terminada, vista por vos (o tu equipo). */
export interface HandFacts {
  type: 'hand';
  key: string;
  /** Ganaste el envido (querido o no querido). */
  envidoWon: boolean;
  envidoQuerido: boolean;
  envidoCalls: EnvidoCall[];
  /** Tus tantos de verdad, si el envido fue tuyo (en equipos: lo ganaste o lo cantaste vos); si no, null. */
  tantos: number | null;
  /** El último envido lo cantaste vos. */
  envidoMine: boolean;
  /** Nivel del truco querido (0 = no hubo) y si esa parte la ganaste. */
  trucoLevel: number;
  trucoWon: boolean;
  /** Te dijeron "no quiero" al truco. */
  noQuiero: boolean;
}

/** Una partida terminada. */
export interface MatchFacts {
  type: 'match';
  key: string;
  won: boolean;
  target: number;
  exact: boolean;
  /** Jugadores por equipo. */
  size: number;
  rival: 'calculadora' | 'picara' | 'red';
  mine: number;
  theirs: number;
}

export type Facts = HandFacts | MatchFacts;

const handKey = (n: number, mine: CardId[] | undefined, played: CardId[][]) =>
  `${n}|${mine && mine.length === 3 ? mine.join('.') : played.map((p) => p.join('.')).join('/')}`;

const tantosOf = (cards: CardId[] | undefined): number | null => (cards && cards.length === 3 ? envidoOf(cards) : null);

/**
 * Lo que pasó entre dos estados de una partida 1 contra 1: algo solo cuando termina una mano. me = null (dos en el
 * mismo celular) no gana nada.
 */
export function gameFacts(prev: GameState | null, next: GameState, me: PlayerId | null, net: boolean): Facts[] {
  const h = next.hand;
  if (me === null || next.config.guided || h.phase !== 'over') return [];
  if (prev && prev.hand.number === h.number && prev.hand.phase === 'over') return [];
  const e = h.envido;
  const key = handKey(h.number, h.dealt?.[me], h.played);
  const decided = e.status === 'accepted' || e.status === 'rejected';
  const envidoWon = e.calls.length > 0 && decided && h.envidoAward?.player === me;
  const declared = e.declarations[me];
  const tantos = h.dealt ? tantosOf(h.dealt[me]) : e.status === 'accepted' && typeof declared === 'number' ? declared : null;
  const facts: Facts[] = [
    {
      type: 'hand',
      key,
      envidoWon,
      envidoQuerido: e.status === 'accepted',
      envidoCalls: e.calls,
      tantos,
      envidoMine: e.lastCaller === me,
      trucoLevel: h.trucoLevel,
      trucoWon: h.winner === me,
      noQuiero: h.endReason === 'noquiero' && h.winner === me,
    },
  ];
  if (next.winner !== null) {
    const them = (1 - me) as PlayerId;
    facts.push({
      type: 'match',
      key: `m|${key}`,
      won: next.winner === me,
      target: next.config.target,
      exact: next.config.exact,
      size: 1,
      rival: net ? 'red' : (next.config.ai?.style ?? 'calculadora'),
      mine: next.scores[me],
      theirs: next.scores[them],
    });
  }
  return facts;
}

/** Lo mismo por equipos (las manos de pica-pica cuentan solo para la partida). */
export function teamFacts(prev: TeamState | null, next: TeamState, seat: Seat, net: boolean): Facts[] {
  const h = next.hand;
  if (h.phase !== 'over') return [];
  if (prev && prev.hand.number === h.number && prev.hand.phase === 'over') return [];
  const mine = (seat % 2) as PlayerId;
  const key = handKey(h.number, h.dealt[seat], h.played);
  const facts: Facts[] = [];
  if (h.kind === 'redondo') {
    const e = h.envido;
    const decided = e.status === 'accepted' || e.status === 'rejected';
    const yours = (e.status === 'accepted' && e.winner === seat) || (e.status === 'rejected' && e.lastCaller === seat);
    facts.push({
      type: 'hand',
      key,
      envidoWon: e.calls.length > 0 && decided && h.envidoAward?.team === mine,
      envidoQuerido: e.status === 'accepted',
      envidoCalls: e.calls,
      tantos: yours ? tantosOf(h.dealt[seat]) : null,
      envidoMine: e.lastCaller === seat,
      trucoLevel: h.trucoLevel,
      trucoWon: h.winner === mine,
      noQuiero: h.endReason === 'noquiero' && h.winner === mine,
    });
  }
  if (next.winner !== null) {
    const rivals = next.config.ai.filter((_, q) => q % 2 !== mine);
    facts.push({
      type: 'match',
      key: `m|${key}`,
      won: next.winner === mine,
      target: next.config.target,
      exact: false,
      size: next.config.size,
      rival: net ? 'red' : rivals.includes('picara') ? 'picara' : 'calculadora',
      mine: next.scores[mine],
      theirs: next.scores[1 - mine],
    });
  }
  return facts;
}

// --- Monedas por partida ---

/** Ganar: según lo larga que es. Perder (terminándola): algo igual, para que jugar siempre sume. */
export function matchCoins(f: MatchFacts): number {
  if (!f.won) return 5;
  if (f.exact) return 10;
  return f.target >= 30 ? 35 : 20;
}

// --- Desafíos del día ---

export interface Challenge {
  id: string;
  /** 0 fácil, 1 medio, 2 difícil. */
  tier: 0 | 1 | 2;
  text: string;
  goal: number;
  /** Cuánto suma lo que pasó. */
  count: (f: Facts) => number;
}

export const TIER_REWARD = [40, 70, 100] as const;
export const TIER_NAME = ['Fácil', 'Medio', 'Difícil'] as const;

const hand = (test: (f: HandFacts) => boolean) => (f: Facts) => (f.type === 'hand' && test(f) ? 1 : 0);
const match = (test: (f: MatchFacts) => boolean) => (f: Facts) => (f.type === 'match' && test(f) ? 1 : 0);

export const CHALLENGES: readonly Challenge[] = [
  { id: 'jugar3', tier: 0, text: 'Terminá 3 partidas', goal: 3, count: match(() => true) },
  { id: 'envidos3', tier: 0, text: 'Ganá 3 envidos', goal: 3, count: hand((f) => f.envidoWon) },
  { id: 'truco3', tier: 0, text: 'Ganá 3 manos con el truco querido', goal: 3, count: hand((f) => f.trucoLevel >= 1 && f.trucoWon) },
  { id: 'noquiero2', tier: 0, text: 'Cantá truco y que no te lo quieran 2 veces', goal: 2, count: hand((f) => f.noQuiero) },
  { id: 'manos10', tier: 0, text: 'Ganá 10 manos', goal: 10, count: hand((f) => f.trucoWon) },

  { id: 'ganar2', tier: 1, text: 'Ganá 2 partidas', goal: 2, count: match((f) => f.won) },
  { id: 'envido25', tier: 1, text: 'Ganá un envido querido con 25 o menos', goal: 1, count: hand((f) => f.envidoWon && f.envidoQuerido && f.tantos !== null && f.tantos <= 25) },
  { id: 'mentira', tier: 1, text: 'Cantá envido con 20 o menos y que no te lo quieran', goal: 1, count: hand((f) => f.envidoWon && !f.envidoQuerido && f.envidoMine && f.tantos !== null && f.tantos <= 20) },
  { id: 'real', tier: 1, text: 'Ganá un real envido querido', goal: 1, count: hand((f) => f.envidoWon && f.envidoQuerido && f.envidoCalls.includes('real')) },
  { id: 'retruco', tier: 1, text: 'Ganá una mano con retruco querido', goal: 1, count: hand((f) => f.trucoLevel >= 2 && f.trucoWon) },
  { id: 'a30', tier: 1, text: 'Ganá una partida a 30', goal: 1, count: match((f) => f.won && !f.exact && f.target >= 30) },
  { id: 'equipo', tier: 1, text: 'Ganá una partida en equipo', goal: 1, count: match((f) => f.won && f.size > 1) },
  { id: 'picara', tier: 1, text: 'Ganale una partida a la Pícara', goal: 1, count: match((f) => f.won && f.rival === 'picara') },

  { id: 'falta', tier: 2, text: 'Ganá un falta envido querido', goal: 1, count: hand((f) => f.envidoWon && f.envidoQuerido && f.envidoCalls.includes('falta')) },
  { id: 'vale4', tier: 2, text: 'Ganá una mano con vale cuatro querido', goal: 1, count: hand((f) => f.trucoLevel >= 3 && f.trucoWon) },
  { id: 'paliza', tier: 2, text: 'Ganá una partida sin que el rival llegue a la mitad', goal: 1, count: match((f) => f.won && f.theirs < f.target / 2) },
];

/** Fecha local (los desafíos cambian a la medianoche del jugador). */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Los tres desafíos de un día (fácil, medio, difícil): los mismos todo el día, en cualquier dispositivo. */
export function dailyFor(date: string): Challenge[] {
  return ([0, 1, 2] as const).map((tier) => {
    const pool = CHALLENGES.filter((c) => c.tier === tier);
    return pool[hash(`${date}#${tier}`) % pool.length];
  });
}

// --- Logros (una sola vez) ---

export interface Stats {
  matches: number;
  wins: number;
  faltas: number;
  vale4: number;
  envido33: number;
  envido7: number;
  picara: number;
  trios: number;
  red: number;
  lessons: number;
  dailies: number;
}

const ZERO_STATS: Stats = { matches: 0, wins: 0, faltas: 0, vale4: 0, envido33: 0, envido7: 0, picara: 0, trios: 0, red: 0, lessons: 0, dailies: 0 };

export interface Achievement {
  id: string;
  title: string;
  text: string;
  stat: keyof Stats;
  goal: number;
  reward: number;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'win1', title: 'Primera victoria', text: 'Ganá una partida.', stat: 'wins', goal: 1, reward: 50 },
  { id: 'win10', title: 'Le agarraste la mano', text: 'Ganá 10 partidas.', stat: 'wins', goal: 10, reward: 150 },
  { id: 'win50', title: 'De la casa', text: 'Ganá 50 partidas.', stat: 'wins', goal: 50, reward: 400 },
  { id: 'win200', title: 'Leyenda del boliche', text: 'Ganá 200 partidas.', stat: 'wins', goal: 200, reward: 1000 },
  { id: 'falta5', title: 'A todo o nada', text: 'Ganá 5 faltas envido queridos.', stat: 'faltas', goal: 5, reward: 250 },
  { id: 'vale5', title: 'Vale cuatro', text: 'Ganá 5 manos con vale cuatro querido.', stat: 'vale4', goal: 5, reward: 250 },
  { id: 'e33', title: 'Treinta y tres', text: 'Ganá un envido con 33.', stat: 'envido33', goal: 1, reward: 100 },
  { id: 'e7', title: 'Con lo justo', text: 'Ganá un envido querido con 7 o menos.', stat: 'envido7', goal: 1, reward: 150 },
  { id: 'picara', title: 'Más pícaro que la Pícara', text: 'Ganale una partida a la Pícara.', stat: 'picara', goal: 1, reward: 100 },
  { id: 'trio', title: 'Tres contra tres', text: 'Ganá una partida de 3 contra 3.', stat: 'trios', goal: 1, reward: 100 },
  { id: 'red', title: 'Entre amigos', text: 'Ganá una partida en red.', stat: 'red', goal: 1, reward: 150 },
  { id: 'lecciones', title: 'Alumno aplicado', text: 'Hacé las 5 lecciones de Aprender.', stat: 'lessons', goal: 5, reward: 100 },
  { id: 'diarios21', title: 'Constante', text: 'Completá 21 desafíos del día.', stat: 'dailies', goal: 21, reward: 300 },
];

// --- Progreso guardado ---

export interface Progress {
  stats: Stats;
  /** Desafíos del día: avance por id y los ya cobrados. */
  daily: { date: string; done: Record<string, number>; paid: string[] };
  /** Logros cobrados. */
  claimed: string[];
  /** Manos y partidas ya contadas (deshacer y volver a jugar no paga dos veces). */
  seen: string[];
  /** Pase de la temporada en curso (pass.ts). */
  pass: PassProgress;
}

export const EMPTY_PROGRESS: Progress = {
  stats: ZERO_STATS,
  daily: { date: '', done: {}, paid: [] },
  claimed: [],
  seen: [],
  pass: EMPTY_PASS,
};
const SEEN_MAX = 60;

export interface Gain {
  coins: number;
  /** Artículo ganado (niveles del pase), como 'dorso:beta'. */
  item?: string;
  text: string;
  /** De dónde salió (el servidor pone un tope por día a lo de las partidas). */
  source: 'match' | 'daily' | 'achievement' | 'pass';
}

/**
 * Suma lo que pasó: estadísticas, desafíos del día, logros y el pase de la temporada. Devuelve el progreso nuevo y
 * lo ganado (el que llama suma monedas y artículos al inventario). lessons = lecciones hechas.
 */
export function applyFacts(p: Progress, facts: Facts[], date: string, lessons: number): { progress: Progress; gains: Gain[] } {
  const season = seasonAt(SEASONS, date);
  // Temporada nueva (o ninguna): el pase arranca de cero.
  const pass: PassProgress = season && p.pass.season === season.id ? { ...p.pass } : { ...EMPTY_PASS, season: season?.id ?? '' };
  const stats = { ...ZERO_STATS, ...p.stats };
  const daily = p.daily.date === date ? { date, done: { ...p.daily.done }, paid: [...p.daily.paid] } : { date, done: {}, paid: [] };
  const seen = [...p.seen];
  const claimed = [...p.claimed];
  const gains: Gain[] = [];
  const todays = dailyFor(date);

  for (const f of facts) {
    if (seen.includes(f.key)) continue;
    seen.push(f.key);
    if (f.type === 'hand') {
      if (f.envidoWon && f.tantos === 33) stats.envido33++;
      if (f.envidoWon && f.envidoQuerido && f.tantos !== null && f.tantos <= 7) stats.envido7++;
      if (f.envidoWon && f.envidoQuerido && f.envidoCalls.includes('falta')) stats.faltas++;
      if (f.trucoWon && f.trucoLevel >= 3) stats.vale4++;
    } else {
      stats.matches++;
      if (f.won) {
        stats.wins++;
        if (f.rival === 'picara') stats.picara++;
        if (f.rival === 'red') stats.red++;
        if (f.size === 3) stats.trios++;
      }
      gains.push({ coins: matchCoins(f), text: f.won ? 'Ganaste la partida' : 'Partida terminada', source: 'match' });
      pass.xp += matchXp(f);
    }
    for (const c of todays) {
      if (daily.paid.includes(c.id)) continue;
      const n = Math.min(c.goal, (daily.done[c.id] ?? 0) + c.count(f));
      daily.done[c.id] = n;
      if (n >= c.goal) {
        daily.paid.push(c.id);
        stats.dailies++;
        gains.push({ coins: TIER_REWARD[c.tier], text: `Desafío: ${c.text}`, source: 'daily' });
        pass.xp += DAILY_XP[c.tier];
      }
    }
  }
  stats.lessons = Math.max(stats.lessons, lessons);
  for (const a of ACHIEVEMENTS) {
    if (claimed.includes(a.id) || stats[a.stat] < a.goal) continue;
    claimed.push(a.id);
    gains.push({ coins: a.reward, text: `Logro: ${a.title}`, source: 'achievement' });
  }
  if (season) {
    const reached = levelFor(season, pass.xp);
    for (let level = pass.level + 1; level <= reached; level++) {
      const r = season.free[level - 1];
      gains.push({ coins: r.coins ?? 0, ...(r.item ? { item: r.item } : {}), text: `Pase: nivel ${level}`, source: 'pass' });
    }
    pass.level = Math.max(pass.level, reached);
  } else pass.xp = 0;
  return { progress: { stats, daily, claimed, seen: seen.slice(-SEEN_MAX), pass }, gains };
}

/** Un progreso armado con lo que se pueda rescatar (lo guardado o lo que manda un cliente). */
export function cleanProgress(raw: unknown): Progress {
  const p = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<Record<keyof Progress, unknown>>;
  const strings = (v: unknown, max: number) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 160).slice(-max) : [];
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1_000_000) : 0);
  const rawStats = (p.stats && typeof p.stats === 'object' ? p.stats : {}) as Record<string, unknown>;
  const stats = { ...ZERO_STATS };
  for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] = count(rawStats[k]);
  const d = (p.daily && typeof p.daily === 'object' ? p.daily : {}) as Record<string, unknown>;
  const done: Record<string, number> = {};
  if (d.done && typeof d.done === 'object')
    for (const [k, v] of Object.entries(d.done as Record<string, unknown>)) if (CHALLENGES.some((c) => c.id === k)) done[k] = count(v);
  return {
    stats,
    daily: {
      date: typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : '',
      done,
      paid: strings(d.paid, 3),
    },
    claimed: strings(p.claimed, ACHIEVEMENTS.length).filter((id) => ACHIEVEMENTS.some((a) => a.id === id)),
    seen: strings(p.seen, SEEN_MAX),
    pass: cleanPass(p.pass),
  };
}

/** El pase guardado: de una temporada que existe, con el nivel que corresponde a su XP como máximo. */
export function cleanPass(raw: unknown, maxXp = 1_000_000): PassProgress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const season = SEASONS.find((s) => s.id === r.season);
  if (!season) return EMPTY_PASS;
  const xp = typeof r.xp === 'number' && Number.isFinite(r.xp) && r.xp >= 0 ? Math.min(Math.floor(r.xp), maxXp) : 0;
  const level = typeof r.level === 'number' && Number.isInteger(r.level) ? Math.max(0, Math.min(r.level, levelFor(season, xp))) : 0;
  return { season: season.id, xp, level };
}

export function loadProgress(): Progress {
  return cleanProgress(read('progress'));
}

/**
 * Lo que manda un cliente, revisado (el servidor no confía): tipos, rangos y que una partida ganada tenga sentido.
 * Lo que no cierra se descarta.
 */
export function sanitizeFacts(raw: unknown, max = 60): Facts[] {
  if (!Array.isArray(raw)) return [];
  const bool = (v: unknown) => v === true;
  const int = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  const out: Facts[] = [];
  for (const f of raw.slice(0, max)) {
    if (!f || typeof f !== 'object') continue;
    const r = f as Record<string, unknown>;
    if (typeof r.key !== 'string' || !r.key || r.key.length > 160) continue;
    if (r.type === 'hand') {
      const calls = Array.isArray(r.envidoCalls) ? r.envidoCalls : [];
      if (calls.length > 6 || !calls.every((c) => c === 'envido' || c === 'real' || c === 'falta')) continue;
      if (!(r.tantos === null || int(r.tantos, 0, 33)) || !int(r.trucoLevel, 0, 3)) continue;
      const envidoWon = bool(r.envidoWon) && calls.length > 0;
      out.push({
        type: 'hand',
        key: r.key,
        envidoWon,
        envidoQuerido: bool(r.envidoQuerido),
        envidoCalls: calls as EnvidoCall[],
        tantos: r.tantos as number | null,
        envidoMine: bool(r.envidoMine),
        trucoLevel: r.trucoLevel as number,
        trucoWon: bool(r.trucoWon),
        noQuiero: bool(r.noQuiero) && bool(r.trucoWon),
      });
    } else if (r.type === 'match') {
      if (!int(r.target, 1, 40) || !int(r.size, 1, 3) || !int(r.mine, 0, 80) || !int(r.theirs, 0, 80)) continue;
      if (r.rival !== 'calculadora' && r.rival !== 'picara' && r.rival !== 'red') continue;
      const won = bool(r.won);
      const exact = bool(r.exact);
      const target = r.target as number;
      // Sin "a 6 exacto", el que gana llegó a los puntos.
      if (!exact && (won ? (r.mine as number) < target : (r.theirs as number) < target)) continue;
      out.push({ type: 'match', key: r.key, won, target, exact, size: r.size as number, rival: r.rival, mine: r.mine as number, theirs: r.theirs as number });
    }
  }
  return out;
}

export const saveProgress = (p: Progress): void => write('progress', p);
