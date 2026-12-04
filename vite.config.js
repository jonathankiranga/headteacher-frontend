import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// The committed project .env is the authoritative frontend API configuration.
// Vercel project environment variables must not override this value.
const projectRoot = dirname(fileURLToPath(import.meta.url));
const localEnvPath = resolve(projectRoot, '.env');
const localEnvText = readFileSync(localEnvPath, 'utf8');
const apiUrlLine = localEnvText.match(/^\\s*VITE_API_URL\\s*=\\s*(.*?)\\s*$/m);

if (!apiUrlLine || !apiUrlLine[1]) {
  throw new Error('VITE_API_URL is missing from the project .env file.');
}

const localApiUrl = apiUrlLine[1].replace(/^(['"])(.*)\\1$/, '$2').trim();

if (!localApiUrl) {
  throw new Error('VITE_API_URL in the project .env file is empty.');
}

// Vite reads process.env during its env-loading phase. Set this explicitly
// from the committed .env so a Vercel dashboard value cannot take precedence.
process.env.VITE_API_URL = localApiUrl;

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.svg', 'offline.html'],
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'service-worker.js',
      manifest: {
        name: 'Education APP — Headteacher',
        short_name: 'EduHead',
        description: 'Headteacher portal — CBC school management',
        theme_color: '#7B4F9B',
        background_color: '#F8F8F8',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
          { src: 'icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,json}']
      }
    })
  ]
});
