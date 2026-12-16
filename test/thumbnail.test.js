import { expect, test } from 'vitest';
import { badgeText, coverFilename, nextCover, validCover } from '../src/lib/thumbnail';

const cover = { title: 'La clé', episode: '3', part: '12', style: 'ice', badge: 'short' };
test('avancer dans la série préserve son identité et recommence les parties à chaque épisode', () => {
  expect(nextCover(cover, 'part')).toEqual({ ...cover, part: '13' });
  expect(badgeText(nextCover(cover, 'part'))).toBe('ÉP. 3 · P.13');
  expect(nextCover(cover, 'episode')).toEqual({ ...cover, episode: '4', part: '1' });
  expect(badgeText({ title: 'Avant', part: '4' })).toBe('PARTIE 4');
  expect(badgeText({ title: 'Avant', part: '' })).toBe('');
  expect(badgeText({ title: 'Avant', part: '', badge: 'full' })).toBe('ÉPISODE COMPLET');
});
test('les anciennes miniatures restent valides, une archive ne peut pas imposer un style ou un numéro incohérent', () => {
  expect(validCover({ title: 'Avant', part: '' })).toBe(true);
  for (const bad of [{ style: 'constructor' }, { badge: 'full' }, { episode: '0' }, { part: '-1' }, { part: '3.2' }])
    expect(validCover({ ...cover, ...bad })).toBe(false);
});
test('le numéro reste dans le nom du PNG même si le titre est long ou contient un chemin', () => {
  const name = coverFilename({ ...cover, title: 'a/b:'.repeat(80) });
  expect(name).not.toMatch(/[/:]/);
  expect(name.endsWith('ÉP. 3 P.12.png')).toBe(true);
});
