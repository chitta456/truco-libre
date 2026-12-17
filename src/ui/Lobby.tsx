import { useEffect, useState } from 'react';
import { Switch } from './controls';
import { CHALLENGE_TTL_MS } from '../friends';
import { teamOf } from '../engine';
import { inviteLink } from '../net/protocol';
import { publicBase } from '../links';

/** Del que creó la sala: si deja mirar y quiénes miran. */
export interface WatchInfo {
  allowed: boolean;
  names: string[];
}

/** Pantallas de la sala antes de que arranque la partida. */
export type LobbyView =
  /** reto: el amigo al que retaste (la sala se abrió para él); retoSent: el servidor ya lo tiene. */
  | { kind: 'hosting'; code: string | null; summary: string; reto?: string; retoSent?: boolean; watch: WatchInfo }
  | { kind: 'joining'; code: string }
  /** Entrando a mirar (o esperando que empiece la partida que vas a mirar). */
  | { kind: 'watching'; code: string; summary?: string; seats?: (string | null)[] }
  /** Entraste con un link de invitación: falta tu nombre. */
  | { kind: 'invited'; code: string }
  /** Sala de equipos que creaste. seats: quién está en cada lugar (null = la compu); tokens: de los invitados. */
  | { kind: 'teamHosting'; code: string | null; summary: string; seats: (string | null)[]; tokens: (string | null)[]; watch: WatchInfo }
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
  /** El que creó la sala: dejar mirar o no. */
  onWatchAllowed?: (allowed: boolean) => void;
  /** Retaste a un amigo y ya aceptó (está entrando). */
  retoAccepted?: boolean;
}

export function Lobby({ view, defaultName, onJoin, onCancel, onStart, onSwap, hint, onWatchAllowed, retoAccepted }: Props) {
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
          {onWatchAllowed && <WatchSwitch watch={view.watch} onChange={onWatchAllowed} />}
        </section>
      )}
      {view.kind === 'hosting' && view.reto && (
        <ChallengeWait
          name={view.reto}
          summary={view.summary}
          stage={retoAccepted ? 'accepted' : view.retoSent ? 'waiting' : view.code ? 'sending' : 'opening'}
          onCancel={onCancel}
        />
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
          {onWatchAllowed && <WatchSwitch watch={view.watch} onChange={onWatchAllowed} />}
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

      {view.kind === 'watching' && (
        <section className="setup-felt">
          <h2 className="field-label">👀 Mirar · Sala {view.code}</h2>
          {view.summary && <p className="room-summary">{view.summary}</p>}
          {view.seats && (
            <p className="field-hint">En la sala: {view.seats.filter((x) => x !== null).join(', ')}</p>
          )}
          <p className="waiting">{view.summary ? 'Esperando que empiece la partida…' : 'Entrando a mirar…'}</p>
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

/**
 * Retaste a un amigo: cartel en el medio hasta que entra (pedido de Adriano 17/12/2026: "la envías y queda en nada…
 * parece que se trabó"). Pasos: se abre la sala, se manda el reto, se espera que acepte (con lo que falta para que se
 * venza) y, si aceptó, se espera que entre. Tocar afuera no hace nada; el "atrás" de Android pregunta si cancelar.
 */
function ChallengeWait({
  name,
  summary,
  stage,
  onCancel,
}: {
  name: string;
  summary: string;
  stage: 'opening' | 'sending' | 'waiting' | 'accepted';
  onCancel: () => void;
}) {
  const left = useCountdown(stage === 'waiting', CHALLENGE_TTL_MS);
  const text =
    stage === 'opening'
      ? 'Preparando la mesa'
      : stage === 'sending'
        ? 'Mandando el reto'
        : stage === 'waiting'
          ? `Esperando que ${name} acepte`
          : `¡${name} aceptó! Entrando a la partida`;
  return (
    <div
      className="modal update-modal"
      // Solo el "atrás" de Android (hace click acá desde el código) pregunta; un toque de verdad afuera no hace nada.
      onClick={(e) => e.target === e.currentTarget && !e.isTrusted && confirm(`¿Cancelar el reto a ${name}?`) && onCancel()}
    >
      <div className="update-notice challenge-notice challenge-wait" role="dialog" aria-labelledby="challenge-wait-title" aria-live="polite">
        <p className="challenge-icon" aria-hidden="true">
          🃏
        </p>
        <h2 id="challenge-wait-title">Reto a {name}</h2>
        <p className="update-small">{summary}</p>
        <ol className="challenge-steps" aria-hidden="true">
          <li className={stage === 'opening' || stage === 'sending' ? 'now' : 'done'}>Enviado</li>
          <li className={stage === 'waiting' ? 'now' : stage === 'accepted' ? 'done' : ''}>Que acepte</li>
          <li className={stage === 'accepted' ? 'now' : ''}>¡A jugar!</li>
        </ol>
        <p className="waiting challenge-status">
          {text}
          <span className="dots" aria-hidden="true">
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </p>
        {stage === 'waiting' && left !== null && <p className="update-small">Si no contesta, se cancela solo en {mmss(left)}.</p>}
        {stage !== 'accepted' && (
          <button type="button" className="update-later" onClick={onCancel}>
            Cancelar el reto
          </button>
        )}
      </div>
    </div>
  );
}

/** Milisegundos que faltan desde que `on` se prendió hasta `total` (null si está apagado); se actualiza cada segundo. */
function useCountdown(on: boolean, total: number): number | null {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) {
      setStart(null);
      return;
    }
    setStart(Date.now());
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [on]);
  return start === null ? null : Math.max(0, total - (now - start));
}

function mmss(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Dejar mirar la partida (hasta 4, sin ver las cartas de nadie) y quiénes miran. */
function WatchSwitch({ watch, onChange }: { watch: WatchInfo; onChange: (allowed: boolean) => void }) {
  return (
    <div className="lobby-watch">
      <Switch
        title="Dejar mirar"
        text={
          watch.allowed
            ? watch.names.length > 0
              ? `👀 Mirando: ${watch.names.join(', ')}`
              : 'Hasta 4 personas pueden mirar con el código, sin ver las cartas de nadie.'
            : 'Nadie puede mirar esta partida.'
        }
        on={watch.allowed}
        onChange={onChange}
      />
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
