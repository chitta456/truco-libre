import { useEffect, useRef, useState } from 'react';
import { ACCOUNTS_URL } from '../account/config';
import { dropToken, type GoogleReturn } from '../account/handoff';

/**
 * La página a la que vuelve Google cuando se entró desde el ícono del iPhone: se abre en Safari (no en la app), así
 * que deja el token cifrado en el servidor para que la app lo retire, y le dice al jugador que vuelva.
 */
export function GoogleReturnPage({ ret }: { ret: GoogleReturn }) {
  const [state, setState] = useState<'sending' | 'done' | 'failed'>('sending');
  const started = useRef(false);

  async function send() {
    setState('sending');
    const ok = await dropToken(ACCOUNTS_URL, ret);
    setState(ok ? 'done' : 'failed');
    // Si la abrió la app, a veces se puede cerrar sola (si no, el jugador toca «Listo»).
    if (ok) setTimeout(() => window.close(), 1500);
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="app google-return">
      <header className="topbar">
        <h1>Truco Libre</h1>
      </header>
      <section className="setup-felt account">
        {state === 'sending' && <p className="account-who">Avisando a la app…</p>}
        {state === 'done' && (
          <>
            <p className="account-who">
              {ret.idToken ? (
                <>
                  ¡Listo! Ya entraste con Google <span aria-hidden="true">✓</span>
                </>
              ) : (
                'Cancelaste la entrada con Google.'
              )}
            </p>
            <p className="field-hint">
              Volvé a Truco Libre: cerrá esta ventana (botón «Listo» o ✕ arriba) o abrí la app desde su ícono.
            </p>
          </>
        )}
        {state === 'failed' && (
          <>
            <p className="account-msg">No se pudo avisar a la app. ¿Tenés internet?</p>
            <button type="button" className="gold-btn" onClick={() => void send()}>
              Probar de nuevo
            </button>
          </>
        )}
      </section>
    </div>
  );
}
