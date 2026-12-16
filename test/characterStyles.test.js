import { expect, test } from 'vitest';
import { matchingStyles, styles } from '../src/lib/characterStyles';

test('la galerie fait découvrir toutes les familles dès les sept premiers choix sans doubler ni perdre un style', () => {
  const results = matchingStyles('');
  expect(new Set(results.slice(0, 7).map((style) => style.group)).size).toBe(6);
  expect(results.map((style) => style.id).sort()).toEqual(styles.map((style) => style.id).sort());
});

test('la recherche sans accent reste limitée à la famille choisie, même si deux styles portent le même nom', () => {
  expect(matchingStyles('bubble tea')).toHaveLength(2);
  expect(matchingStyles('bubble tea', 'Portraits Drama').map((style) => style.id)).toEqual(['drama-bubbletea']);
  expect(matchingStyles('recuperation', 'Objets et machines').map((style) => style.id)).toEqual(['robots']);
});
