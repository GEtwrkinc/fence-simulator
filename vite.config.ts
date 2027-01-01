import { defineConfig } from 'vite';
// Relative paths so the same build runs on GitHub Pages, Vercel or anywhere else.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
