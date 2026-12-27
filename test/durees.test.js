// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { decoupage } from '../src/lib/decoupage';
import { formatChoisi, formats, totalAuto } from '../src/lib/durees';

const metaprompt = readFileSync('src/public/metaprompt.txt', 'utf8');
const par = (liste) => Object.fromEntries(liste.map((f) => [f.id, f]));

// Happy Wan accepte des scènes à plusieurs plans : la même durée coûte moins de générations. L’écran doit le montrer.
test('les scènes longues donnent moins de vidéos pour la même durée', () => {
  const [courtes, longues] = [par(formats(false)), par(formats(true))];
  for (const id of ['auto', 'longue', '45']) expect(longues[id].scenes.length, id).toBeLessThan(courtes[id].scenes.length);
  // Le format court est imposé par le metaprompt, quel que soit le moteur.
  expect(longues.courte.scenes).toEqual([6, 6, 6]);
  expect(courtes.courte.scenes).toEqual([6, 6, 6]);
});

test('le format automatique annonce les totaux écrits dans la consigne envoyée à l’IA', () => {
  expect(metaprompt).toContain(`${totalAuto(false)} s`);
  for (const longues of [false, true]) {
    const auto = par(formats(longues)).auto;
    expect(auto.scenes.reduce((a, b) => a + b, 0)).toBe(totalAuto(longues));
    expect(totalAuto(longues)).toBeGreaterThanOrEqual(70);
    expect(totalAuto(longues)).toBeLessThanOrEqual(80);
  }
});

test('la durée de la source devient un format réalisable, sans doublon ni désordre', () => {
  const liste = formats(false, 31);
  expect(liste.map((f) => f.id)).toEqual(['courte', 'conseil', '45', 'auto', 'longue']);
  expect(par(formats(false, 23)).conseil.cible).toBe(decoupage(23).total);
  expect(formats(false, 45).map((f) => f.id)).not.toContain('conseil');
});

test('le format affiché comme choisi est celui qui partira vraiment', () => {
  const liste = formats(false, 31);
  expect(formatChoisi(liste, [])).toBe('auto');
  expect(formatChoisi(liste, ['drama', 'longue'])).toBe('longue');
  expect(formatChoisi(liste, [], 31)).toBe('conseil');
  expect(formatChoisi(liste, [], 45)).toBe('45');
  expect(formatChoisi(liste, [], 60)).toBe('mesure');
});
