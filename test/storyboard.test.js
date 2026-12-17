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
