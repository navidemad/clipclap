import { expect, test } from 'vitest';
import { placesDuRail, reduitParDefaut } from '../src/lib/rail.svelte';
import { preferences } from '../src/lib/studioArchive';

test('sur un petit écran la barre laisse la place aux images, sauf si l’utilisateur la veut large', () => {
  expect(reduitParDefaut(undefined, 1800)).toBe(false);
  expect(reduitParDefaut(undefined, 1280)).toBe(true);
  expect(reduitParDefaut(false, 1280)).toBe(false);
  expect(reduitParDefaut(true, 1800)).toBe(true);
});

test('un film entier ou rien : une fenêtre basse ne coupe pas de film et ne pousse pas les Réglages hors de vue', () => {
  for (const reduit of [true, false]) {
    const [film, intitule] = reduit ? [132, 28] : [64, 44];
    expect(placesDuRail(0, reduit)).toBe(0);
    expect(placesDuRail(intitule + 2 * film - 1, reduit)).toBe(1);
    expect(placesDuRail(intitule + 2 * film, reduit)).toBe(2);
    // Deux sections, deux intitulés : ne pas compter le second couperait le dernier film.
    expect(placesDuRail(intitule + 2 * film, reduit, 2)).toBe(1);
    expect(placesDuRail(2 * intitule + 2 * film, reduit, 2)).toBe(2);
  }
  // Au-delà, la liste redeviendrait le panneau Projets, sans sa recherche ni son classement.
  expect(placesDuRail(5000, false)).toBe(8);
  expect(placesDuRail(5000, true)).toBe(5);
});

// Une clé de `preferences` déjà écrite fait refuser la restauration : réduire la barre avant de restaurer
// bloquerait la sauvegarde. Et la largeur utile sur un écran ne vaut pas sur un autre poste.
test('la largeur de la barre reste sur ce poste, hors des sauvegardes', () => {
  expect(preferences).not.toContain('rail');
});
