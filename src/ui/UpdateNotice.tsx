import { inApp, PLAY_URL, type Outdated } from '../update';

/** Actualizar: en la app, la ficha de Play; en la web, recargar (trae la versión nueva). */
function UpdateButton({ className }: { className: string }) {
  return inApp() ? (
    <a className={className} href={PLAY_URL}>
      Actualizar
    </a>
  ) : (
    <button type="button" className={className} onClick={() => location.reload()}>
      Actualizar
    </button>
  );
}

/** Para qué hace falta actualizar. */
const whatFor = (why: Outdated) =>
  why.red && why.api ? 'jugar en red y usar tu cuenta' : why.red ? 'jugar en red con tus amigos' : 'usar tu cuenta (monedas, compras y pase)';

export type Banner = { kind: 'nueva'; version: string } | { kind: 'vieja'; why: Outdated };

/**
 * El cartelito de arriba del inicio. 'nueva': hay una versión más nueva y esta sigue andando entera (solo sugiere).
 * 'vieja': esta ya no sirve para lo online; lo sin conexión (contra la compu, anotador, aprender) sigue abierto.
 */
export function UpdateBanner({ banner, onLater }: { banner: Banner; onLater: () => void }) {
  return (
    <div className={`update-banner${banner.kind === 'vieja' ? ' old' : ''}`} role="status">
      {banner.kind === 'nueva' ? (
        <span>
          Hay una versión nueva de Trucardo <small>({banner.version})</small>
        </span>
      ) : (
        <span>Actualizá Trucardo para {whatFor(banner.why)}.</span>
      )}
      <UpdateButton className="update-banner-go" />
      <button type="button" className="update-banner-later" onClick={onLater} aria-label="Más tarde" title="Más tarde">
        ✕
      </button>
    </div>
  );
}

/** El cartel "Hay una versión nueva" (como el de Clash Royale): actualizar o seguir sin lo online. */
export function UpdateNotice({ why, onClose }: { why: Outdated; onClose: () => void }) {
  const what = whatFor(why);
  return (
    <div className="modal update-modal" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <div className="modal-body update-notice">
        <img className="update-icon" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={84} height={84} />
        <h2 id="update-title">¡Hay una versión nueva!</h2>
        <p>Para {what}, actualizá Trucardo.</p>
        <p className="update-small">Contra la compu, Aprender y el anotador siguen andando sin actualizar.</p>
        <UpdateButton className="primary big gold-btn update-go" />
        <button type="button" className="update-later" onClick={onClose}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
