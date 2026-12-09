import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';

/**
 * Botón "atrás" de Android (solo en la app). En orden: cierra la ventana u hoja abierta; si no, pregunta a onBack
 * (la partida abre el menú, desde donde se sale con confirmación); si no, vuelve en el historial (pantallas del
 * inicio, lecciones); y en el menú principal minimiza la app en vez de cerrarla de golpe.
 */
export function useBackButton(onBack: () => boolean) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let gone = false;
    let remove: (() => void) | null = null;
    void import('@capacitor/app').then(async ({ App }) => {
      const handle = await App.addListener('backButton', () => {
        if (closeTopLayer() || ref.current()) return;
        const st = window.history.state as { trucoScreen?: unknown; trucoLesson?: unknown } | null;
        if (st?.trucoScreen || st?.trucoLesson) window.history.back();
        else void App.minimizeApp();
      });
      if (gone) void handle.remove();
      else remove = () => void handle.remove();
    });
    return () => {
      gone = true;
      remove?.();
    };
  }, []);
}

/** Cierra lo último que se abrió encima (ventana, hoja o la grilla de "Mentir"); false si no había nada. */
export function closeTopLayer(): boolean {
  const layers = document.querySelectorAll<HTMLElement>('.modal, .sheet-backdrop');
  const top = layers[layers.length - 1];
  if (top) {
    top.click();
    return true;
  }
  const cancel = document.querySelector<HTMLElement>('.actions [aria-label="Cancelar"]');
  if (cancel) {
    cancel.click();
    return true;
  }
  return false;
}
