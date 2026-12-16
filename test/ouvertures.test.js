// @vitest-environment node
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { Ouvertures } from '../desktop/src/ouvertures';

test('La page ne peut ni énumérer le disque ni réutiliser le jeton après un refus ou une lecture', async ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'archives-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = new Ouvertures();
  const film = join(dir, 'Ma vie.STUDIO');
  const lien = join(dir, 'Privé.studio-local');
  writeFileSync(film, 'contenu');
  symlinkSync(film, lien);
  expect(file.proposer(['--arg', 'film.studio', '//partage/film.studio', join(dir, 'image.png'), film + '.txt'])).toBe(false);
  file.proposer([lien, film, film]);
  const refus = file.suivante();
  expect((await file.lire(refus.id)).status).toBe(404);
  const entree = file.suivante();
  expect(entree).toEqual({ id: expect.any(String), nom: 'copie.studio' });
  expect((await file.lire(refus.id)).status).toBe(404);
  expect((await file.lire(film)).status).toBe(404);
  expect(await (await file.lire(entree.id)).text()).toBe('contenu');
  expect((await file.lire(entree.id)).status).toBe(404);
  expect(file.suivante()).toBeUndefined();
});

test('une sauvegarde ClipClap et une sauvegarde d’avant le changement de nom s’ouvrent toutes les deux', ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'archives-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = new Ouvertures();
  const fichiers = ['tout.clipclap', 'ancienne.studio-local'].map((nom) => join(dir, nom));
  expect(file.proposer(fichiers)).toBe(true);
  expect(file.suivante().nom).toBe('copie.clipclap');
});
