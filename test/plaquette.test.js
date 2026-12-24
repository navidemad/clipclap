import { expect, test } from 'vitest';
import { catalogue } from '../scripts/plaquette/catalogue.mjs';

const vue = (id, largeur) => ({ id, titre: 'Projet', source: 'Sidebar.svelte', capture: { fichier: `${id}-${largeur}.png` } });

test('un retour sur la fenêtre étroite retrouve le même écran après réorganisation de la planche', () => {
  const vues = catalogue([vue('M01', 'max'), vue('S01', 'max')], [vue('M01', 1180), vue('S01', 1180)]);
  expect(vues[0].id).toBe('S01');
  expect(vues[0].captures[1180].fichier).toBe('S01-1180.png');
  expect(vues[0].captures.max.fichier).toBe('S01-max.png');
});

test('refuse une capture manquante ou décalée qui attribuerait le problème au mauvais écran', () => {
  expect(() => catalogue([vue('S01', 'max')], [])).toThrow(/incomplète/);
  expect(() => catalogue([vue('S01', 'max')], [vue('M01', 1180)])).toThrow(/S01/);
});

test('deux états avec la même référence écraseraient le premier PNG', () => {
  const doublon = (largeur) => [vue('S01', largeur), vue('S01', largeur)];
  expect(() => catalogue(doublon('max'), doublon(1180))).toThrow(/S01/);
});
