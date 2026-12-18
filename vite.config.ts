import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// VITE_BASE permet de publier dans un sous-dossier (ex. GitHub Pages : /mon-depot/).
const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Notre semaine',
        short_name: 'Notre semaine',
        description: 'Recettes, menu de la semaine, courses partagées et défis sport en famille.',
        lang: 'fr',
        theme_color: '#F5EFE6',
        background_color: '#F5EFE6',
        display: 'standalone',
        orientation: 'portrait',
        // Appui long sur l'icône de l'appli installée (Chrome Android).
        shortcuts: [
          {
            name: 'Ajouter aux courses',
            short_name: 'Courses',
            url: `${base}?onglet=courses&ajout=1`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Ma semaine',
            short_name: 'Semaine',
            url: `${base}?onglet=semaine`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/__/],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
        // Polices cyrilliques et vietnamiennes inutiles hors ligne.
        globIgnores: ['**/*cyrillic*', '**/*vietnamese*'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  // Firebase pèse l'essentiel du code : un seul fichier, mis en cache par le service worker.
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
