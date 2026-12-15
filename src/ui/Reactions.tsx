import { EMOJI_IDS, FRASE_IDS, REACTIONS, STICKER_IDS, type ReactionId } from '../reactions';
import type { ShownReaction } from '../app/useReactions';
import { Switch } from './controls';
import { Sticker } from './Stickers';

/** Botón de la cabecera del turno que abre la hoja de reacciones (apagado 3 s después de mandar una). */
export function ReactButton({ onOpen, cooling }: { onOpen: () => void; cooling: boolean }) {
  return (
    <button
      type="button"
      className={`icon-btn react-btn ${cooling ? 'cooling' : ''}`}
      onClick={onOpen}
      disabled={cooling}
      aria-label="Reacciones"
      title="Reacciones"
    >
      <span aria-hidden="true">😀</span>
    </button>
  );
}

/** Lo que se ve en la mesa: el emoji grande, la frase en un globo o el sticker animado. */
export function ReactionPop({ x, where }: { x: ShownReaction; where: 'top' | 'bottom' }) {
  const def = REACTIONS[x.r];
  return (
    <div className={`react-pop react-${def.kind} react-${where}`} role="status" aria-label={def.label}>
      {def.kind === 'sticker' ? <Sticker id={x.r} /> : def.text}
    </div>
  );
}

interface SheetProps {
  onPick: (r: ReactionId) => void;
  onClose: () => void;
  muted: boolean;
  onMute: (v: boolean) => void;
  /** "al rival" / "a los rivales". */
  rivals: string;
}

/** Hoja de abajo con las reacciones fijas: emojis, frases y stickers (sin chat libre). */
export function ReactSheet({ onPick, onClose, muted, onMute, rivals }: SheetProps) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet react-sheet" role="dialog" aria-modal="true" aria-label="Reacciones" onClick={(e) => e.stopPropagation()}>
        <div className="menu-head">
          <div>
            <strong>Reacciones</strong>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="react-grid react-emojis">
          {EMOJI_IDS.map((r) => (
            <button key={r} type="button" onClick={() => onPick(r)} aria-label={REACTIONS[r].label}>
              {REACTIONS[r].text}
            </button>
          ))}
        </div>
        <div className="react-grid react-frases">
          {FRASE_IDS.map((r) => (
            <button key={r} type="button" onClick={() => onPick(r)}>
              {REACTIONS[r].text}
            </button>
          ))}
        </div>
        <div className="react-grid react-stickers">
          {STICKER_IDS.map((r) => (
            <button key={r} type="button" onClick={() => onPick(r)} aria-label={REACTIONS[r].label}>
              <Sticker id={r} />
            </button>
          ))}
        </div>
        <div className="react-mute">
          <Switch title={`Silenciar ${rivals}`} text="No ves sus reacciones en esta partida." on={muted} onChange={onMute} />
        </div>
      </div>
    </div>
  );
}
