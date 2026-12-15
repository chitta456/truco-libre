import { Capacitor } from '@capacitor/core';

/** La web pública: los links que se mandan a otros (salas, amigos) apuntan acá desde la app. */
export const PUBLIC_WEB = 'https://trucardo.com.ar/';

/**
 * Dirección base para links que se mandan a otros. En la web, la misma página (trucardo.com.ar o la de prueba). En la
 * app de Android la página propia es https://localhost (no le sirve a nadie más): se usa la web pública.
 */
export function publicBase(): string {
  return Capacitor.isNativePlatform() ? PUBLIC_WEB : `${location.origin}${location.pathname}`;
}

export const friendLink = (code: string) => `${publicBase()}?amigo=${code}`;
