import { inApp, PLAY_URL, type Outdated } from '../update';

/** El cartel "Hay una versión nueva" (como el de Clash Royale): actualizar o seguir sin lo online. */
export function UpdateNotice({ why, onClose }: { why: Outdated; onClose: () => void }) {
  const what =
    why.red && why.api ? 'jugar en red y usar tu cuenta' : why.red ? 'jugar en red con tus amigos' : 'usar tu cuenta (monedas, compras y pase)';
  return (
    <div className="modal update-modal" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <div className="modal-body update-notice">
        <img className="update-icon" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={84} height={84} />
        <h2 id="update-title">¡Hay una versión nueva!</h2>
        <p>Para {what}, actualizá Trucardo.</p>
        <p className="update-small">Contra la compu, Aprender y el anotador siguen andando sin actualizar.</p>
        {inApp() ? (
          <a className="primary big gold-btn update-go" href={PLAY_URL}>
            Actualizar
          </a>
        ) : (
          <button type="button" className="primary big gold-btn update-go" onClick={() => location.reload()}>
            Actualizar
          </button>
        )}
        <button type="button" className="update-later" onClick={onClose}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
