import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: 'src/public',
  resolve: { alias: { '@': resolve('src') } },
  plugins: [
    svelte(),
    tailwindcss(),
    {
      name: 'apercu-studio',
      apply: 'serve',
      transformIndexHtml: () =>
        ['stub', 'demo'].map((name) => ({
          tag: 'script',
          attrs: { src: `/scripts/preview/${name}.js` },
          injectTo: 'head-prepend' as const,
        })),
    },
  ],
  build: {
    target: 'chrome160',
    outDir: '.output/studio',
    rolldownOptions: { input: ['studio.html', 'kit.html', 'atelier.html', 'transcription.html'] },
  },
});
