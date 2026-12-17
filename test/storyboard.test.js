import { expect, test } from 'vitest';
import { storyboard } from '../src/lib/storyboard';
import { fixture, parse } from './load';

test('le storyboard conserve le saut muet et termine sur le dernier plan sans la miniature', () => {
  const { scenes } = parse.parsePackage(parse.mdToHtml(fixture('realisation')));
  const film = storyboard(scenes);
  expect(film.total).toBe(22);
  expect(film.position(5).scene.n).toBe(1);
  expect(film.position(6).jeu).toBe('Action · Sans voix');
  expect(film.position(15).lignes).toEqual([]);
  expect(film.position(16).scene.n).toBe(3);
  expect(film.position(22).scene.n).toBe(3);
});

test('la phase active suit le temps local, même aux demi-secondes et au dernier instant', () => {
  const { scenes } = parse.previewPackage(fixture('realisation')).pkg;
  const film = storyboard(scenes);
  expect(film.phase(9.4).texte).toMatch(/Extension/);
  expect(film.phase(9.5).texte).toMatch(/Rotation/);
  expect(film.phase(16)).toBeUndefined();
  expect(storyboard(scenes.slice(0, 2)).phase(16).texte).toContain('glisse stable');
  expect(film.plans[2].mouvement.source).toBe(2);
});
