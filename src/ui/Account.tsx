import { useState } from 'react';
import type { useAccount } from '../app/useAccount';

export type AccountApi = ReturnType<typeof useAccount>;

/** El logo de Google para el botón (como pide su guía de marca para "Continuar con Google"). */
export function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const STATUS_TEXT = {
  idle: 'Tus monedas, compras y desafíos se guardan en tu cuenta.',
  signing: 'Entrando…',
  syncing: 'Guardando…',
  offline: 'Sin conexión: se guarda cuando vuelva internet.',
  error: 'El servidor no responde: lo nuevo queda en este celular y se guarda en tu cuenta cuando vuelva.',
  outdated: 'Hay una versión nueva: actualizá Trucardo para guardar en tu cuenta. Lo que ganes queda en este celular hasta entonces.',
} as const;

/** Mientras entra: qué hacer (iPhone: la ventana de Google es aparte) y cómo dejar de esperar. */
function Waiting({ a }: { a: AccountApi }) {
  if (a.status !== 'signing') return null;
  return (
    <p className="field-hint account-wait">
      {a.waiting && 'Terminá de entrar en la ventana de Google. Cuando diga «Listo», cerrala y volvé acá. '}
      <button type="button" className="link-btn" onClick={a.cancelSignIn}>
        Cancelar
      </button>
    </p>
  );
}

/** Personalizar: entrar con Google, ver con qué cuenta, salir o borrarla. */
export function AccountCard({ a }: { a: AccountApi }) {
  const [deleting, setDeleting] = useState(false);
  if (!a.available) return null;
  const first = a.account?.name.split(' ')[0];

  async function remove() {
    if (!confirm('¿Borrar tu cuenta? Se pierden para siempre tus monedas, compras y desafíos guardados.')) return;
    setDeleting(true);
    await a.remove();
    setDeleting(false);
  }

  return (
    <section className="setup-felt account">
      <h3 className="field-label">Tu cuenta</h3>
      {a.account ? (
        <>
          <p className="account-who">
            Entraste{first ? ` como ${first}` : ''} con Google <span aria-hidden="true">✓</span>
          </p>
          {!a.needsLogin && <p className="field-hint">{STATUS_TEXT[a.status]}</p>}
          {a.message && <p className="account-msg">{a.message}</p>}
          {a.needsLogin && (
            <>
              <button type="button" className="google-btn" disabled={a.status === 'signing'} onClick={() => void a.signIn()}>
                <GoogleLogo />
                Volver a entrar
              </button>
              <Waiting a={a} />
            </>
          )}
          <div className="account-actions">
            <button type="button" className="btn" onClick={() => void a.signOut()}>
              Cerrar sesión
            </button>
            <button type="button" className="link-btn account-delete" disabled={deleting} onClick={() => void remove()}>
              {deleting ? 'Borrando…' : 'Borrar mi cuenta'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="account-pitch">Entrá con Google para no perder tus monedas y compras si cambiás de celular.</p>
          <button type="button" className="google-btn" disabled={a.status === 'signing'} onClick={() => void a.signIn()}>
            <GoogleLogo />
            {a.status === 'signing' ? 'Entrando…' : 'Continuar con Google'}
          </button>
          <Waiting a={a} />
          {a.message && <p className="account-msg">{a.message}</p>}
          <p className="field-hint">Sin cuenta también se juega igual: todo queda en este celular.</p>
        </>
      )}
    </section>
  );
}
