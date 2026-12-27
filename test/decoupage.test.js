import { expect, test } from 'vitest';
import { decoupage } from '../src/lib/decoupage';
import { fixture, parse } from './load';

test('le découpage est réalisable dans Grok et privilégie un départ bref sans arrondir un total réalisable', () => {
  const possibles = new Set([0]);
  for (let n = 6; n <= 600; n++) {
    if ([6, 10, 15].some((s) => possibles.has(n - s))) possibles.add(n);
    const plan = decoupage(n);
    expect(plan.scenes.every((s) => [6, 10, 15].includes(s))).toBe(true);
    expect(plan.scenes.reduce((a, b) => a + b, 0)).toBe(plan.total);
    if (possibles.has(n)) expect(plan.total).toBe(n);
  }
  expect(decoupage(18).scenes).toEqual([6, 6, 6]);
  expect(decoupage(75).scenes[0]).toBe(6);
  expect(decoupage(23).total).toBe(22);
  for (const n of [0, 5, 6000, 6.1, NaN]) expect(decoupage(n)).toBeUndefined();
});
test('les titres de scène priment sur un total annoncé erroné', () => {
  const p = parse.parsePackage(parse.mdToHtml(fixture('cible')));
  expect(parse.ecartDuree(p, 60)).toContain('22 s');
  expect(parse.ecartDuree(p, 22)).toBe('');
  p.scenes[0].dur = 7;
  expect(parse.ecartDuree(p, 23)).toContain('7 s');
});

test('en scènes longues, le film demande moins de vidéos sans changer de durée ni allonger l’accroche', () => {
  for (let n = 6; n <= 600; n++) {
    const long = decoupage(n, true);
    // Un total différent rendrait invalide la cible déjà enregistrée d'un projet, sauvegarde comprise
    expect(long.total).toBe(decoupage(n).total);
    expect(long.scenes.length).toBeLessThanOrEqual(decoupage(n).scenes.length);
    // Le metaprompt limite la première scène à 10 s
    if (long.scenes.length > 1) expect(long.scenes[0]).toBeLessThanOrEqual(10);
  }
  expect(decoupage(76, true).scenes).toEqual([6, 10, 10, 10, 10, 15, 15]);
  expect(decoupage(75, true).scenes).toHaveLength(6);
});
