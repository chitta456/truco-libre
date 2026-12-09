/** Historial de la partida (lo más nuevo arriba). */
export function LogModal({ log, onClose }: { log: string[]; onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-body log-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <h2>Historial</h2>
        <ol>
          {[...log].reverse().map((line, i) => (
            <li key={log.length - i}>{line}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
