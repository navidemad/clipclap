import { expect, test } from 'vitest';
import { checkDesktopVersion, checkVersion } from '../scripts/ci/versions.mjs';

const base = { version: '0.11.4', description: 'Studio' };

test('les changements livrés par Vite ne doivent pas disparaître derrière un tag existant', () => {
  for (const path of [
    'src/public/metaprompt.txt',
    'src/lib/messages.ts',
    'vite.config.ts',
    'kit.html',
    'studio.html',
    'atelier.html',
    'bun.lock',
  ]) {
    expect(() => checkVersion(base, base, [path])).toThrow('0.11.4');
  }
  expect(() => checkVersion(base, { ...base, description: 'Autre' }, ['package.json'])).toThrow('0.11.4');
  expect(checkVersion(base, { ...base, version: '0.12.0' }, ['src/lib/messages.ts'])).toBe('v0.12.0');
});

test('une correction de la liaison seule doit parvenir aux installations existantes', () => {
  for (const file of ['agent.mjs', 'hote.mjs', 'bun.lock', 'package.json']) {
    expect(() => checkVersion(base, base, [`scripts/acp/${file}`])).toThrow('0.11.4');
  }
  expect(checkVersion(base, base, ['scripts/acp/README.md'])).toBe('v0.11.4');
});

test('les tests, la documentation et la CI ne demandent pas de version et ne peuvent pas la faire reculer', () => {
  const files = ['package.json', 'SETUP.md', 'test/parcours/import.mjs', '.github/workflows/ci.yml'];
  expect(checkVersion(base, { ...base, scripts: { test: 'vitest' } }, files)).toBe('v0.11.4');
  expect(() => checkVersion(base, { ...base, version: '0.11.3' }, files)).toThrow('0.11.4');
  expect(() => checkVersion(base, { version: '0.11.5-beta' }, files)).toThrow('invalide');
});

const coquille = { name: 'studio-local-desktop', version: '0.2.0', build: { appId: 'fr.studio.local' } };

test('un changement livré dans l’app sans nouvelle version de la coquille n’atteindrait aucune app installée', () => {
  for (const path of [
    'vite.config.ts',
    'kit.html',
    'studio.html',
    'atelier.html',
    'src/lib/acp.ts',
    'scripts/acp/hote.mjs',
    'desktop/src/main.ts',
    'desktop/ressources/icon.png',
    'bun.lock',
  ]) {
    expect(() => checkDesktopVersion(coquille, coquille, [path])).toThrow('desktop/package.json');
  }
  expect(() => checkDesktopVersion(coquille, { ...coquille, build: { appId: 'autre' } }, ['desktop/package.json'])).toThrow('0.2.0');
  expect(checkDesktopVersion(coquille, { ...coquille, version: '0.2.1' }, ['desktop/src/main.ts'])).toBe('0.2.1');
});

test('les essais, l’assemblage des outils, la signature et la documentation ne demandent pas de version de coquille', () => {
  const files = [
    'desktop/essai/mise-a-jour.ts',
    'desktop/outils/assembler.ts',
    'desktop/publier.ts',
    'AGENTS.md',
    'test/electron/liaison.mjs',
  ];
  expect(checkDesktopVersion(coquille, coquille, files)).toBe('0.2.0');
  expect(() => checkDesktopVersion(coquille, { ...coquille, version: '0.1.9' }, files)).toThrow('0.2.0');
});
