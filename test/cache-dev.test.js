// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { avecCache, sourcesStudio } from '../desktop/cache-dev.ts';
import { lancer } from '../scripts/release/lancer.mjs';

function projet({ onTestFinished }) {
  const root = mkdtempSync(join(tmpdir(), 'studio-dev-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const chemin = (n) => join(root, n);
  const ecrire = (n, data = '') => writeFileSync(chemin(n), data);
  for (const dir of ['src/public', 'desktop/out', '.output/studio']) mkdirSync(chemin(dir), { recursive: true });
  for (const nom of [
    'package.json',
    'bun.lock',
    'desktop/cache-dev.ts',
    'desktop/main.ts',
    'src/App.svelte',
    'src/commun.ts',
    'studio.html',
  ])
    ecrire(nom);
  const vite = vi.fn(async () => {
    ecrire('.output/studio/studio.html', 'page');
    return [];
  });
  const bureau = vi.fn(async () => {
    ecrire('desktop/out/main.js', 'app');
    return [chemin('desktop/main.ts'), chemin('src/commun.ts')];
  });
  const ouvrir = async (config = 'local') => {
    await avecCache(root, 'Vite', chemin('.output/studio'), sourcesStudio(root), 'node', vite);
    await avecCache(root, 'Electron', chemin('desktop/out'), [], config, bureau);
    return [vite.mock.calls.length, bureau.mock.calls.length];
  };
  return { chemin, ecrire, ouvrir, vite };
}

test('chaque retouche reconstruit uniquement les consommateurs concernés, y compris les imports partagés', async (t) => {
  const { ouvrir, ecrire, chemin } = projet(t);
  await ouvrir();
  expect(await ouvrir()).toEqual([1, 1]);
  ecrire('src/App.svelte', 'Nouveau');
  expect(await ouvrir()).toEqual([2, 1]);
  ecrire('desktop/main.ts', 'nouveau');
  expect(await ouvrir()).toEqual([2, 2]);
  ecrire('src/commun.ts', 'partagé');
  expect(await ouvrir()).toEqual([3, 3]);
  ecrire('src/public/logo.svg');
  expect(await ouvrir()).toEqual([4, 3]);
  rmSync(chemin('src/public/logo.svg'));
  expect(await ouvrir()).toEqual([5, 3]);
  expect(await ouvrir('nouveaux outils')).toEqual([5, 4]);
  ecrire('bun.lock', 'version suivante');
  expect(await ouvrir('nouveaux outils')).toEqual([6, 5]);
});

test('la suppression, l’altération et un build interrompu ne laissent jamais démarrer sur une sortie périmée', async (t) => {
  const { ouvrir, ecrire, chemin, vite } = projet(t);
  await ouvrir();
  rmSync(chemin('desktop/out/main.js'));
  ecrire('.output/studio/studio.html', 'autre');
  expect(await ouvrir()).toEqual([2, 2]);
  ecrire('studio.html', 'modifié');
  vite.mockRejectedValueOnce(Error('interrompu'));
  await expect(ouvrir()).rejects.toThrow('interrompu');
  ecrire('studio.html');
  expect(await ouvrir()).toEqual([4, 2]);
  vite.mockImplementationOnce(async () => {
    ecrire('src/App.svelte', 'enregistré pendant la compilation');
    return [];
  });
  ecrire('vite.config.ts');
  await ouvrir();
  expect(await ouvrir()).toEqual([6, 2]);
});

test.skipIf(process.platform === 'win32')('un arrêt par SIGINT reste silencieux sans masquer un échec du programme', async () => {
  expect(await lancer(process.execPath, ['-e', "process.kill(process.pid,'SIGINT')"])).toBe(0);
  expect(await lancer(process.execPath, ['-e', 'process.exit(7)'])).toBe(7);
});
