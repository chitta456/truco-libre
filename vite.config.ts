import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Rutas relativas: funciona en GitHub Pages (/truco-libre/) y abriendo el build localmente.
  base: './',
});
