/**
 * Consejos para el que está aprendiendo: qué haría la IA (estilo calculadora, que no miente) y por qué, en palabras
 * simples. Las probabilidades salen de las mismas manos posibles del rival que usa la IA.
 */
import { cardName, envidoOf, power, type CardId } from '../engine/cards';
import { ENVIDO_NAMES, TRUCO_NAMES, envidoNoQuieroPoints, envidoQuieroPoints, trucoValue } from '../engine/game';
import { other, type Action, type GameState, type PlayerId, type TrucoLevel } from '../engine/types';
import { decideNormal, envidoChance, trucoChance } from './normal';

export interface Advice {
  action: Action;
  /** Qué hacer, corto ("Tirar el 3 de espada"). */
  label: string;
  reason: string;
}

/** Generador al azar fijo: el mismo estado da siempre el mismo consejo. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "7 de cada 10 veces", redondeado. */
export function chanceText(x: number): string {
  const n = Math.round(x * 10);
  if (n >= 10) return 'casi siempre';
  if (n <= 0) return 'casi nunca';
  return `${n} de cada 10 veces`;
}

/** "solo 2 de cada 10 veces" (sin el "solo" si es casi nunca). */
function fewText(x: number): string {
  const t = chanceText(x);
  return t === 'casi nunca' ? t : `solo ${t}`;
}

const pts = (n: number) => (n === 1 ? '1 punto' : `${n} puntos`);

/** Lo que conviene hacer, dicho corto (para el título del consejo). */
export function actionLabel(s: GameState, a: Action): string {
  switch (a.type) {
    case 'play':
      return `Tirar el ${cardName(a.card)}`;
    case 'truco': {
      const h = s.hand;
      const level = h.pendingTruco ? h.pendingTruco.level + 1 : h.trucoLevel + 1;
      return `Cantar ${TRUCO_NAMES[Math.min(level, 3)]}`;
    }
    case 'envido':
      return `Cantar ${ENVIDO_NAMES[a.call]}`;
    case 'quiero':
      return 'Querer';
    case 'noQuiero':
      return 'No querer';
    case 'declare':
      return `Decir ${a.points}`;
    case 'sonBuenas':
      return 'Decir "son buenas"';
    case 'flor':
      return 'Cantar flor';
    case 'mazo':
      return 'Irte al mazo';
    default:
      return '';
  }
}

function cardReason(s: GameState, me: PlayerId, card: CardId): string {
  const h = s.hand;
  const opp = other(me);
  const mine = [...h.hands![me]].sort((a, b) => power(a) - power(b));
  const i = h.played[me].length;
  const theirs = h.played[opp].length > i ? h.played[opp][i] : null;
  if (mine.length === 1) return 'Es tu última carta.';

  if (theirs) {
    const them = cardName(theirs);
    const beats = mine.filter((c) => power(c) > power(theirs));
    if (power(card) > power(theirs))
      return power(card) === power(beats[0])
        ? `Le gana al ${them} y es tu carta más baja que le gana: las más fuertes te quedan para después.`
        : `Le ganás al ${them} y te asegurás esta baza.`;
    if (power(card) === power(theirs))
      return i === 0
        ? `Empatás (parda). Con la primera parda, el que gane la segunda se lleva la mano.`
        : 'Empatás la baza (parda).';
    if (beats.length === 0) return `Ninguna de tus cartas le gana al ${them}: tirá la más baja y guardá las otras.`;
    return `Te conviene perder esta baza con tu carta más baja y guardar las buenas para las otras dos.`;
  }

  const strongest = power(card) === power(mine[mine.length - 1]);
  const weakest = power(card) === power(mine[0]);
  if (i === 0) {
    if (strongest) return 'Abrís con tu carta más fuerte para asegurarte la primera baza.';
    if (weakest) return 'Abrís con la más baja: si te la ganan, te quedan tus dos mejores para las otras dos bazas.';
    return 'Abrís con la del medio: si gana, ya tenés la primera; si pierde, te queda tu mejor carta.';
  }
  const parda = h.bazas.includes('parda');
  const won = h.bazas.includes(me);
  const situation = parda
    ? 'Hubo parda: el que gane esta baza se lleva la mano.'
    : won
      ? 'Ya ganaste una baza: si ganás esta, la mano es tuya.'
      : 'Esta baza define la mano.';
  if (strongest) return `${situation} Jugá tu carta más fuerte.`;
  return won && !parda ? `${situation} Guardá la más fuerte para la última.` : situation;
}

