import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function viteDisableHmrGuardPlugin(disableHmr: boolean): Plugin {
  return {
    name: 'vite-disable-hmr-guard',
    apply: 'serve',
    enforce: 'post',
    transform(code, id) {
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (
        !cleanId.endsWith('/vite/dist/client/client.mjs') &&
        !cleanId.endsWith('/vite/dist/client/bundledDevClient.mjs')
      ) {
        return;
      }

      let patched = code.replace(
        'ws.send(JSON.stringify(data));',
        'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));',
      );

      if (disableHmr) {
        patched = patched.replace(
          'async connect({ onMessage, onDisconnection }) {',
          'async connect({ onMessage, onDisconnection }) {\n\t\t\treturn;',
        );
      }

      if (patched !== code) {
        return {code: patched, map: null};
      }
    },
  };
}

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';

  return {
    plugins: [
      viteDisableHmrGuardPlugin(disableHmr),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'assets/aistudio/WhatsApp_Image_2026-12-03_at_06.21.55_8286a817.jpeg',
          'assets/aistudio/b6696157-f75d-4d99-9994-726bfad8e8f5_82dea700.png',
          'assets/aistudio/Mascote_Fitness_HardCore_Sem_Rosto_100c7786.png',
          'assets/aistudio/Fisiculturista_HardCore_de_Costas_53fcbf06.png',
          'assets/aistudio/Walk_Profile_Black_aba0ded6.mp4',
          'assets/images/exercise_bench_press_1794677983202.jpg',
          'assets/images/exercise_dumbbell_curls_1794677983791.jpg',
          'assets/images/exercise_lat_pulldown_1794677982771.jpg',
          'assets/images/exercise_squat_rack_1794677983827.jpg',
          'media/hardcore-phonk-drive.mp3',
          'media/hardcore-synthwave-power.mp3',
          'media/hardcore-cardio-hiit.mp3',
          'media/hardcore-notify.mp3',
          'media/hardcore-treino-foco.mp4',
          'media/hardcore-cardio-mix.mp4',
          'sw-notifications.js',
        ],
        manifest: {
          id: '/',
          name: 'HardCore Academia',
          short_name: 'HardCore',
          description:
            'Ficha de treino interativa para academia com controle de séries, cargas, progresso diário, cronômetro de descanso e upload de imagens.',
          lang: 'pt-BR',
          theme_color: '#0b0c0e',
          background_color: '#0b0c0e',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-notifications.js'],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2,mp3,mp4}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
