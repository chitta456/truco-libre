import { useState } from 'react';
import type { Progress } from '../rewards';
import { TodayChallenges, paidToday } from './Rewards';

interface Props {
  title: string;
  subtitle: string;
  muted: boolean;
  net: boolean;
  /** Solo mirás la partida de otros. */
  watching?: boolean;
  onSound: () => void;
  onLog: () => void;
  onSettings: () => void;
  onRules: () => void;
  onLeave: () => void;
  /** null = no hay a dónde mandar reportes todavía (no se muestra). */
  onFeedback: (() => void) | null;
  /** Para ver los desafíos de hoy sin salir de la partida (null = no cuentan, p. ej. en el mismo celular). */
  progress: Progress | null;
  onClose: () => void;
}

/** Menú de la partida (reemplaza la barra de arriba para dejarle la pantalla a la mesa). */
export function GameMenu({ title, subtitle, muted, net, watching, onSound, onLog, onSettings, onRules, onLeave, onFeedback, progress, onClose }: Props) {
  const [daily, setDaily] = useState(false);
  const then = (f: () => void) => () => {
    onClose();
    f();
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet menu-sheet" role="dialog" aria-modal="true" aria-label="Menú" onClick={(e) => e.stopPropagation()}>
        <div className="menu-head">
          <div>
            <strong>{title}</strong>
            <span>{subtitle}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="menu-items">
          <button type="button" onClick={onSound}>
            <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
            {muted ? 'Activar sonido' : 'Silenciar'}
          </button>
          <button type="button" onClick={then(onLog)}>
            <span aria-hidden="true">📜</span>
            Historial
          </button>
          <button type="button" onClick={then(onSettings)}>
            <span aria-hidden="true">⚙️</span>
            Ajustes
          </button>
          <button type="button" onClick={then(onRules)}>
            <span aria-hidden="true">❓</span>
            Reglas
          </button>
          {progress && (
            <button type="button" className="menu-wide menu-daily" aria-expanded={daily} onClick={() => setDaily(!daily)}>
              <span aria-hidden="true">🎯</span>
              Desafíos de hoy
              <em>{paidToday(progress) === 3 ? '¡Todos hechos!' : `${paidToday(progress)} de 3`}</em>
            </button>
          )}
          {progress && daily && (
            <div className="menu-wide menu-daily-list">
              <TodayChallenges progress={progress} />
            </div>
          )}
          {onFeedback && (
            <button type="button" className="menu-wide" onClick={then(onFeedback)}>
              <span aria-hidden="true">💬</span>
              ¿Algo que debamos mejorar?
            </button>
          )}
          <button type="button" className="menu-leave" onClick={then(onLeave)}>
            <span aria-hidden="true">🚪</span>
            {watching ? 'Dejar de mirar' : net ? 'Salir de la sala' : 'Nueva partida'}
          </button>
        </div>
      </div>
    </div>
  );
}