/** El consejo para `me` en este momento (null si no le toca o no hay nada que decidir). */
export function advise(s: GameState, me: PlayerId): Advice | null {
  const h = s.hand;
  const rng = seeded(h.number * 1009 + s.log.length);
  const action = decideNormal(s, me, { style: 'calculadora', rng });
  if (!action) return null;
  const chance = () => trucoChance(s, me, seeded(7));
  const envChance = () => envidoChance(s, me, seeded(11));
  const T = envidoOf(h.dealt![me]);

  let reason = '';
  switch (action.type) {
    case 'flor':
      reason = 'Tenés flor: las tres cartas del mismo palo. Cantala: vale 3 puntos.';
      break;

    case 'declare':
    case 'sonBuenas': {
      const said = h.envido.declarations[other(me)];
      if (me === h.mano) reason = `Sos mano: decís tus tantos primero. Decí la verdad: si ganás mintiendo, al mostrar las cartas perdés el envido.`;
      else if (action.type === 'declare') reason = `El rival dijo ${said} y vos tenés ${T}: le ganás.`;
      else
        reason =
          T === said
            ? `Los dos tienen ${T}: en un empate gana el mano, así que decí "son buenas".`
            : `El rival dijo ${said} y vos tenés ${T}: no le ganás, decí "son buenas".`;
      break;
    }

    case 'envido': {
      const name = ENVIDO_NAMES[action.call];
      const raising = h.phase === 'respondEnvido';
      const extra =
        action.call === 'real'
          ? ' El real envido vale 3.'
          : action.call === 'falta'
            ? ' Con la falta envido se juega lo que le falta al que va ganando para terminar.'
            : '';
      reason = `Tenés ${T} de envido: le ganás al rival ${chanceText(envChance())}.${
        raising ? ` Subí a ${name}.` : h.phase === 'respondTruco' ? ' Antes de contestar el truco podés cantar envido: "el envido está primero".' : ''
      }${extra}`;
      break;
    }

    case 'quiero':
    case 'noQuiero': {
      if (h.phase === 'respondEnvido') {
        const p = envChance();
        const q = envidoQuieroPoints(s);
        const nq = envidoNoQuieroPoints(h.envido.calls);
        reason =
          action.type === 'quiero'
            ? `Tenés ${T} de envido: le ganás ${chanceText(p)}. Querido se juegan ${pts(q)}; si no querés, el rival se lleva ${pts(nq)} seguro.`
            : `Tenés ${T} de envido: le ganás ${fewText(p)}. Si no querés, el rival se lleva ${pts(nq)} y no arriesgás ${pts(q)}.`;
      } else {
        const level = h.pendingTruco!.level;
        const p = chance();
        const nq = pts(trucoValue((level - 1) as TrucoLevel));
        reason =
          action.type === 'quiero'
            ? `Con tus cartas ganás la mano ${chanceText(p)}. Querido se juegan ${pts(trucoValue(level))}; si no querés, el rival se lleva ${nq} seguro.`
            : `Con tus cartas ganás la mano ${fewText(p)}. Si no querés, el rival se lleva ${nq} y no arriesgás ${pts(trucoValue(level))}.`;
      }
      break;
    }

    case 'truco': {
      const level = (h.pendingTruco ? h.pendingTruco.level + 1 : h.trucoLevel + 1) as TrucoLevel;
      reason = `Con tus cartas ganás la mano ${chanceText(chance())}. Con ${TRUCO_NAMES[level]}, la mano pasa a valer ${pts(trucoValue(level))}.`;
      break;
    }

    case 'play':
      reason = cardReason(s, me, action.card);
      break;

    default:
      return null;
  }
  return { action, label: actionLabel(s, action), reason };
}
