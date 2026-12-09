/**
 * Lecciones de "Aprender a jugar": pasos con explicación, preguntas y manos armadas contra la compu, que va
 * explicando qué pasa. En las manos vos sos el jugador 0 y la compu el 1.
 */
import {
  actor,
  available,
  cardName,
  envidoOf,
  power,
  type Action,
  type Available,
  type CardId,
  type EnvidoCall,
  type GameState,
  type PlayerId,
} from '../engine';

export type LessonId = 'cartas' | 'bazas' | 'truco' | 'envido' | 'partida';

export interface LessonMeta {
  id: LessonId;
  title: string;
  blurb: string;
}

export const LESSONS: LessonMeta[] = [
  { id: 'cartas', title: 'Las cartas', blurb: 'Cuál le gana a cuál.' },
  { id: 'bazas', title: 'Las bazas', blurb: 'Cómo se gana una mano.' },
  { id: 'truco', title: 'El truco', blurb: 'Cantar, querer y no querer.' },
  { id: 'envido', title: 'El envido', blurb: 'Contar los tantos y cantarlos.' },
  { id: 'partida', title: 'Partida guiada', blurb: 'Una partida entera con consejos.' },
];

export const nextLesson = (id: LessonId): LessonMeta | null => LESSONS[LESSONS.findIndex((l) => l.id === id) + 1] ?? null;

// --- Progreso ---

const KEY = 'truco-libre/v1/learn';

export function loadDone(): LessonId[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LessonId[]) : [];
  } catch {
    return [];
  }
}

export function markDone(id: LessonId): void {
  const done = loadDone();
  if (!done.includes(id)) localStorage.setItem(KEY, JSON.stringify([...done, id]));
}

// --- Pasos ---

export interface Guide {
  text: string;
  /** Qué se puede hacer (sin esto: tirar cartas, contestar y decir la verdad en el envido). */
  restrict?: (av: Available) => Available;
  hint?: Action | null;
}

export interface Deal {
  you: CardId[];
  rival: CardId[];
  /** Quién es mano (sin esto, se alterna empezando por vos). */
  mano?: PlayerId;
}

export interface HandScript {
  deals: Deal[];
  /** Qué hace la compu. */
  rival: { truco?: 'quiero' | 'noQuiero'; envido?: 'quiero' | 'noQuiero'; callTruco?: number[] };
  guide: (s: GameState) => Guide;
  /** Lo que se dice al terminar la última mano. */
  end: (s: GameState) => string;
}

export type Step =
  | { kind: 'info'; title: string; text: string; cards?: CardId[]; ladder?: boolean }
  /** ¿Cuál gana? (o parda). */
  | { kind: 'which'; a: CardId; b: CardId; explain: string }
  /** ¿Cuántos tantos? */
  | { kind: 'count'; cards: CardId[]; options: number[]; explain: string }
  | { kind: 'hand'; script: HandScript };

// --- Qué se puede hacer ---

interface Keep {
  cards?: boolean;
  truco?: boolean;
  envido?: EnvidoCall[];
  answer?: boolean;
  declare?: number[];
  sonBuenas?: boolean;
}

export function only(av: Available, k: Keep): Available {
  return {
    ...av,
    playableCards: k.cards ? av.playableCards : [],
    truco: k.truco ? av.truco : null,
    envido: av.envido.filter((c) => k.envido?.includes(c)),
    quiero: !!k.answer && av.quiero,
    noQuiero: !!k.answer && av.noQuiero,
    declareOptions: av.declareOptions.filter((n) => k.declare?.includes(n)),
    sonBuenas: !!k.sonBuenas && av.sonBuenas,
    completableCards: [],
    noLlego: false,
    mazo: false,
    flor: false,
  };
}

const cardsOnly = (av: Available) => only(av, { cards: true });

/** Lo que queda permitido si el guion no dice otra cosa. */
export function basics(s: GameState): (av: Available) => Available {
  const T = envidoOf(s.hand.dealt![YOU]);
  return (av) => only(av, { cards: true, answer: true, declare: [T], sonBuenas: true });
}

// --- Narración de las bazas ---

const YOU: PlayerId = 0;
const RIVAL: PlayerId = 1;
const byPower = (cards: CardId[]) => [...cards].sort((a, b) => power(a) - power(b));

/** La carta que tiró la compu en esta baza y que todavía no contestaste. */
function onTable(s: GameState): CardId | null {
  const h = s.hand;
  return h.played[RIVAL].length > h.played[YOU].length ? h.played[RIVAL][h.played[YOU].length] : null;
}

