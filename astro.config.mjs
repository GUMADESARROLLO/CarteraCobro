import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  security: { checkOrigin: false },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // xlsx se carga con import() al exportar: preempaquetarlo evita que la primera carga falle en dev
    optimizeDeps: { include: ['xlsx'] },
  },
});
