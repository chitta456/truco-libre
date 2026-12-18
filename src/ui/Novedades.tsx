import { useEffect } from 'react';
import type { Novedad } from '../novedades';

/** "¿Qué hay de nuevo?": lo que trae la versión nueva (o varias, si se saltó alguna). */
export function NovedadesModal({ list, onClose }: { list: Novedad[]; onClose: () => void }) {
  // En la PC, Escape también la cierra.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="modal update-modal" role="dialog" aria-modal="true" aria-labelledby="novedades-title" onClick={onClose}>
      <div className="modal-body update-notice novedades" onClick={(e) => e.stopPropagation()}>
        <h2 id="novedades-title">¿Qué hay de nuevo?</h2>
        <div className="novedades-list">
          {list.map((n) => (
            <section key={n.version}>
              <h3>Versión {n.version}</h3>
              <ul>
                {n.items.map((it, i) => (
                  <li key={i}>{it}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <button type="button" className="primary big gold-btn update-go" onClick={onClose} autoFocus>
          ¡A jugar!
        </button>
      </div>
    </div>
  );
}
