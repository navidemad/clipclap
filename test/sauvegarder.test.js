// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { Telechargements } from '../desktop/src/telechargements';
import { sauvegarder } from '../src/lib/sauvegarder';
import { packStudio } from '../src/lib/studioArchive';

const media = { id: 'a'.repeat(64), type: 'video/mp4', taille: 3 };
let dir;
function ouvrir() {
  dir = mkdtempSync(join(tmpdir(), 'archive-'));
  return new Telechargements(() => dir, join(dir, 'registre.json'));
}
afterEach(() => {
  vi.unstubAllGlobals();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('la copie en flux reste identique octet par octet, même avec deux noms pour un original et un bloc à cheval sur deux fichiers', async () => {
  const pont = ouvrir();
  const gros = new Uint8Array(8 * 1024 * 1024);
  const autre = { ...media, id: 'b'.repeat(64), taille: gros.length };
  const copie = (a, b, c) => ({
    local: {},
    rows: [
      ['media', '1', a],
      ['state', 'x', { titre: 'été' }],
      ['media', '2', b],
      ['media', '3', c],
    ],
  });
  const lire = vi.fn((url) => Promise.resolve(new Response(url.endsWith(media.id) ? 'abc' : gros)));
  vi.stubGlobal('fetch', lire);
  const fin = vi.fn();
  await sauvegarder(
    copie(media, autre, { ...media, nom: 'vidéo.mp4', modifie: 42 }),
    'film.clipclap',
    pont,
    new AbortController().signal,
    fin,
    vi.fn(),
  );
  expect(lire).toHaveBeenCalledTimes(2);
  expect(fin).toHaveBeenCalledOnce();
  const type = { type: media.type };
  const archive = await packStudio(
    copie(new Blob(['abc'], type), new Blob([gros], type), new File(['abc'], 'vidéo.mp4', { ...type, lastModified: 42 })),
  );
  expect(readFileSync(join(dir, 'film.clipclap')).equals(Buffer.from(await archive.arrayBuffer()))).toBe(true);
});

test('annuler pendant la lecture interrompt la requête et retire le fichier provisoire', async () => {
  const pont = ouvrir();
  const demande = new AbortController();
  vi.stubGlobal('fetch', async (_url, { signal }) => {
    expect(signal).toBe(demande.signal);
    demande.abort();
    signal.throwIfAborted();
  });
  const fin = vi.fn();
  await expect(
    sauvegarder({ local: {}, rows: [['media', 'a', media]] }, 'film.clipclap', pont, demande.signal, fin, vi.fn()),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(fin).not.toHaveBeenCalled();
  expect(readdirSync(dir)).toEqual([]);
});

test('un export vidéo ne peut pas être modifié à la fermeture', async () => {
  const pont = ouvrir();
  const id = await pont.ouvrir({ chemin: 'film.mp4', taille: 40 });
  await pont.bloc(id, new Uint8Array(40));
  await expect(pont.terminer(id, new Uint8Array(32))).rejects.toThrow(/Empreinte/);
  expect(readdirSync(dir)).toEqual([]);
});
