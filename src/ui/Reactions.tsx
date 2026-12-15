import { useState } from 'react';
import { EMOJI_IDS, FRASE_IDS, REACTIONS, STICKER_IDS, type ReactionId } from '../reactions';
import { fromWatcher, type ShownReaction } from '../app/useReactions';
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

/** Las reacciones de los que miran (solo emojis), al costado de la mesa con el nombre. */
export function WatcherPops({ shown }: { shown: ShownReaction[] }) {
  const list = shown.filter(fromWatcher);
  if (list.length === 0) return null;
  return (
    <div className="watch-pops">
      {list.map((x) => (
        <div key={x.id} className="watch-pop" role="status" aria-label={`${x.name ?? 'Alguien'}: ${REACTIONS[x.r].label}`}>
          <span className="watch-pop-emoji" aria-hidden="true">
            {REACTIONS[x.r].text}
          </span>
          <span className="watch-pop-name">👀 {x.name ?? 'Alguien'}</span>
        </div>
      ))}
    </div>
  );
}

/** Lo que necesitan las pantallas de la partida en red para "mirar". */
export interface WatchProps {
  /** Quiénes miran (null = la sala no deja mirar). */
  names: string[] | null;
  /** Vos solo mirás. */
  self: boolean;
  onLeave: () => void;
}

/** "👀 2" en la cabecera del turno: tocándolo, quiénes miran. */
export function WatchersChip({ names }: { names: string[] }) {
  const [open, setOpen] = useState(false);
  if (names.length === 0) return null;
  const label = `${names.length} mirando: ${names.join(', ')}`;
  return (
    <span className="watchers-wrap">
      <button type="button" className="watchers-chip" onClick={() => setOpen(!open)} aria-label={label} aria-expanded={open} title={label}>
        👀 {names.length}
      </button>
      {open && (
        <span className="watchers-list" role="status" onClick={() => setOpen(false)}>
          <strong>{names.length === 1 ? 'Mira' : `${names.length} mirando`}:</strong> {names.join(', ')}
        </span>
      )}
    </span>
  );
}

/** En lugar de tus cartas, cuando solo mirás. */
export function WatchBox({ onLeave }: { onLeave: () => void }) {
  return (
    <section className="watch-box" aria-label="Estás mirando">
      <p className="watch-box-title">👀 Estás mirando</p>
      <p className="watch-box-text">No ves las cartas de nadie: solo lo que se juega en la mesa.</p>
      <button type="button" className="btn btn-mazo" onClick={onLeave}>
        Dejar de mirar
      </button>
    </section>
  );
}

interface SheetProps {
  onPick: (r: ReactionId) => void;
  onClose: () => void;
  muted: boolean;
  onMute: (v: boolean) => void;
  /** "al rival" / "a los rivales". */
  rivals: string;
  /** El que mira: solo emojis, sin silenciar. */
  emojiOnly?: boolean;
}

/** Hoja de abajo con las reacciones fijas: emojis, frases y stickers (sin chat libre). */
export function ReactSheet({ onPick, onClose, muted, onMute, rivals, emojiOnly }: SheetProps) {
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
        {!emojiOnly && (
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
