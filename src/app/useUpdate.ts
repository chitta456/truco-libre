import { useEffect, useRef, useState } from 'react';
import { read, write } from '../storage';
import { fetchOutdated, UP_TO_DATE, type Outdated } from '../update';

/** Cada cuánto se vuelve a preguntar al volver a la app. */
const RECHECK_MS = 60 * 60 * 1000;

export type UpdateApi = ReturnType<typeof useUpdate>;

/**
 * "Hay una versión nueva", en dos niveles (pedido dic 2026): si hay una versión más nueva lanzada, un cartelito que
 * solo la sugiere (se cierra y no vuelve por esa versión); si esta ya no sirve para algo online, el cartel como el de
 * Clash Royale, que sale una vez solo y después cada vez que se quiere usar eso (lo sin conexión sigue andando).
 * Pregunta al servidor al abrir, al volver internet y al volver a la app (cada hora como mucho).
 */
export function useUpdate() {
  const [outdated, setOutdated] = useState<Outdated>(UP_TO_DATE);
  /** Qué cartel se ve: por qué hay que actualizar (null = ninguno). */
  const [notice, setNotice] = useState<Outdated | null>(null);
  /** Versión nueva para sugerir (null = ninguna o ya la dejó para después). */
  const [latest, setLatest] = useState<string | null>(null);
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
      if (!o) return;
      apply({ red: o.red || ref.current.red, api: o.api || ref.current.api });
      setLatest(o.latest && read<{ later?: string }>('update')?.later !== o.latest ? o.latest : null);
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
    /** Versión nueva para sugerir con el cartelito (si no hay que bloquear nada). */
    latest: outdated.red || outdated.api ? null : latest,
    /** "Más tarde": no vuelve a sugerir esa versión. */
    later() {
      if (latest) write('update', { later: latest });
      setLatest(null);
    },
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
