import { useEffect, useState } from 'react';
import type { FriendsApiHook } from '../app/useFriends';
import { SEARCH_MIN, parseFriendCode, rulesText, type ChallengeRules, type Friend, type IncomingChallenge, type Person } from '../friends';
import { friendLink } from '../links';
import { GoogleLogo, type AccountApi } from './Account';
import { Chips, Switch } from './controls';

const POINTS = [
  { id: 15, title: 'A 15' },
  { id: 30, title: 'A 30' },
] as const;

/**
 * Amigos (en la pantalla "Con amigos"): tu código para pasar por WhatsApp, agregar por código o por nombre, pedidos,
 * la lista (conectado, ganadas–perdidas) y retar. Sin chat.
 */
export function FriendsPanel({
  f,
  account,
  defaults,
  onChangeName,
}: {
  f: FriendsApiHook;
  account: AccountApi;
  /** Opciones del reto con las que arranca (las últimas que se eligieron en el inicio). */
  defaults: ChallengeRules;
  onChangeName: () => void;
}) {
  const [open, setOpen] = useState<Friend | null>(null);
  const viewing = f.viewing;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => viewing(), []);
  if (!f.available) return null;
  const s = f.state;

  return (
    <section className="setup-felt friends">
      <h2 className="field-label">
        Amigos
        {f.pushOn && (
          <span className="push-on" title="Los retos y pedidos llegan al instante" aria-label="avisos al instante">
            {' '}
            ⚡
          </span>
        )}
      </h2>
      {!account.account ? (
        <>
          <p className="account-pitch">Entrá con Google para agregar amigos y retarlos a una partida.</p>
          <button type="button" className="google-btn" disabled={account.status === 'signing'} onClick={() => void account.signIn()}>
            <GoogleLogo />
            {account.status === 'signing' ? 'Entrando…' : 'Continuar con Google'}
          </button>
          {f.link && <p className="field-hint">Después de entrar vas a poder agregar el código {f.link}.</p>}
        </>
      ) : f.status === 'name' ? (
        <>
          <p className="account-pitch">Tus amigos te ven con tu nombre: poné uno de 2 a 20 letras.</p>
          <button type="button" className="primary gold-btn" onClick={onChangeName}>
            Poner mi nombre
          </button>
        </>
      ) : !s ? (
        <p className="waiting">{f.status === 'offline' ? 'Sin conexión con el servidor. Se reintenta solo…' : 'Cargando…'}</p>
      ) : (
        <>
          {f.link && f.link !== s.me.code && !s.friends.some((x) => x.code === f.link) && (
            <div className="friend-row friend-ask">
              <span>
                Te pasaron el código <b>{f.link}</b>
              </span>
              <button type="button" className="btn btn-yes" disabled={f.busy} onClick={() => void f.add(f.link!)}>
                Agregar
              </button>
              <button type="button" className="icon-x" aria-label="No agregar" onClick={f.dropLink}>
                ✕
              </button>
            </div>
          )}
          {s.received.map((p) => (
            <div key={p.code} className="friend-row friend-ask">
              <span>
                <b>{p.name}</b> quiere ser tu amigo
              </span>
              <button type="button" className="btn btn-yes" disabled={f.busy} onClick={() => void f.answer(p.code, true)}>
                Aceptar
              </button>
              <button type="button" className="btn btn-no" disabled={f.busy} onClick={() => void f.answer(p.code, false)}>
                No
              </button>
            </div>
          ))}

          {s.friends.length === 0 ? (
            <p className="field-hint">Todavía no tenés amigos acá. Pasales tu código o buscalos por nombre.</p>
          ) : (
            <ul className="friend-list">
              {s.friends.map((x) => {
                const reto = f.challengeFrom(x.code);
                return (
                  <li key={x.code}>
                    <button type="button" className="friend-main" onClick={() => setOpen(x)}>
                      <i className={`dot ${x.playing ? 'busy' : x.online ? 'on' : ''}`} aria-hidden="true" />
                      <span className="friend-name">{x.name}</span>
                      <small>{reto ? 'te reta' : x.playing ? 'jugando' : x.online ? 'conectado' : ''}</small>
                      {(x.won > 0 || x.lost > 0) && (
                        <span className="friend-score" aria-label={`Ganaste ${x.won}, perdiste ${x.lost}`}>
                          {x.won}–{x.lost}
                        </span>
                      )}
                    </button>
                    {/* Si ya te retó, no se lo puede retar: se acepta su reto (0.1.1; si no, los avisos se pisan). */}
                    {reto ? (
                      <button
                        type="button"
                        className="btn btn-yes friend-go"
                        aria-label={`Aceptar el reto de ${x.name}`}
                        disabled={f.busy}
                        onClick={() => void f.accept(reto)}
                      >
                        Aceptar
                      </button>
                    ) : x.watch ? (
                      <button type="button" className="btn friend-go friend-watch" onClick={() => f.watch(x)}>
                        👀 Mirar
                      </button>
                    ) : (
                      <button type="button" className="btn btn-truco friend-go" onClick={() => setOpen(x)}>
                        Retar
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {s.sent.length > 0 && <p className="field-hint">Esperando que acepten: {s.sent.map((p) => p.name).join(', ')}.</p>}

          <AddFriend f={f} />
          <MyCode code={s.me.code} />

          {s.blocked.length > 0 && (
            <details className="friend-blocked">
              <summary>Bloqueados ({s.blocked.length})</summary>
              {s.blocked.map((p) => (
                <div key={p.code} className="friend-row">
                  <span>{p.name}</span>
                  <button type="button" className="btn" disabled={f.busy} onClick={() => void f.unblock(p.code)}>
                    Desbloquear
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      {open && (
        <FriendSheet
          friend={s?.friends.find((x) => x.code === open.code) ?? open}
          f={f}
          defaults={defaults}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function AddFriend({ f }: { f: FriendsApiHook }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Person[] | null>(null);
  const [searching, setSearching] = useState(false);
  const code = parseFriendCode(q);
  const s = f.state!;
  const known = (p: Person) =>
    p.code === s.me.code
      ? 'sos vos'
      : s.friends.some((x) => x.code === p.code)
        ? 'ya es tu amigo'
        : s.sent.some((x) => x.code === p.code)
          ? 'pedido enviado'
          : null;

  async function submit() {
    if (code) {
      if (await f.add(code)) {
        setQ('');
        setResults(null);
      }
      return;
    }
    if (q.trim().length < SEARCH_MIN) return;
    setSearching(true);
    setResults(await f.search(q));
    setSearching(false);
  }

  return (
    <div className="friend-add">
      <form
        className="join-row"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setResults(null);
          }}
          placeholder="Código de amigo o nombre"
          aria-label="Código de amigo o nombre"
          autoComplete="off"
          maxLength={20}
        />
        <button type="submit" className="primary" disabled={f.busy || searching || (!code && q.trim().length < SEARCH_MIN)}>
          {code ? 'Agregar' : 'Buscar'}
        </button>
      </form>
      {results && (
        <ul className="friend-results">
          {results.length === 0 && <li className="field-hint">No encontramos a nadie con ese nombre.</li>}
          {results.map((p) => {
            const k = known(p);
            return (
              <li key={p.code} className="friend-row">
                <span>
                  {p.name} <small>{p.code}</small>
                </span>
                {k ? (
                  <small>{k}</small>
                ) : (
                  <button type="button" className="btn btn-yes" disabled={f.busy} onClick={() => void f.add(p.code)}>
                    Agregar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Agregame como amigo en Trucardo, el truco argentino. Mi código es ${code}: ${friendLink(code)}`;
  return (
    <div className="room-code-box friend-code">
      <span className="field-label">Tu código de amigo</span>
      <p className="room-code" aria-label={`Tu código de amigo ${code}`}>
        {code}
      </p>
      <div className="friend-share">
        <a className="btn wa-btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          Pasarlo por WhatsApp
        </a>
        <button
          type="button"
          className="btn"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(code)
              .then(() => setCopied(true))
              .catch(() => prompt('Copiá tu código:', code));
          }}
        >
          {copied ? '¡Copiado!' : 'Copiar'}
        </button>
      </div>
    </div>
  );
}

/** Un amigo: retarlo (puntos y flor), cómo vienen entre ustedes, borrar y bloquear. */
function FriendSheet({ friend, f, defaults, onClose }: { friend: Friend; f: FriendsApiHook; defaults: ChallengeRules; onClose: () => void }) {
  const [rules, setRules] = useState<ChallengeRules>(defaults);
  const free = friend.online && !friend.playing;
  const reto = f.challengeFrom(friend.code);
  return (
    <div className="sheet-backdrop over-tabbar" onClick={onClose}>
      <div className="sheet friend-sheet" role="dialog" aria-label={friend.name} onClick={(e) => e.stopPropagation()}>
        <h3>
          <i className={`dot ${friend.playing ? 'busy' : friend.online ? 'on' : ''}`} aria-hidden="true" /> {friend.name}
        </h3>
        <p className="field-hint">
          {friend.playing ? 'Está jugando una partida.' : friend.online ? 'Está conectado.' : 'No está conectado ahora.'} Entre ustedes:
          ganaste {friend.won} y perdiste {friend.lost}.
        </p>
        {reto ? (
          // Ya te retó: no se lo puede retar (0.1.1), se contesta su reto.
          <div className="friend-challenged" role="group" aria-label={`Reto de ${friend.name}`}>
            <p>
              <b>{friend.name}</b> te está retando: truco 1 contra 1, {rulesText(reto)}.
            </p>
            <button
              type="button"
              className="primary big gold-btn"
              disabled={f.busy}
              onClick={() => {
                onClose();
                void f.accept(reto);
              }}
            >
              Aceptar su reto
            </button>
            <button
              type="button"
              className="update-later"
              onClick={() => {
                onClose();
                f.reject(reto);
              }}
            >
              No, gracias
            </button>
          </div>
        ) : (
          <>
            <Chips options={POINTS} value={rules.points} onChange={(points) => setRules({ ...rules, points })} />
            <Switch title="Con flor" text="" on={rules.flor} onChange={(flor) => setRules({ ...rules, flor })} />
            <button
              type="button"
              className="primary big gold-btn"
              disabled={!free}
              onClick={() => {
                onClose();
                f.challenge(friend, rules);
              }}
            >
              Retar {rulesText(rules)}
            </button>
            {!free && <p className="field-hint">Para retarlo tiene que tener Trucardo abierto y no estar jugando.</p>}
          </>
        )}
        {friend.watch && (
          <button
            type="button"
            className="btn friend-watch"
            onClick={() => {
              onClose();
              f.watch(friend);
            }}
          >
            👀 Mirar su partida
          </button>
        )}
        <div className="friend-sheet-actions">
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              if (!confirm(`¿Borrar a ${friend.name} de tus amigos?`)) return;
              onClose();
              void f.remove(friend.code);
            }}
          >
            Borrar de mis amigos
          </button>
          <button
            type="button"
            className="link-btn account-delete"
            onClick={() => {
              if (!confirm(`¿Bloquear a ${friend.name}? No va a poder buscarte, pedirte amistad ni retarte.`)) return;
              onClose();
              void f.block(friend.code);
            }}
          >
            Bloquear
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Tito te reta": aparece en el inicio (no en medio de una partida). Atrás o tocar afuera lo deja para después. */
export function ChallengeModal({ c, onAccept, onReject, onLater }: { c: IncomingChallenge; onAccept: () => void; onReject: () => void; onLater: () => void }) {
  return (
    <div className="modal update-modal" onClick={(e) => e.target === e.currentTarget && onLater()}>
      <div className="update-notice challenge-notice" role="dialog" aria-labelledby="challenge-title">
        <p className="challenge-icon" aria-hidden="true">
          🃏
        </p>
        <h2 id="challenge-title">{c.name} te reta</h2>
        <p>Truco 1 contra 1, {rulesText(c)}.</p>
        <button type="button" className="primary big gold-btn" onClick={onAccept}>
          Aceptar
        </button>
        <button type="button" className="update-later" onClick={onReject}>
          No, gracias
        </button>
      </div>
    </div>
  );
}
