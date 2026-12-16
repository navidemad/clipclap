import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test } from 'vitest';
import { scenarios, verifyBuild } from '../scripts/ci/local.mjs';

test('un fichier Whisper modifié dans le paquet bloque la CI même si les sources sont correctes', () => {
  const read = (file) => Buffer.from(file.startsWith('.output') && basename(file).endsWith('.wasm') ? 'tronqué' : 'original');
  expect(() => verifyBuild('.', read)).toThrow(/\.wasm/);
});

test('la réussite du dernier groupe ne masque pas un échec et les autres profils terminent avant le prochain build', async () => {
  const finished = [];
  const all = scenarios(async (part) => {
    if (part === '2/3') throw new Error('profil indisponible');
    await new Promise((resolve) => setTimeout(resolve, 5));
    finished.push(part);
  });
  await expect(all).rejects.toMatchObject({ errors: [expect.objectContaining({ message: expect.stringContaining('2/3') })] });
  expect(finished.sort()).toEqual(['1/3', '3/3', 'coquille']);
});

test('une installation du Studio laisse le lot IA et le témoin de migration sur leurs propres versions', () => {
  const read = 'console.log(JSON.stringify(Bun.JSONC.parse(await Bun.file("bun.lock").text()).workspaces))';
  const locks = (cwd) => JSON.parse(execFileSync('bun', ['-e', read], { cwd, encoding: 'utf8' }));
  const studio = locks('.');
  const agents = locks('scripts/acp');
  const temoin = locks('test/electron/temoin');
  expect(Object.keys(studio).sort()).toEqual(['', 'desktop']);
  expect(studio.desktop.version).toBe(JSON.parse(readFileSync('desktop/package.json', 'utf8')).version);
  expect(agents[''].dependencies['@agentclientprotocol/sdk']).toBeTruthy();
  expect(temoin[''].devDependencies.electron).not.toBe(studio.desktop.devDependencies.electron);
  expect(existsSync('desktop/bun.lock')).toBe(false);
});
