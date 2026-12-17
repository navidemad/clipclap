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
