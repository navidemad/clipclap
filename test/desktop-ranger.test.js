// @vitest-environment node
// Hors d'Applications, macOS lance une copie en lecture seule que la mise à jour ne peut pas remplacer :
// l'app s'y range seule pour que personne n'ait à glisser l'app ni à reconfirmer la sécurité.
import { expect, test, vi } from 'vitest';
import { rangerDansApplications } from '../desktop/src/installer.ts';

const app = (o = {}) => ({ isPackaged: true, isInApplicationsFolder: () => false, moveToApplicationsFolder: vi.fn(() => true), ...o });

test('l’app installée hors d’Applications s’y range et se relance', () => {
  const a = app();
  expect(rangerDansApplications(a, 'darwin', false, () => {})).toBe(true);
  expect(a.moveToApplicationsFolder).toHaveBeenCalledOnce();
});

test('un essai, une copie de développement, Windows ou une app déjà rangée ne déplacent rien', () => {
  // Un essai remplacerait l'app réellement installée sur la machine qui le lance.
  for (const [a, plateforme, essai] of [
    [app(), 'darwin', true],
    [app({ isPackaged: false }), 'darwin', false],
    [app(), 'win32', false],
    [app({ isInApplicationsFolder: () => true }), 'darwin', false],
  ]) {
    expect(rangerDansApplications(a, plateforme, essai, () => {})).toBe(false);
    expect(a.moveToApplicationsFolder).not.toHaveBeenCalled();
  }
});

test('un rangement refusé ou en échec laisse l’app démarrer et le note au journal', () => {
  const journal = vi.fn();
  expect(rangerDansApplications(app({ moveToApplicationsFolder: () => false }), 'darwin', false, journal)).toBe(false);
  const erreur = new Error('copie impossible');
  const a = app({
    moveToApplicationsFolder: () => {
      throw erreur;
    },
  });
  expect(rangerDansApplications(a, 'darwin', false, journal)).toBe(false);
  expect(journal).toHaveBeenCalledWith('Rangement dans Applications impossible', erreur);
});
