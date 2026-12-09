import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App de celular (Capacitor): mete el build web (dist/) en una app nativa.
 * OJO: appId es PROVISORIO. Una vez subida a Play Store no se puede cambiar: definirlo junto con el nombre y el
 * dominio antes de la primera subida (por ejemplo ar.com.<dominio>.app).
 */
const config: CapacitorConfig = {
  appId: 'com.trucolibre.app',
  appName: 'Truco Libre',
  webDir: 'dist',
  plugins: {
    // Iconos claros en la barra de arriba (el fondo es madera oscura); la página ya respeta los bordes seguros.
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
