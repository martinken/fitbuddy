import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

const certificateDirectory = path.resolve(process.cwd(), 'certs');
const certificatePath = path.join(certificateDirectory, 'fitbuddy-cert.pem');
const keyPath = path.join(certificateDirectory, 'fitbuddy-key.pem');
const packageJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
const hasCertificate = fs.existsSync(certificatePath) && fs.existsSync(keyPath);
const https = hasCertificate ? { cert: fs.readFileSync(certificatePath), key: fs.readFileSync(keyPath) } : true;

export default defineConfig({
  // FitBuddy uses history routes and is hosted at the origin root.
  base: '/',
  define: { 'import.meta.env.APP_VERSION': JSON.stringify(packageJson.version) },
  plugins: [
    ...(hasCertificate ? [] : [basicSsl()]),
    svelte(),
    VitePWA({
      registerType: 'prompt',
      devOptions: { enabled: true, type: 'module' },
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: './', name: 'FitBuddy', short_name: 'FitBuddy', version: packageJson.version,
        description: 'Offline strength-training routines, workout tracking, and progress.',
        theme_color: '#101315', background_color: '#101315', display: 'standalone',
        start_url: './', scope: './', orientation: 'portrait',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { navigateFallback: 'index.html', globPatterns: ['**/*.{js,css,html,json,svg,png,woff2}'], maximumFileSizeToCacheInBytes:10*1024*1024 }
    })
  ],
  build: { rollupOptions: { input: { app:'index.html', 'db-harness':'db-harness.html' } } },
  server: { host: true, https, port: 5193 },
  preview: { host: true, https, port: 5194 }
});
