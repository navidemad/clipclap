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
