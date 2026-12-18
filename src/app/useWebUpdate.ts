import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { AUTO_RELOAD, deployedBuild, isStale } from '../webUpdate';

/** Como mucho una pregunta cada tanto (volver a la app varias veces seguidas no repite). */
const EVERY_MS = 30_000;
const RELOADED = 'trucardo/recargada';

/**
 * Recarga la web si se publicó otra versión (ver webUpdate.ts), solo si `idle` (en el inicio sin nada a medio hacer).
 * Se fija al volver al inicio, al volver a la app y al volver internet; si hay algo en juego no pregunta y espera a
 * que se vuelva al inicio. Lo guardado no se pierde (se guarda solo); la partida contra la compu se ofrece como al
 * abrir la app (AUTO_RELOAD).
 */
export function useWebUpdate(idle: boolean) {
  const idleRef = useRef(idle);
  idleRef.current = idle;
  const checkRef = useRef(() => {});
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    let last = 0;
    let busy = false;
    const check = async () => {
      if (busy || !idleRef.current || document.visibilityState !== 'visible' || Date.now() - last < EVERY_MS) return;
      busy = true;
      last = Date.now();
      const deployed = await deployedBuild();
      busy = false;
      if (!isStale(__BUILD_ID__, deployed) || !idleRef.current || document.visibilityState !== 'visible') return;
      // Una vez por versión publicada en esta pestaña: si al recargar sigue llegando la vieja (caché de la página),
      // no se recarga en vuelta. sessionStorage y no storage.ts: es solo de esta pestaña y no hay que guardarlo.
      try {
        if (sessionStorage.getItem(RELOADED) === deployed) return;
        sessionStorage.setItem(RELOADED, deployed!);
        sessionStorage.setItem(AUTO_RELOAD, '1');
      } catch {
        return;
      }
      location.reload();
    };
    const onEvent = () => void check();
    checkRef.current = onEvent;
    document.addEventListener('visibilitychange', onEvent);
    window.addEventListener('online', onEvent);
    return () => {
      checkRef.current = () => {};
      document.removeEventListener('visibilitychange', onEvent);
      window.removeEventListener('online', onEvent);
    };
  }, []);
  // Al abrir y cada vez que se vuelve al inicio (terminó la partida, salió de la sala, contestó el reto…).
  useEffect(() => {
    if (idle) checkRef.current();
  }, [idle]);
}
