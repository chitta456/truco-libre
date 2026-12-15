import { useState } from 'react';
import { teamOf } from '../engine';
import { inviteLink } from '../net/protocol';
import { publicBase } from '../links';

/** Pantallas de la sala antes de que arranque la partida. */
export type LobbyView =
  /** reto: el amigo al que retaste (la sala se abrió para él). */
  | { kind: 'hosting'; code: string | null; summary: string; reto?: string }
  | { kind: 'joining'; code: string }
  /** Entraste con un link de invitación: falta tu nombre. */
  | { kind: 'invited'; code: string }
  /** Sala de equipos que creaste. seats: quién está en cada lugar (null = la compu); tokens: de los invitados. */
  | { kind: 'teamHosting'; code: string | null; summary: string; seats: (string | null)[]; tokens: (string | null)[] }
  /** Entraste a una sala de equipos; you: tu lugar. */
  | { kind: 'teamJoined'; code: string; summary: string; seats: (string | null)[]; you: number };

interface Props {
  view: LobbyView;
  defaultName: string;
  onJoin: (name: string) => void;
  onCancel: () => void;
  /** Sala de equipos: empezar (la compu juega en los lugares libres). */
  onStart: () => void;
  /** Sala de equipos: pasar a un invitado al otro equipo. */
  onSwap: (token: string) => void;
  /** Aviso si la conexión tarda (sin internet, o no se puede conectar directo). */
  hint?: string | null;
}

export function Lobby({ view, defaultName, onJoin, onCancel, onStart, onSwap, hint }: Props) {
  const [name, setName] = useState(defaultName);
  const [copied, setCopied] = useState(false);

  async function share(code: string) {
    const url = inviteLink(code, publicBase());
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

  const codeBox = (code: string) => (
    <div className="room-code-box">
      <span className="field-label">Código de sala</span>
      <p className="room-code" aria-label={`Código de sala ${code}`}>
        {code}
      </p>
    </div>
  );

  return (
    <div className="setup lobby">
      {hint && (
        <p className="net-hint" role="status">
          {hint}
        </p>
      )}
      {view.kind === 'hosting' && (
        <section className="setup-felt">
          <h2 className="field-label">{view.reto ? `Reto a ${view.reto}` : 'Sala'}</h2>
          <p className="room-summary">{view.summary}</p>
          {view.reto ? (
            <p className="waiting">{view.code ? `Esperando que ${view.reto} acepte…` : 'Mandando el reto…'}</p>
          ) : view.code ? (
            <>
              {codeBox(view.code)}
              <p className="field-hint">
                Pasale el código a la otra persona, o mandale el link. Tiene que entrar a esta misma página.
              </p>
              <button type="button" className="primary big gold-btn" onClick={() => void share(view.code!)}>
                {copied ? '¡Link copiado!' : 'Compartir link'}
              </button>
              <p className="waiting">Esperando que entre…</p>
            </>
          ) : (
            <p className="waiting">Abriendo la sala…</p>
          )}
        </section>
      )}

      {view.kind === 'teamHosting' && (
        <section className="setup-felt">
          <h2 className="field-label">Sala</h2>
          <p className="room-summary">{view.summary}</p>
          {view.code ? (
            <>
              {codeBox(view.code)}
              <p className="field-hint">Pasales el código o el link. Los lugares que queden libres los juega la compu.</p>
              <button type="button" className="ghost-btn" onClick={() => void share(view.code!)}>
                {copied ? '¡Link copiado!' : 'Compartir link'}
              </button>
            </>
          ) : (
            <p className="waiting">Abriendo la sala…</p>
          )}
          <TeamSeats seats={view.seats} you={0} tokens={view.tokens} onSwap={onSwap} />
          <button type="button" className="primary big gold-btn" onClick={onStart} disabled={!view.code}>
            Empezar
          </button>
        </section>
      )}

      {view.kind === 'teamJoined' && (
        <section className="setup-felt">
          <h2 className="field-label">Sala {view.code}</h2>
          <p className="room-summary">{view.summary}</p>
          <TeamSeats seats={view.seats} you={view.you} />
          <p className="waiting">Esperando que empiece {view.seats[0] ?? 'el que creó la sala'}…</p>
        </section>
      )}

      {view.kind === 'joining' && (
        <section className="setup-felt">
          <h2 className="field-label">Sala {view.code}</h2>
          <p className="waiting">Entrando…</p>
        </section>
      )}

      {view.kind === 'invited' && (
        <section className="setup-felt">
          <h2 className="field-label">Te invitaron a jugar</h2>
          {codeBox(view.code)}
          <div className="field">
            <h3 className="field-label">Tu nombre</h3>
            <input
              className="setup-name"
              value={name}
              maxLength={16}
              aria-label="Tu nombre"
              placeholder="Tu nombre"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <button type="button" className="primary big gold-btn" onClick={() => onJoin(name.trim() || 'Jugador 2')}>
            Entrar
          </button>
        </section>
      )}

      <button type="button" className="ghost-btn lobby-cancel" onClick={onCancel}>
        {view.kind === 'invited' ? 'Volver' : 'Cancelar'}
      </button>
    </div>
  );
}

/** Los dos equipos de la sala, en orden de juego (la compu donde no hay nadie). */
function TeamSeats({
  seats,
  you,
  tokens,
  onSwap,
}: {
  seats: (string | null)[];
  you: number;
  tokens?: (string | null)[];
  onSwap?: (token: string) => void;
}) {
  const us = teamOf(you);
  return (
    <div className="lobby-teams">
      {[us, 1 - us].map((t) => (
        <div key={t} className={`lobby-team ${t === us ? 'ours' : 'theirs'}`}>
          <h3>{t === us ? 'Tu equipo' : 'Rivales'}</h3>
          <ol>
            {seats.map((name, q) =>
              teamOf(q) !== t ? null : (
                <li key={q} className={name === null ? 'cpu' : q === you ? 'you' : ''}>
                  <span>
                    {name ?? 'Compu'}
                    {q === you ? ' (vos)' : ''}
                  </span>
                  {tokens?.[q] && onSwap && (
                    <button type="button" className="swap-btn" onClick={() => onSwap(tokens[q]!)}>
                      Cambiar de equipo
                    </button>
                  )}
                </li>
              ),
            )}
          </ol>
        </div>
      ))}
    </div>
  );
}
