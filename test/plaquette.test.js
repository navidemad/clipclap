import { expect, test } from 'vitest';
import { catalogue } from '../scripts/plaquette/catalogue.mjs';

const vue = (id) => ({ id, titre: 'Projet', source: 'Sidebar.svelte', capture: { fichier: `${id}.png` } });

test('la planche suit le parcours du film et chaque référence garde sa capture', () => {
  const vues = catalogue([vue('M01'), vue('S01')]);
  expect(vues.map((v) => [v.id, v.capture.fichier])).toEqual([
    ['S01', 'S01.png'],
    ['M01', 'M01.png'],
  ]);
});

test('une série vide ne remplace pas une plaquette valable', () => {
  expect(() => catalogue([])).toThrow(/vide/);
});

test('deux états avec la même référence écraseraient le premier PNG', () => {
  expect(() => catalogue([vue('S01'), vue('S01')])).toThrow(/S01/);
});
