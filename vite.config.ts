import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    // The native shells ship their own files; a service worker there would only add stale caches.
    ...(mode === 'native' || mode === 'store'
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'auto',
            includeAssets: ['icons/*.png'],
            manifest: {
              id: './',
              name: 'PK Stars',
              short_name: 'PK Stars',
              description: 'A 3D penalty shootout where you read your opponent’s body',
              lang: 'en',
              start_url: './',
              scope: './',
              display: 'fullscreen',
              display_override: ['fullscreen', 'standalone'],
              orientation: 'any',
              background_color: '#070b14',
              theme_color: '#070b14',
              categories: ['games', 'sports'],
              icons: [
                { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,png,svg,webp,wasm,woff2,mp3}'],
              maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
              cleanupOutdatedCaches: true,
              ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/],
              // A link to the start page asks the server, which may answer with the way to the store; offline it gets the saved game.
              navigateFallbackDenylist: [/^\/\?(.*&)?via=/],
              runtimeCaching: [{
                urlPattern: ({ request, url }) => request.mode === 'navigate' && url.pathname === '/' && url.searchParams.has('via'),
                handler: 'NetworkOnly',
                options: { precacheFallback: { fallbackURL: 'index.html' } },
              }],
            },
          }),
        ]),
  ],
  resolve: { dedupe: ['three'] },
  // npm run server
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 3000,
    // Keep the large, rarely changed engines cacheable independently from
    // frequently updated gameplay and UI. Workbox still precaches every chunk.
    rolldownOptions: {output:{codeSplitting:{groups:[
      {name:'physics-engine',test:/[\\/]node_modules[\\/]@dimforge[\\/]rapier3d-compat[\\/]/},
      {name:'renderer-engine',test:/[\\/]node_modules[\\/]three[\\/]/},
    ]}}},
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts', 'store/**/*.test.mjs', 'scripts/**/*.test.mjs'],
    testTimeout: 30000,
    coverage: { provider: 'v8', include: ['src/core/**', 'src/storage/**', 'src/i18n/**'] },
  },
}));