/** Cómo salió la última baza, si se acaba de terminar. */
function bazaNews(s: GameState): string {
  const h = s.hand;
  const i = h.bazas.length - 1;
  if (i < 0 || h.played[YOU].length !== h.played[RIVAL].length) return '';
  const mine = cardName(h.played[YOU][i]);
  const theirs = cardName(h.played[RIVAL][i]);
  const r = h.bazas[i];
  if (r === YOU) return `Tu ${mine} le ganó al ${theirs}: baza para vos.`;
  if (r === RIVAL) return `El ${theirs} le ganó a tu ${mine}: baza para la compu.`;
  return `El ${mine} y el ${theirs} valen lo mismo: parda.`;
}

/** Explicación de la jugada de cartas en curso (sirve para cualquier mano). */
export function playGuide(s: GameState): Guide {
  const h = s.hand;
  const news = bazaNews(s);
  const lead = (t: string) => (news ? `${news} ${t}` : t);
  if (actor(s) === RIVAL) {
    if (h.played[YOU].length > h.played[RIVAL].length)
      return { text: `Tiraste el ${cardName(h.played[YOU].at(-1)!)}. Para ganar la baza, la compu necesita una carta más alta.` };
    return { text: lead('Ahora tira primero la compu.') };
  }
  const mine = byPower(h.hands![YOU]);
  const theirs = onTable(s);
  if (theirs) {
    const best = mine.find((c) => power(c) > power(theirs));
    if (!best) return { text: `La compu tiró el ${cardName(theirs)} y ninguna de tus cartas le gana: tirá la más baja y guardá las otras.`, restrict: cardsOnly, hint: { type: 'play', card: mine[0] } };
    const many = mine.filter((c) => power(c) > power(theirs)).length > 1;
    return {
      text: `La compu tiró el ${cardName(theirs)}. Para ganar la baza tirá una carta más alta${many ? `: conviene la más baja que le gane (el ${cardName(best)}), así guardás las fuertes` : ` (el ${cardName(best)})`}.`,
      restrict: cardsOnly,
      hint: { type: 'play', card: best },
    };
  }
  if (h.bazas.length === 0) return { text: 'Te toca abrir la baza: tirá una carta.', restrict: cardsOnly };
  const won = h.bazas.includes(YOU);
  const parda = h.bazas.includes('parda');
  const situation = parda
    ? 'Hubo parda: el que gane esta baza se lleva la mano.'
    : won && h.bazas.length === 1
      ? 'Abrís vos porque ganaste la anterior. Si ganás esta, la mano es tuya.'
      : 'Van una baza cada uno: esta define la mano.';
  return { text: lead(situation), restrict: cardsOnly, hint: { type: 'play', card: mine.at(-1)! } };
}

/** La compu de las lecciones: juega simple y hace lo que dice el guion. */
export function rivalAction(s: GameState, plan: HandScript['rival']): Action | null {
  const h = s.hand;
  const av = available(s, RIVAL);
  switch (h.phase) {
    case 'respondTruco':
      return { type: plan.truco ?? 'quiero' };
    case 'respondEnvido':
      return { type: plan.envido ?? 'quiero' };
    case 'declare': {
      const T = envidoOf(h.dealt![RIVAL]);
      return av.declareOptions.includes(T) ? { type: 'declare', points: T } : { type: 'sonBuenas' };
    }
    case 'play': {
      if (plan.callTruco?.includes(h.number) && av.truco === 1 && h.played[RIVAL].length === 0) return { type: 'truco' };
      const mine = byPower(av.playableCards);
      if (mine.length === 0) return null;
      const theirs = h.played[YOU].length > h.played[RIVAL].length ? h.played[YOU][h.played[RIVAL].length] : null;
      if (!theirs) return { type: 'play', card: mine.at(-1)! };
      return { type: 'play', card: mine.find((c) => power(c) > power(theirs)) ?? mine[0] };
    }
    default:
      return null;
  }
}

// --- Las lecciones ---

const firstCard = (s: GameState) => s.hand.played[YOU].length === 0 && s.hand.played[RIVAL].length === 0;

