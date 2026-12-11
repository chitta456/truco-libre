import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App de celular (Capacitor): mete el build web (dist/) en una app nativa.
 * OJO: una vez subida a Play Store el appId no se puede cambiar (hasta dic 2026 fue com.trucolibre.app).
 */
const config: CapacitorConfig = {
  appId: 'com.trucardo.app',
  appName: 'Trucardo',
  webDir: 'dist',
  plugins: {
    // Iconos claros en la barra de arriba (el fondo es madera oscura); la página ya respeta los bordes seguros.
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
    // Entrar con Google (cuentas). Solo Google: Facebook trae el permiso AD_ID que Play pide declarar.
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
