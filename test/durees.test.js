// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { decoupage } from '../src/lib/decoupage';
import { DUREE_MIN, formatChoisi, formats, totalAuto } from '../src/lib/durees';

const metaprompt = readFileSync('src/public/metaprompt.txt', 'utf8');
const par = (liste) => Object.fromEntries(liste.map((f) => [f.id, f]));

// Happy Wan accepte des scènes à plusieurs plans : la même durée coûte moins de générations. L’écran doit le montrer.
test('les scènes longues donnent moins de vidéos pour la même durée', () => {
  const [courtes, longues] = [par(formats(false)), par(formats(true))];
  for (const id of ['auto', 'longue']) expect(longues[id].scenes.length, id).toBeLessThan(courtes[id].scenes.length);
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

const secondes = (f) => f.scenes.reduce((a, b) => a + b, 0);

// TikTok ne rémunère qu’au-delà d’une minute : un format plus court ferait travailler le créateur pour rien.
test('aucun format proposé ne tient en une minute, même après une source courte', () => {
  for (const longues of [false, true])
    for (const conseil of [undefined, 18, 45, 60, 61, 85])
      for (const f of formats(longues, conseil)) expect(secondes(f), `${f.id} après ${conseil} s`).toBeGreaterThan(60);
});

test('à partir du minimum, une durée sur mesure est toujours tenue à la seconde près', () => {
  for (const longues of [false, true]) for (let s = DUREE_MIN; s <= 600; s++) expect(decoupage(s, longues).total).toBe(s);
});

test('la durée de la source devient un format, rangé à sa place', () => {
  expect(formats(false, 65).map((f) => f.id)).toEqual(['conseil', 'auto', 'longue']);
  expect(formats(false, 85).map((f) => f.id)).toEqual(['auto', 'conseil', 'longue']);
  expect(formats(false, 45).map((f) => f.id)).toEqual(['auto', 'longue']);
});

test('un ancien brouillon trop court montre sa durée, et seulement la sienne', () => {
  const cible = formats(false, undefined, { cible: 45 });
  expect(cible[0]).toMatchObject({ id: 'ancienne', titre: '45 s', cible: 45 });
  expect(formatChoisi(cible, [], 45)).toBe('ancienne');
  // Le metaprompt impose trois scènes de 6 s à la version courte, quel que soit le moteur.
  const courte = formats(true, undefined, { options: ['drama', 'courte'] });
  expect(courte[0]).toMatchObject({ titre: '18 s', option: 'courte', scenes: [6, 6, 6] });
  expect(formatChoisi(courte, ['drama', 'courte'])).toBe('ancienne');
  expect(formats(false, undefined, { cible: 90 }).map((f) => f.id)).not.toContain('ancienne');
});

test('le format affiché comme choisi est celui qui partira vraiment', () => {
  const liste = formats(false, 65);
  expect(formatChoisi(liste, [])).toBe('auto');
  expect(formatChoisi(liste, ['drama', 'longue'])).toBe('longue');
  expect(formatChoisi(liste, [], 65)).toBe('conseil');
  expect(formatChoisi(liste, [], 72)).toBe('mesure');
});
