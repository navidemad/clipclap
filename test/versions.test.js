import { expect, test } from 'vitest';
import { checkVersion } from '../scripts/ci/versions.mjs';

const base = { version: '0.11.4', description: 'Studio' };

test('les changements livrés par WXT ne doivent pas disparaître derrière un tag existant', () => {
  for (const path of ['src/public/metaprompt.txt', 'src/lib/messages.ts', 'wxt.config.ts', 'bun.lock']) {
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
  const files = ['package.json', 'SETUP.md', 'test/chromium/import.mjs', '.github/workflows/ci.yml'];
  expect(checkVersion(base, { ...base, scripts: { test: 'vitest' } }, files)).toBe('v0.11.4');
  expect(() => checkVersion(base, { ...base, version: '0.11.3' }, files)).toThrow('0.11.4');
  expect(() => checkVersion(base, { version: '0.11.5-beta' }, files)).toThrow('invalide');
});
