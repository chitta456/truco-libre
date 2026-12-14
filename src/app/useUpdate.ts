import { useEffect, useRef, useState } from 'react';
import { fetchOutdated, UP_TO_DATE, type Outdated } from '../update';

/** Cada cuánto se vuelve a preguntar al volver a la app. */
const RECHECK_MS = 60 * 60 * 1000;

export type UpdateApi = ReturnType<typeof useUpdate>;

/**
 * "Hay una versión nueva" (pedido dic 2026: un cartel como el de Clash Royale cuando la versión nueva no es
 * compatible). Pregunta al servidor al abrir, al volver internet y al volver a la app (cada hora como mucho). Si
 * esta versión ya no sirve para algo online, el cartel sale una vez solo y después cada vez que se quiere usar eso;
 * lo que es sin conexión sigue andando.
 */
export function useUpdate() {
  const [outdated, setOutdated] = useState<Outdated>(UP_TO_DATE);
  /** Qué cartel se ve: por qué hay que actualizar (null = ninguno). */
  const [notice, setNotice] = useState<Outdated | null>(null);
  const ref = useRef(outdated);
  const shown = useRef(false);
  const last = useRef(0);

  function apply(o: Outdated) {
    ref.current = o;
    setOutdated(o);
    if ((o.red || o.api) && !shown.current) {
      shown.current = true;
      setNotice(o);
    }
  }

  useEffect(() => {
    const check = async () => {
      last.current = Date.now();
      const o = await fetchOutdated();
      if (o) apply({ red: o.red || ref.current.red, api: o.api || ref.current.api });
    };
    void check();
    const online = () => void check();
    const visible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last.current > RECHECK_MS) void check();
    };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', visible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    outdated,
    /** Para lo que corre fuera de React (red, cuenta): lee siempre lo último. */
    ref,
    notice,
    close: () => setNotice(null),
    /** Antes de usar algo online: si esta versión ya no sirve para eso, muestra el cartel y devuelve true. */
    block(what: keyof Outdated): boolean {
      if (!ref.current[what]) return false;
      setNotice(ref.current);
      return true;
    },
    /** Se supo por otro lado (la sala de alguien con una versión más nueva). */
    force(what: keyof Outdated) {
      shown.current = true;
      const o = { ...ref.current, [what]: true };
      ref.current = o;
      setOutdated(o);
      setNotice(o);
    },
  };
}
