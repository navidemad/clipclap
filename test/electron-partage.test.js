// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { partagerElectron } from '../scripts/ci/electron.mjs';

let racine;
beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'electron-partage-'));
});
afterEach(() => rmSync(racine, { recursive: true, force: true }));

// Double du paquet npm : install.js décompresse l’application et écrit path.txt, comme le vrai.
function paquet(nom, version = '1.0.0') {
  const dossier = join(racine, nom);
  mkdirSync(dossier);
  writeFileSync(join(dossier, 'package.json'), JSON.stringify({ version }));
  writeFileSync(
    join(dossier, 'install.js'),
    `const fs = require('fs'); const ici = (n) => require('path').join(__dirname, n);
    fs.mkdirSync(ici('dist')); fs.writeFileSync(ici('dist/app'), 'Electron ${version}');
    fs.writeFileSync(ici('path.txt'), 'Electron.app/Contents/MacOS/Electron'); fs.writeFileSync(ici('decompresse'), '');`,
  );
  return dossier;
}
const app = (dossier) => join(dossier, 'dist/app');

// `cp -c` n’existe que sous Mac, seul système où le partage s’applique.
test.runIf(process.platform === 'darwin')('chaque worktree reçoit son Electron sans décompresser 266 Mo de plus', () => {
  const cache = join(racine, 'cache');
  const [premier, second, autre] = [paquet('a'), paquet('b'), paquet('c', '2.0.0')];
  for (const dossier of [premier, second, autre]) partagerElectron(dossier, cache);

  expect(existsSync(join(premier, 'decompresse'))).toBe(true);
  expect(existsSync(join(second, 'decompresse'))).toBe(false);
  expect(readFileSync(app(second), 'utf8')).toBe('Electron 1.0.0');
  // Sans path.txt, Electron se croit absent et décompresse quand même son application au premier lancement.
  expect(readFileSync(join(second, 'path.txt'), 'utf8')).toBe('Electron.app/Contents/MacOS/Electron');
  // Deux branches peuvent épingler deux versions : l’une ne doit jamais recevoir l’application de l’autre.
  expect(readFileSync(app(autre), 'utf8')).toBe('Electron 2.0.0');
  expect(readdirSync(cache).sort()).toEqual([`electron-1.0.0-${process.arch}`, `electron-2.0.0-${process.arch}`]);

  // Un essai qui modifie son application n’abîme ni le modèle ni les autres worktrees.
  writeFileSync(app(second), 'modifié');
  const troisieme = paquet('d');
  partagerElectron(troisieme, cache);
  expect(readFileSync(app(troisieme), 'utf8')).toBe('Electron 1.0.0');
});

test.runIf(process.platform === 'darwin')('une copie interrompue est refaite et une installation complète est laissée telle quelle', () => {
  const cache = join(racine, 'cache');
  partagerElectron(paquet('a'), cache);
  const interrompu = paquet('b');
  mkdirSync(join(interrompu, 'dist'));
  writeFileSync(join(interrompu, 'dist/reste'), '');
  partagerElectron(interrompu, cache);
  expect(readdirSync(join(interrompu, 'dist'))).toEqual(['app']);

  writeFileSync(app(interrompu), 'en cours d’utilisation');
  partagerElectron(interrompu, cache);
  expect(readFileSync(app(interrompu), 'utf8')).toBe('en cours d’utilisation');
});
