interface Props {
  title: string;
  subtitle: string;
  muted: boolean;
  net: boolean;
  onSound: () => void;
  onLog: () => void;
  onSettings: () => void;
  onRules: () => void;
  onLeave: () => void;
  /** null = no hay a dónde mandar reportes todavía (no se muestra). */
  onFeedback: (() => void) | null;
  onClose: () => void;
}

/** Menú de la partida (reemplaza la barra de arriba para dejarle la pantalla a la mesa). */
export function GameMenu({ title, subtitle, muted, net, onSound, onLog, onSettings, onRules, onLeave, onFeedback, onClose }: Props) {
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
          {onFeedback && (
            <button type="button" className="menu-wide" onClick={then(onFeedback)}>
              <span aria-hidden="true">💬</span>
              ¿Algo que debamos mejorar?
            </button>
          )}
          <button type="button" className="menu-leave" onClick={then(onLeave)}>
            <span aria-hidden="true">🚪</span>
            {net ? 'Salir de la sala' : 'Nueva partida'}
          </button>
        </div>
      </div>
    </div>
  );
}
