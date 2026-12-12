import { createPortal } from 'react-dom';
import type { Toast } from '../app/useRewards';
import { ACHIEVEMENTS, TIER_NAME, TIER_REWARD, dailyFor, today, type Progress } from '../rewards';

/** Avance de hoy (si el guardado es de otro día, todo en cero). */
function todayOf(progress: Progress) {
  const date = today();
  const same = progress.daily.date === date;
  return dailyFor(date).map((c) => ({
    challenge: c,
    done: same ? (progress.daily.done[c.id] ?? 0) : 0,
    paid: same && progress.daily.paid.includes(c.id),
  }));
}

/** En Jugar: monedas y desafíos de hoy, en una línea. */
export function DailyStrip({ coins, progress, onOpen }: { coins: number; progress: Progress; onOpen: () => void }) {
  const paid = paidToday(progress);
  return (
    <button type="button" className="daily-strip" onClick={onOpen}>
      <span className="coins">🪙 {coins}</span>
      <span className="daily-strip-text">
        <strong>Desafíos de hoy</strong>
        <span>{paid === 3 ? '¡Todos hechos! Mañana hay más.' : `${paid} de 3 hechos`}</span>
      </span>
      <i className="mode-go" aria-hidden="true">
        ›
      </i>
    </button>
  );
}

function Bar({ value, goal }: { value: number; goal: number }) {
  return (
    <span className="reward-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value}>
      <span style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} />
    </span>
  );
}

/** Cuántos de los 3 desafíos de hoy ya se cobraron. */
export function paidToday(progress: Progress): number {
  return todayOf(progress).filter((d) => d.paid).length;
}

/** Los 3 desafíos de hoy con su avance (pantalla de desafíos y menú de la partida). */
export function TodayChallenges({ progress }: { progress: Progress }) {
  return (
    <ul className="reward-list">
      {todayOf(progress).map(({ challenge: c, done, paid }) => (
        <li key={c.id} className={paid ? 'done' : ''}>
          <span className={`reward-tier tier-${c.tier}`}>{TIER_NAME[c.tier]}</span>
          <span className="reward-text">
            <strong>{c.text}</strong>
            {c.goal > 1 && !paid && <Bar value={done} goal={c.goal} />}
          </span>
          <span className="reward-prize">{paid ? '✓' : `🪙 ${TIER_REWARD[c.tier]}`}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pantalla de desafíos: los del día, los logros y cómo se ganan monedas. */
export function Challenges({ coins, progress, onShop }: { coins: number; progress: Progress; onShop: () => void }) {
  const claimed = new Set(progress.claimed);
  const achievements = [...ACHIEVEMENTS].sort((a, b) => Number(claimed.has(a.id)) - Number(claimed.has(b.id)));
  return (
    <section className="setup-felt rewards">
      <div className="rewards-head">
        <span className="coins" aria-label={`${coins} monedas`}>
          🪙 {coins}
        </span>
        <button type="button" className="link-btn" onClick={onShop}>
          Ir a la tienda ›
        </button>
      </div>

      <h3 className="field-label">Hoy</h3>
      <TodayChallenges progress={progress} />
      <p className="field-hint">Cambian a la medianoche. Cuentan contra la compu y en red.</p>

      <h3 className="field-label">Logros</h3>
      <ul className="reward-list">
        {achievements.map((a) => {
          const got = claimed.has(a.id);
          const value = Math.min(a.goal, progress.stats[a.stat]);
          return (
            <li key={a.id} className={got ? 'done' : ''}>
              <span className="reward-text">
                <strong>{a.title}</strong>
                <span>{a.text}</span>
                {!got && a.goal > 1 && (
                  <span className="reward-count">
                    <Bar value={value} goal={a.goal} /> {value}/{a.goal}
                  </span>
                )}
              </span>
              <span className="reward-prize">{got ? '✓' : `🪙 ${a.reward}`}</span>
            </li>
          );
        })}
      </ul>

      <h3 className="field-label">Cómo se ganan monedas</h3>
      <ul className="reward-how">
        <li>
          Ganar una partida: 🪙 20 a 15 puntos, 🪙 35 a 30, 🪙 10 a 6 exacto. Terminar una que perdiste: 🪙 5.
        </li>
        <li>Los desafíos de hoy y los logros.</li>
        <li>Pronto: mirar un video si querés (nunca obligatorio) o comprar monedas.</li>
      </ul>
      <p className="field-hint">Todo lo de la tienda es para que se vea lindo: no ayuda a ganar.</p>
    </section>
  );
}

/** Avisos de lo que se ganó ("+20 🪙 Ganaste la partida"), arriba de todo. */
export function Toasts({ toasts }: { toasts: Toast[] }) {
  if (!toasts.length) return null;
  return createPortal(
    <div className="toasts" role="status" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <div key={t.id} className="toast">
          {t.coins > 0 && <b>+{t.coins} 🪙</b>} {t.item && <b>🎁 {t.item}</b>} {t.text}
        </div>
      ))}
    </div>,
    document.body,
  );
}
