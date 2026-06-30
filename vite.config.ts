import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { crx } from '@crxjs/vite-plugin';
import { fileURLToPath, URL } from 'node:url';
import manifest from './manifest.config';

const isFirefox = process.env.BROWSER === 'firefox';

export default defineConfig({
  plugins: [react(), tailwindcss(), crx({ manifest, browser: isFirefox ? 'firefox' : 'chrome' })],
  // Compile-time flag so the Chromium-only offscreen code is dead-code-eliminated
  // from the Firefox build (keeps it free of unsupported chrome.offscreen calls).
  define: {
    __IS_FIREFOX__: JSON.stringify(isFirefox),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'esnext',
    outDir: isFirefox ? 'dist-firefox' : 'dist',
    sourcemap: true,
    // Offscreen document is created at runtime via chrome.offscreen (Chromium
    // only), so it is not referenced from the manifest and must be an explicit
    // input — and is omitted entirely from the Firefox build.
    rollupOptions: isFirefox
      ? {}
      : {
          input: {
            offscreen: fileURLToPath(new URL('./src/offscreen/offscreen.html', import.meta.url)),
          },
        },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
