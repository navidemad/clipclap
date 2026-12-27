import { expect, test } from 'vitest';
import { essais } from '../src/lib/essais';
import { fixture, parse } from './load';

test('proposer le hook et la figure muette sans commander de doublon après un essai', () => {
  const { scenes } = parse.previewPackage(fixture('realisation')).pkg;
  const choix = (ready) => essais(scenes, ready).map((s) => s.n);
  expect(choix({})).toEqual([1, 2]);
  expect(choix({ 'video:2': true })).toEqual([1]);
  expect(choix({ 'video:1': true, 'video:2': true })).toEqual([]);
});
test('sur un ancien scénario privilégier les interactions entre plusieurs personnages', () => {
  const { scenes } = parse.previewPackage(fixture('conforme')).pkg;
  expect(essais(scenes, {}).at(-1).n).toBe(3);
  expect(essais(scenes.slice(0, 1), {})).toEqual([]);
});

// La voix et l’accroche tombent souvent sur la même scène : deux lignes laissaient croire à deux vidéos à payer.
test('une même scène ne se propose qu’une fois, avec tout ce qu’elle apprend, et un seul essai est conseillé', () => {
  const { scenes } = parse.previewPackage(fixture('conforme')).pkg;
  const memes = essais(scenes, {}, 1);
  expect(memes.map((e) => e.n)).toEqual([1, 3]);
  expect(memes[0].apprend).toEqual([expect.stringContaining('voix'), expect.stringContaining('début')]);
  const autres = essais(scenes, {}, 2);
  // La voix passe devant : c’est le défaut le plus cher à découvrir une fois toutes les vidéos payées.
  expect(autres.map((e) => e.n)).toEqual([2, 1, 3]);
  expect(autres.map((e) => e.conseille)).toEqual([true, false, false]);
});