const CARTAS: Step[] = [
  {
    kind: 'info',
    title: 'La baraja',
    text: 'El truco se juega con la baraja española de 40 cartas: cuatro palos (espada, basto, oro y copa), del 1 al 7 y del 10 al 12. No hay 8 ni 9. Al 1 se le dice ancho.',
    cards: ['1-espada', '4-basto', '7-oro', '12-copa'],
  },
  {
    kind: 'info',
    title: 'Las cuatro más fuertes',
    text: 'Arriba de todo están el ancho de espada (la más fuerte del mazo), el ancho de basto, el 7 de espada y el 7 de oro, en ese orden.',
    cards: ['1-espada', '1-basto', '7-espada', '7-oro'],
  },
  {
    kind: 'info',
    title: 'Todas en orden',
    text: 'Después van por número: los 3, los 2, los anchos falsos (oro y copa), los 12, 11 y 10, los 7 falsos (copa y basto), y al final 6, 5 y 4. Las de la misma fila valen lo mismo: si se cruzan, es parda (empate).',
    ladder: true,
  },
  { kind: 'which', a: '7-oro', b: '3-espada', explain: 'El 7 de oro es una de las cuatro más fuertes: le gana a cualquier 3.' },
  { kind: 'which', a: '12-espada', b: '3-copa', explain: 'Fuera de las cuatro más fuertes manda el número, y el 3 le gana al 12. El palo no importa.' },
  { kind: 'which', a: '1-copa', b: '2-basto', explain: 'El ancho de copa es un ancho falso: le ganan los 3 y los 2.' },
  { kind: 'which', a: '7-copa', b: '10-oro', explain: 'El 7 de copa es un 7 falso: vale menos que el 10, el 11 y el 12.' },
  { kind: 'which', a: '2-espada', b: '2-oro', explain: 'Los dos son 2 y fuera de las cuatro más fuertes el palo no cuenta: es parda.' },
  { kind: 'which', a: '1-basto', b: '1-espada', explain: 'El ancho de espada es la carta más fuerte del mazo; el de basto, la segunda.' },
];

const BAZAS: Step[] = [
  {
    kind: 'hand',
    script: {
      deals: [{ you: ['1-espada', '3-basto', '4-oro'], rival: ['2-copa', '10-espada', '6-basto'], mano: RIVAL }],
      rival: {},
      guide(s) {
        const h = s.hand;
        if (firstCard(s))
          return {
            text: 'Cada uno tiene 3 cartas y se tiran de a una: cada vuelta es una baza, y la gana la carta más alta. El que gana 2 bazas se lleva la mano. Esta vez es mano la compu, así que tira primero.',
          };
        if (h.bazas.length === 0 && actor(s) === YOU)
          return {
            text: 'La compu tiró el 2 de copa. Para ganarlo necesitás una carta más alta: tenés el 3 de basto y el ancho de espada. Conviene la más baja que le gane (el 3) y guardar el ancho, que le gana a todo.',
            restrict: cardsOnly,
            hint: { type: 'play', card: '3-basto' },
          };
        return playGuide(s);
      },
      end: (s) =>
        s.hand.winner === YOU
          ? '¡Ganaste la mano! Sin cantar nada, una mano vale 1 punto. Si dos cartas valen lo mismo la baza es parda, y la define la baza siguiente.'
          : 'Esta vez ganó la compu. Sin cantar nada, una mano vale 1 punto. Probá de nuevo: con la más baja que gane, guardás las fuertes.',
    },
  },
];

const TRUCO: Step[] = [
  {
    kind: 'hand',
    script: {
      deals: [
        { you: ['1-espada', '7-espada', '3-copa'], rival: ['2-oro', '12-basto', '6-espada'] },
        { you: ['4-oro', '5-basto', '11-copa'], rival: ['1-basto', '7-oro', '2-copa'] },
      ],
      rival: { truco: 'quiero', callTruco: [2] },
      guide(s) {
        const h = s.hand;
        const a = actor(s);
        if (h.number === 1) {
          if (h.trucoLevel === 0 && !h.pendingTruco)
            return {
              text: 'Tenés el ancho de espada y el 7 de espada, dos de las cartas más fuertes. Con cartas así se canta truco: si la compu quiere, la mano vale 2 puntos en vez de 1. Tocá Truco.',
              restrict: (av) => only(av, { truco: true }),
              hint: { type: 'truco' },
            };
          if (h.pendingTruco) return { text: 'Cantaste truco. Si la compu quiere, se juega por 2 puntos. Si no quiere, te llevás 1 y termina la mano.' };
          if (firstCard(s)) return { text: 'La compu quiso: ahora la mano vale 2 puntos. Jugá tus cartas.', restrict: cardsOnly };
          return playGuide(s);
        }
        if (a === RIVAL && !h.pendingTruco && h.trucoLevel === 0) return { text: 'Ahora es mano la compu: empieza ella.' };
        if (h.pendingTruco && a === YOU)
          return {
            text: 'La compu cantó truco. Tus cartas son bajas (4, 5 y 11): si querés y perdés, se lleva 2 puntos. Si no querés, se lleva 1 y termina la mano. Acá conviene no querer.',
            restrict: (av) => only(av, { answer: true }),
            hint: { type: 'noQuiero' },
          };
        return playGuide(s);
      },
      end: (s) => {
        const h = s.hand;
        if (h.number === 1) return '¡Ganaste el truco: +2 puntos! Ahora es mano la compu. Tocá "Siguiente mano".';
        const raise =
          'Después del truco viene el retruco (3 puntos) y el vale cuatro (4). Solo puede subir el que dijo quiero la última vez.';
        return h.endReason === 'noquiero'
          ? `No quisiste: la compu se lleva 1 punto y no arriesgaste 2. ${raise}`
          : `Quisiste con cartas bajas y la compu se llevó 2 puntos: no querer te costaba solo 1. ${raise}`;
      },
    },
  },
];

