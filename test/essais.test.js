import { expect, test } from 'vitest';
import { essais, essaisHiggsfield } from '../src/lib/essais';
import { fixture, parse, read } from './load';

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

test('Tino parle en 3, pas en 1. Tester sa voix lance aussi la branche 3 → 6 → 7 → 9 au même prix', () => {
  const pkg = parse.parsePackage(read('test/fixtures/garage-de-tino/scenario.html'));
  const choix = essaisHiggsfield(pkg, {}, {}, []);
  expect(choix.map((e) => e.n)).toEqual([3, 1]);
  expect(choix[0].apprend.join(' ')).toMatch(/voix de Tino/);
  expect(choix[1].conseille).toBe(false);
  // Pas d'écriture supplémentaire si seuls certains prompts sont prêts.
  expect(essaisHiggsfield(pkg, {}, {}, [3, 8])[0].n).toBe(2);
  expect(essaisHiggsfield(pkg, {}, {}, [1, 2, 3, 8])).toEqual([]);
  const pretes = { 'video:3': true, 'video:6': true };
  expect(essaisHiggsfield(pkg, pretes, {}, []).map((e) => e.n)).toEqual([1, 7]);
  expect(essaisHiggsfield(pkg, pretes, { 'video:6': true }, []).map((e) => e.n)).toEqual([1]);
});

test('la priorité au raccord ne doit ni augmenter le prix ni faire repayer un essai', () => {
  const pkg = parse.parsePackage(read('test/fixtures/garage-de-tino/scenario.html'));
  pkg.scenes[2].dur = 10;
  expect(essaisHiggsfield(pkg, {}, {}, [])[0].n).toBe(2);
  expect(essaisHiggsfield(pkg, { 'video:2': true }, {}, []).map((e) => e.n)).toEqual([1]);
});
