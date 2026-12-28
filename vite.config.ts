import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, normalizePath } from 'vite';

export default defineConfig({
  publicDir: 'src/public',
  resolve: { alias: { '@': resolve('src') } },
  // Les worktrees des agents vivent dans .claude : y créer ou modifier un tsconfig.json ou une page rechargeait celle d’ici.
  // Chemins absolus : `**/.claude/**` couperait toute mise à jour quand le serveur part lui-même d’un worktree.
  server: { watch: { ignored: ['.claude', '.output', '.pixel'].map((nom) => `${normalizePath(resolve(nom))}/**`) } },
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
