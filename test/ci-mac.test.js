// @vitest-environment node
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { videoSources } from '../scripts/release/mac.mjs';

const { gh, compileMac, execFileSync } = vi.hoisted(() => ({ gh: vi.fn(), compileMac: vi.fn(), execFileSync: vi.fn() }));
vi.mock('node:child_process', () => ({ execFileSync }));
vi.mock('../scripts/release/depot.mjs', () => ({ gh, repo: 'studio/test' }));
vi.mock('../scripts/release/video-mac.mjs', () => ({ compileMac }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const plan = { sha: 'a'.repeat(64), version: '0.10.0' };

test('les deux lots fournis par le mainteneur évitent toute compilation et tout lancement GitHub', () => {
  vi.stubEnv('STUDIO_VIDEO', './video');
  expect(videoSources(plan)).toBe(resolve('video'));
  expect(gh).not.toHaveBeenCalled();
  expect(compileMac).not.toHaveBeenCalled();
});

test('la compilation Mac avance pendant le job Windows du même commit et aucun lot distant ne la remplace', () => {
  vi.stubEnv('STUDIO_VIDEO', '');
  gh.mockReturnValueOnce('https://github.com/studio/test/actions/runs/42');
  const dir = videoSources(plan);
  expect(gh).toHaveBeenNthCalledWith(
    1,
    'workflow',
    'run',
    'desktop.yml',
    '--ref',
    'main',
    '-f',
    'video_seule=true',
    '-f',
    `revision=${plan.sha}`,
    '-f',
    'version_attendue=0.10.0',
  );
  expect(compileMac).toHaveBeenCalledWith(process.cwd(), dir);
  expect(compileMac).toHaveBeenCalledBefore(execFileSync);
  expect(execFileSync).toHaveBeenCalledWith('gh', ['run', 'watch', '42', '--repo', 'studio/test', '--exit-status'], expect.anything());
  expect(gh).toHaveBeenNthCalledWith(2, 'run', 'download', '42', '--name', 'video-win32-x64', '--dir', join(dir, 'win32-x64'));
});

test('un échec Mac empêche de constituer un lot de publication incomplet', () => {
  vi.stubEnv('STUDIO_VIDEO', '');
  gh.mockReturnValueOnce('https://github.com/studio/test/actions/runs/42');
  compileMac.mockImplementationOnce(() => {
    throw new Error('compilation impossible');
  });
  expect(() => videoSources(plan)).toThrow('compilation impossible');
  expect(gh).toHaveBeenCalledTimes(1);
});
