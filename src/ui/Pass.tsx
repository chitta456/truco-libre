import { DAILY_XP, PASS_LEVELS, daysLeft, matchXp, nextSeasonAt, seasonAt, type PassReward, type Season } from '../pass';
import type { Progress } from '../rewards';
import { today } from '../rewards';
import { SEASONS } from '../seasons';
import { DEFAULT_LOOK, itemByKey, owns, type Inventory, type ItemKind } from '../shop';
import { ItemPreview } from './Shop';

/** La temporada de hoy y cómo va el jugador en ella. */
function current(progress: Progress) {
  const date = today();
  const season = seasonAt(SEASONS, date);
  if (!season) return { season: null, next: nextSeasonAt(SEASONS, date), date, xp: 0, level: 0 };
  const mine = progress.pass.season === season.id;
  const xp = mine ? progress.pass.xp : 0;
  return { season, next: null, date, xp, level: mine ? progress.pass.level : 0 };
}

/** XP dentro del nivel que se está haciendo. */
function within(season: Season, xp: number, level: number) {
  if (level >= PASS_LEVELS) return { value: season.levelXp, goal: season.levelXp };
  return { value: xp - level * season.levelXp, goal: season.levelXp };
}

const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function Bar({ value, goal }: { value: number; goal: number }) {
  return (
    <span className="reward-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value}>
      <span style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} />
    </span>
  );
}

/** En Jugar: la temporada y el nivel, en una línea. */
export function PassStrip({ progress, onOpen }: { progress: Progress; onOpen: () => void }) {
  const { season, next, date, xp, level } = current(progress);
  if (!season) {
    if (!next) return null;
    return (
      <div className="daily-strip pass-strip off">
        <span className="pass-ticket" aria-hidden="true">
          🎟️
        </span>
        <span className="daily-strip-text">
          <strong>{next.name}</strong>
          <span>Empieza el {shortDate(next.start)}</span>
        </span>
      </div>
    );
  }
  const w = within(season, xp, level);
  return (
    <button type="button" className="daily-strip pass-strip" onClick={onOpen}>
      <span className="pass-level" aria-label={`Nivel ${level}`}>
        {level}
      </span>
      <span className="daily-strip-text">
        <strong>
          {season.short} · {level >= PASS_LEVELS ? '¡Pase completo!' : `nivel ${level} de ${PASS_LEVELS}`}
        </strong>
        <Bar value={w.value} goal={w.goal} />
        <span>Quedan {daysLeft(season, date)} días</span>
      </span>
      <i className="mode-go" aria-hidden="true">
        ›
      </i>
    </button>
  );
}

function RewardView({ reward, look }: { reward: PassReward; look: Record<ItemKind, string> }) {
  const item = reward.item ? itemByKey(reward.item) : undefined;
  if (item)
    return (
      <span className="pass-reward item">
        <ItemPreview item={item} look={look} />
        <span>{item.name}</span>
      </span>
    );
  return <span className="pass-reward coins-only">🪙 {reward.coins ?? 0}</span>;
}

interface Props {
  progress: Progress;
  inventory: Inventory;
  /** Lo que se está usando (para las muestras). */
  look: Record<ItemKind, string>;
  /** Hay cuentas (si no, el regalo de la beta no se puede recibir). */
  accounts: boolean;
  signedIn: boolean;
  onAccount: () => void;
}

/** Pantalla del pase: premio estrella, nivel, los 30 premios y cómo se gana experiencia. */
export function PassScreen({ progress, inventory, look, accounts, signedIn, onAccount }: Props) {
  const { season, next, date, xp, level } = current(progress);
  if (!season)
    return (
      <section className="setup-felt rewards">
        <p>{next ? `La ${next.name} empieza el ${shortDate(next.start)}.` : 'No hay ninguna temporada en curso.'}</p>
      </section>
    );
  const star = season.star ? itemByKey(season.star.item) : undefined;
  const starMine = star ? owns(inventory, star) : false;
  const w = within(season, xp, level);
  return (
    <section className="setup-felt rewards pass">
      <div className="pass-head">
        <h3>{season.name}</h3>
        <p>{season.theme}</p>
        <p className="field-hint">
          Hasta el {shortDate(season.end)} · quedan {daysLeft(season, date)} días
        </p>
      </div>

      {star && season.star && (
        <div className="pass-star">
          <ItemPreview item={star} look={{ ...DEFAULT_LOOK, ...look }} />
          <div>
            <span className="field-label">Premio estrella</span>
            <strong>Mazo {star.name}</strong>
            <span>{star.text}</span>
            {starMine ? (
              <span className="pass-got">✓ Ya es tuyo</span>
            ) : accounts && !signedIn ? (
              <button type="button" className="link-btn" onClick={onAccount}>
                {season.star.how}: entrá en Personalizar ›
              </button>
            ) : (
              <span className="field-hint">{season.star.how}.</span>
            )}
          </div>
        </div>
      )}

      <div className="pass-now">
        <span className="pass-level big">{level}</span>
        <span className="daily-strip-text">
          <strong>{level >= PASS_LEVELS ? '¡Completaste el pase!' : `Nivel ${level} de ${PASS_LEVELS}`}</strong>
          <Bar value={w.value} goal={w.goal} />
          <span>{level >= PASS_LEVELS ? `${xp} de experiencia` : `${w.value} / ${w.goal} para el nivel ${level + 1}`}</span>
        </span>
      </div>

      <h3 className="field-label">Camino gratis</h3>
      <ol className="pass-track">
        {season.free.map((r, i) => {
          const n = i + 1;
          const state = n <= level ? 'done' : n === level + 1 ? 'next' : '';
          return (
            <li key={n} className={state}>
              <span className="pass-n">{n}</span>
              <RewardView reward={r} look={look} />
              <span className="reward-prize">{n <= level ? '✓' : ''}</span>
            </li>
          );
        })}
      </ol>

      <h3 className="field-label">Cómo se gana experiencia</h3>
      <ul className="reward-how">
        <li>
          Terminar una partida: {matchXp({ won: false, target: 15, exact: false })} a 15 puntos,{' '}
          {matchXp({ won: false, target: 30, exact: false })} a 30. Ganarla da el doble.
        </li>
        <li>
          Desafíos del día: {DAILY_XP[0]}, {DAILY_XP[1]} y {DAILY_XP[2]} según lo difícil.
        </li>
        <li>Cada nivel son {season.levelXp}. Los premios llegan solos al subir de nivel.</li>
      </ul>
      <p className="field-hint">
        {accounts && !signedIn
          ? 'Sin cuenta, el pase queda en este celular. Con Google se guarda y lo seguís en cualquier dispositivo.'
          : 'Con tu cuenta, el pase se guarda y lo seguís en cualquier dispositivo.'}
      </p>
    </section>
  );
}
