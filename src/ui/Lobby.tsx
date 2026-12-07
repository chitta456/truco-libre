import { useState } from 'react';
import { inviteLink } from '../net/protocol';

/** Pantallas de la sala antes de que arranque la partida. */
export type LobbyView =
  | { kind: 'hosting'; code: string | null; summary: string }
  | { kind: 'joining'; code: string }
  /** Entraste con un link de invitación: falta tu nombre. */
  | { kind: 'invited'; code: string };

interface Props {
  view: LobbyView;
  defaultName: string;
  onJoin: (name: string) => void;
  onCancel: () => void;
}

export function Lobby({ view, defaultName, onJoin, onCancel }: Props) {
  const [name, setName] = useState(defaultName);
  const [copied, setCopied] = useState(false);

  async function share(code: string) {
    const url = inviteLink(code);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Truco', text: `Vení a jugar al truco. Sala ${code}:`, url });
        return;
      } catch {
        // Si se cancela o no se puede, se copia.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      prompt('Copiá el link:', url);
    }
  }

  return (
    <div className="setup lobby">
      {view.kind === 'hosting' && (
        <section className="panel">
          <h2>Sala</h2>
          <p className="hint">{view.summary}</p>
          {view.code ? (
            <>
              <p className="room-code" aria-label={`Código de sala ${view.code}`}>
                {view.code}
              </p>
              <p className="hint">Pasale el código a la otra persona, o mandale el link. Tiene que entrar a esta misma página.</p>
              <button type="button" className="primary big" onClick={() => void share(view.code!)}>
                {copied ? '¡Link copiado!' : 'Compartir link'}
              </button>
              <p className="waiting">Esperando que entre…</p>
            </>
          ) : (
            <p className="waiting">Abriendo la sala…</p>
          )}
        </section>
      )}

      {view.kind === 'joining' && (
        <section className="panel">
          <h2>Sala {view.code}</h2>
          <p className="waiting">Entrando…</p>
        </section>
      )}

      {view.kind === 'invited' && (
        <section className="panel">
          <h2>Te invitaron a la sala {view.code}</h2>
          <label className="name-input p1">
            <span>Tu nombre</span>
            <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="button" className="primary big" onClick={() => onJoin(name.trim() || 'Jugador 2')}>
            Entrar
          </button>
        </section>
      )}

      <button type="button" onClick={onCancel}>
        {view.kind === 'invited' ? 'Volver' : 'Cancelar'}
      </button>
    </div>
  );
}
