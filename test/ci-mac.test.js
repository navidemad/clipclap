// @vitest-environment node
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { lireManifeste } from '../desktop/src/outils.ts';
import { prepareMacTools } from '../scripts/release/cache-essai.mjs';
import { devTools } from '../scripts/release/mac.mjs';

vi.mock('../desktop/src/outils.ts', () => ({ lireManifeste: vi.fn() }));
vi.mock('../scripts/release/cache-essai.mjs', () => ({ prepareMacTools: vi.fn() }));

test('le lancement local réutilise uniquement les outils Mac de la recette courante', () => {
  const env = devTools('.', {}, 'darwin', 'arm64');
  expect(lireManifeste).toHaveBeenCalledWith(env.STUDIO_OUTILS, {
    cible: 'darwin-arm64',
    empreinte: expect.stringMatching(/^[a-f0-9]{16}$/),
  });
  expect(env.STUDIO_OUTILS).toContain(join('.output', 'outils-dev'));
  expect(prepareMacTools).not.toHaveBeenCalled();
});
test('les doubles des tests et les outils Windows restent prioritaires', () => {
  const env = { STUDIO_OUTILS: 'double' };
  expect(devTools('.', env, 'darwin', 'arm64')).toBe(env);
  expect(devTools('.', {}, 'win32', 'x64')).toEqual({});
});
