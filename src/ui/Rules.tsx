import { marked } from 'marked';
import rulesMd from '../../REGLAS.md?raw';

const html = marked.parse(rulesMd, { async: false }) as string;

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-body" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <div className="rules" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}
