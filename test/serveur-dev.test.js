// @vitest-environment node
import { matchesGlob, resolve } from 'node:path';
import { expect, test, vi } from 'vitest';
import { read } from './load.js';

// Plusieurs agents travaillent en même temps dans .claude/worktrees. Un tsconfig.json créé chez l’un vidait le cache
// du serveur de dev de l’autre et rechargeait sa page. Et le serveur part souvent lui-même d’un de ces worktrees.
test('le serveur de dev ignore les worktrees voisins mais suit ses propres sources, même lancé depuis un worktree', async () => {
  const depot = resolve('/depot/.claude/worktrees/lot');
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(depot);
  const { default: config } = await import('../vite.config.ts').finally(() => cwd.mockRestore());
  const ignore = (fichier) => config.server.watch.ignored.some((motif) => matchesGlob(resolve(depot, fichier), motif));
  expect(ignore('.claude/worktrees/voisin/tsconfig.json')).toBe(true);
  expect(ignore('.output/preview/4173/studio.html')).toBe(true);
  expect(ignore('src/components/App.svelte')).toBe(false);
  expect(ignore('tsconfig.json')).toBe(false);
});

// Sans dossier donné, Tailwind lit tout le dépôt : une doc retouchée régénère les styles et ses exemples entrent dans l’app.
test('Tailwind ne cherche ses classes que dans src', () => {
  const [, dossier] = read('src/styles/theme.css').match(/@import "tailwindcss" source\("([^"]+)"\)/) ?? [];
  expect(resolve('src/styles', dossier ?? '/')).toBe(resolve('src'));
});
