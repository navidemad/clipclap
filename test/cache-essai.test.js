// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cachedFile, cacheKeys } from '../scripts/release/cache-essai.mjs';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cache-studio-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test.each(['darwin-arm64', 'win32-x64'])(
  'un changement d’agent conserve FFmpeg, une nouvelle recette invalide les deux lots sur %s',
  (target) => {
    for (const path of [
      'desktop/outils',
      'desktop/src/outils-recette.ts',
      'scripts/acp/bun.lock',
      'scripts/acp/package.json',
      'scripts/release/video-mac.mjs',
      '.github/workflows/desktop.yml',
    ]) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      cpSync(path, join(dir, path), { recursive: true });
    }
    const keys = () => cacheKeys(dir, target, '1.4.5');
    const first = keys();
    expect(cacheKeys(dir, target, '1.5.0').tools).not.toBe(first.tools);
    writeFileSync(join(dir, 'scripts/acp/bun.lock'), 'autres agents');
    const agents = keys();
    expect(agents.ffmpeg).toBe(first.ffmpeg);
    expect(agents.tools).not.toBe(first.tools);
    writeFileSync(join(dir, 'desktop/outils/video/sources.txt'), 'autre FFmpeg');
    expect(keys().ffmpeg).not.toBe(first.ffmpeg);
    expect(keys().tools).not.toBe(agents.tools);
  },
);

test('la copie est indépendante du worktree et des octets altérés imposent de reconstruire avant tout lancement', () => {
  const file = join(dir, 'lot');
  const build = vi.fn(() => writeFileSync(file, 'original'));
  const load = () => cachedFile(dir, 'recette', file, build);
  load();
  writeFileSync(file, 'modification locale');
  load();
  expect(readFileSync(file, 'utf8')).toBe('original');
  expect(build).toHaveBeenCalledOnce();
  writeFileSync(join(dir, 'recette/archive'), 'corruption');
  load();
  expect(build).toHaveBeenCalledTimes(2);
  expect(readFileSync(file, 'utf8')).toBe('original');
});

test('un échec laisse la prochaine tentative libre et deux compilations concurrentes conservent le premier lot complet', () => {
  const file = join(dir, 'lot');
  expect(() =>
    cachedFile(dir, 'recette', file, () => {
      writeFileSync(file, 'incomplet');
      throw new Error('interruption');
    }),
  ).toThrow('interruption');
  expect(existsSync(join(dir, 'recette'))).toBe(false);
  const other = join(dir, 'autre');
  cachedFile(dir, 'recette', file, () => {
    cachedFile(dir, 'recette', other, () => writeFileSync(other, 'premier'));
    writeFileSync(file, 'second');
  });
  cachedFile(dir, 'recette', file, () => {
    throw new Error('recompilation inutile');
  });
  expect(readFileSync(file, 'utf8')).toBe('premier');
});
