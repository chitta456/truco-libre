import { useEffect, useState } from 'react';
import { APP_VERSION, isNewer } from '../compat';
import { allNovedades, type Novedad, type NovedadesSeen } from '../novedades';
import { read, write } from '../storage';
import { SERVER_URL } from '../account/config';

/** La web y el APK de prueba (rama dev) muestran también el borrador de la próxima versión en Personalizar. */
const PRUEBA = SERVER_URL.includes('api-prueba');

/** Guarda esta versión como vista, salvo que lo guardado sea más nuevo (si se volvió atrás un lanzamiento). */
function markSeen() {
  const v = read<NovedadesSeen>('novedades')?.visto;
  if (typeof v !== 'string' || isNewer(APP_VERSION, v)) write('novedades', { visto: APP_VERSION });
}

/**
 * La ventana "¿Qué hay de nuevo?": sale sola una vez por versión (boot.novedades) y se puede volver a abrir desde
 * Personalizar. Al cerrarla (o si no hay nada que mostrar) se guarda esta versión como vista.
 */
export function useNovedades(pending: Novedad[]) {
  const [shown, setShown] = useState<Novedad[] | null>(pending.length ? pending : null);
  useEffect(() => {
    // Instalación nueva o versión sin novedades: se marca como vista enseguida.
    if (!pending.length) markSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const all = allNovedades(APP_VERSION, undefined, PRUEBA);
  return {
    shown,
    close() {
      markSeen();
      setShown(null);
    },
    /** Para el link de Personalizar (null = no hay novedades para mostrar). */
    open: all.length ? () => setShown(all) : null,
  };
}
