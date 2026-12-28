import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { configDefaults, defineConfig } from 'vitest/config';

// Fonctions pures : ni DOM, ni composant ou état Svelte, ni simulation, minuteur, processus ou variable globale modifiée.
// Ces fichiers partagent leurs processus, sans happy-dom. Dans le doute, n’ajoute rien ici : un fichier absent de la liste reste isolé.
const purs = [
  'src/lib/formatters/claudeProposal.test.ts',
  ...[
    'analyseTikTok',
    'backup',
    'bilan',
    'captions',
    'characterStyles',
    'controles',
    'coupe',
    'design',
    'gainVoix',
    'jobOrder',
    'liensTikTok',
    'planche',
    'plaquette',
    'profils',
    'radar-series',
    'radar-tendances',
    'regie',
    'rendu',
    'sources',
    'suites',
    'text',
    'theme',
    'thumbnail',
    'versions',
    'voice',
  ].map((nom) => `test/${nom}.test.js`),
];

export default defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: { alias: { '@': resolve('src') }, conditions: ['browser'] },
  test: {
    setupFiles: ['test/adaptateur.js'],
    projects: [
      {
        extends: true,
        test: {
          name: 'isolés',
          environment: 'happy-dom',
          include: ['test/**/*.test.{js,ts}', 'src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...purs],
        },
      },
      { extends: true, test: { name: 'purs', environment: 'node', isolate: false, include: purs } },
    ],
  },
});
