import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, normalizePath } from 'vite';

// Posé par `bun run app:dev` : la vraie app relaie ce port sous studio://app et reçoit les retouches en direct.
const app = Number(process.env.STUDIO_VITE);

export default defineConfig({
  publicDir: 'src/public',
  resolve: { alias: { '@': resolve('src') } },
  server: {
    // Les worktrees des agents vivent dans .claude : y créer ou modifier un tsconfig.json ou une page rechargeait celle d’ici.
    // Chemins absolus : `**/.claude/**` couperait toute mise à jour quand le serveur part lui-même d’un worktree.
    watch: { ignored: ['.claude', '.output', '.pixel'].map((nom) => `${normalizePath(resolve(nom))}/**`) },
    // Sans hôte ni port explicites, la page de l’app chercherait ses retouches sur ws://app.
    ...(app && { host: '127.0.0.1', port: app, strictPort: true, ws: { protocol: 'ws', host: '127.0.0.1', clientPort: app } }),
  },
  plugins: [
    svelte(),
    tailwindcss(),
    {
      name: 'apercu-studio',
      apply: 'serve',
      // Dans l'app, le faux pont remplacerait le vrai `window.studio`.
      transformIndexHtml: () =>
        (app ? [] : ['stub', 'demo']).map((name) => ({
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
