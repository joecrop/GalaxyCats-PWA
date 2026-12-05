import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Set BASE to '/<repo-name>/' for GitHub Pages (the deploy workflow does this).
const base = process.env.BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Galaxy Cats',
        short_name: 'Galaxy Cats',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0b1f',
        theme_color: '#0b0b1f',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { runtimeCaching: [{ urlPattern: /\/levels\/.*\.json$/, handler: 'CacheFirst', options: { cacheName: 'levels' } }] }
    })
  ]
});