const ENVIDO: Step[] = [
  {
    kind: 'info',
    title: 'Los tantos',
    text: 'El envido se juega con los tantos de tus 3 cartas. Si tenés dos del mismo palo: 20 más lo que valen esas dos. Del 1 al 7 valen su número; el 10, el 11 y el 12 valen 0. Si no tenés dos del mismo palo, tus tantos son tu carta más alta.',
    cards: ['6-espada', '7-espada', '2-oro'],
  },
  { kind: 'count', cards: ['6-espada', '7-espada', '2-oro'], options: [15, 33, 7], explain: '6 y 7 de espada: 20 + 6 + 7 = 33, lo máximo que se puede tener.' },
  { kind: 'count', cards: ['12-copa', '5-copa', '3-oro'], options: [25, 8, 17], explain: '12 y 5 de copa: 20 + 0 + 5 = 25. El 12 vale 0.' },
  { kind: 'count', cards: ['1-basto', '6-oro', '10-espada'], options: [7, 27, 6], explain: 'No hay dos del mismo palo: vale la más alta, el 6.' },
  { kind: 'count', cards: ['11-oro', '10-oro', '4-espada'], options: [20, 4, 21], explain: '11 y 10 de oro: 20 + 0 + 0 = 20. Las figuras valen 0, pero el par suma 20.' },
  {
    kind: 'hand',
    script: {
      deals: [{ you: ['7-copa', '6-copa', '1-espada'], rival: ['5-oro', '4-oro', '2-basto'] }],
      rival: { envido: 'quiero' },
      guide(s) {
        const h = s.hand;
        const e = h.envido;
        const a = actor(s);
        if (e.status === 'none' && firstCard(s) && a === YOU)
          return {
            text: 'Tenés 7 y 6 de copa: 20 + 7 + 6 = 33 de envido, lo máximo. El envido se canta antes de tirar tu primera carta. Tocá Envido.',
            restrict: (av) => only(av, { envido: ['envido'] }),
            hint: { type: 'envido', call: 'envido' },
          };
        if (e.status === 'pending')
          return { text: 'Cantaste envido. Si la compu quiere, gana el que tenga más tantos y se lleva 2 puntos. Si no quiere, te llevás 1.' };
        if (h.phase === 'declare' && a === YOU)
          return {
            text: 'La compu quiso. Ahora cada uno dice sus tantos, y empieza el mano: vos. Decí tus 33.',
            restrict: (av) => only(av, { declare: [33] }),
            hint: { type: 'declare', points: 33 },
          };
        if (h.phase === 'declare') return { text: 'Dijiste 33. Ahora la compu: si tiene más, lo dice; si no, dice "son buenas".' };
        if (e.status === 'accepted' && firstCard(s))
          return {
            text: 'La compu dijo "son buenas": tus 33 ganan el envido (+2 puntos). Al final de la mano mostrás las cartas para demostrarlo. Ahora jugá las cartas como siempre.',
            restrict: cardsOnly,
          };
        return playGuide(s);
      },
      end: () =>
        'Ganaste el envido: +2 puntos. El real envido vale 3, y la falta envido, lo que le falta al que va ganando para terminar la partida. Si no quieren, el que cantó se lleva 1.',
    },
  },
];

export const STEPS: Record<Exclude<LessonId, 'partida'>, Step[]> = {
  cartas: CARTAS,
  bazas: BAZAS,
  truco: TRUCO,
  envido: ENVIDO,
};

/** Las cartas por fuerza, de la más fuerte a la más débil, agrupadas (las de una fila empatan). */
export const LADDER: CardId[][] = [
  ['1-espada'],
  ['1-basto'],
  ['7-espada'],
  ['7-oro'],
  ['3-espada', '3-basto', '3-oro', '3-copa'],
  ['2-espada', '2-basto', '2-oro', '2-copa'],
  ['1-oro', '1-copa'],
  ['12-espada', '12-basto', '12-oro', '12-copa'],
  ['11-espada', '11-basto', '11-oro', '11-copa'],
  ['10-espada', '10-basto', '10-oro', '10-copa'],
  ['7-copa', '7-basto'],
  ['6-espada', '6-basto', '6-oro', '6-copa'],
  ['5-espada', '5-basto', '5-oro', '5-copa'],
  ['4-espada', '4-basto', '4-oro', '4-copa'],
];
