import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/biathlontimer/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['biathlon-mark.svg'],
      manifest: {
        name: 'Nordic Split — Biathlon Timer',
        short_name: 'Nordic Split',
        description: 'Offline-ready biathlon race timing.',
        theme_color: '#101a16',
        background_color: '#101a16',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [{ src: 'biathlon-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
});
