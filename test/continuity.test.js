import { expect, test } from 'vitest';
import { continuitySource, raccordPrincipal, raccordPrompt, scenesDecor } from '../src/lib/continuity';
import { fixture, parse } from './load';

const chars = [{ name: 'Maëlle', tag: 'LA MARIÉE', voice: 'timbre chaud' }];
test('le plan précédent est celui du montage, sauf indication de décor plus précise', () => {
  const scene = { n: 12, refs: 'Maëlle', cont: '' };
  const pkg = { chars, scenes: [{ n: 2, refs: 'Paul' }, { n: 8, refs: 'MAELLE' }, scene, { n: 17, refs: 'Paul' }] };
  expect(continuitySource(pkg, 2)).toBeUndefined();
  expect(continuitySource(pkg, 12)).toBe(8);
  expect(continuitySource(pkg, 17)).toBeUndefined();
  scene.cont = 'MÊME DÉCOR QUE SCÈNE 2';
  expect(continuitySource(pkg, 12)).toBe(2);
  for (const n of [12, 17, 99]) {
    scene.cont = `MÊME DÉCOR QUE SCÈNE ${n}`;
    expect(continuitySource(pkg, 12)).toBeUndefined();
  }
});

test('le raccord principal donne les deux états au générateur sans révéler la surprise ni trancher à sa place', () => {
  const { pkg } = parse.previewPackage(fixture('realisation'));
  const prompt = raccordPrompt(pkg, 3);
  expect(prompt).toContain('Billet · départ = sur le banc · fin de la scène 1 = dans le sac');
  expect(prompt).toContain('pars de la fin de la scène précédente');
  expect(prompt).toContain('Action principale');
  expect(prompt).toContain('sac · départ = fermé');
  expect(prompt).not.toMatch(/déplié|ouvert/);
  expect(raccordPrompt(pkg, 1)).toBe('Raccords prioritaires à respecter\nbillet · départ = sur le banc');
});

test('deux raccords annoncés principaux gardent les deux objets mais un seul mouvement à corriger', () => {
  const { pkg } = parse.previewPackage(fixture('realisation').replace('Raccord : sac', 'Raccord principal : sac'));
  expect(raccordPrincipal(pkg, 3)).toEqual({
    nom: 'Billet',
    fin_precedente: 'dans le sac',
    debut: 'sur le banc',
    fin: 'déplié dans la main',
  });
  expect(raccordPrompt(pkg, 3).match(/Action principale/g)).toHaveLength(1);
  expect(raccordPrompt(pkg, 3)).toContain('sac · départ = fermé');
  expect(raccordPrincipal(pkg, 1)).toBeUndefined();
});

// Une image de trop contredit la phrase de continuité, qui n’en annonce qu’une, et mélange deux cadrages.
test('seules les scènes désignées comme décor sont jointes, pas celles citées en comparaison', () => {
  const refs = 'MADAME FLAMBA, TINO + image de départ scène 3 (décor)\n';
  const suite = " — joindre dans ChatGPT l'image de départ générée pour la scène 3 · Ce qui change : plus serré qu'en scène 4";
  expect(scenesDecor(`${refs}MÊME DÉCOR QUE SCÈNE 3 (quai, plus visible qu'en scène 5)${suite}`)).toEqual([3]);
  expect(scenesDecor(`${refs}MÊME DÉCOR QUE SCÈNE 3 — plus visible qu'en scène 5${suite}`)).toEqual([3]);
  expect(scenesDecor('TINO\nNOUVEAU DÉCOR (rien à voir avec la scène 2)')).toEqual([]);
});

test('deux décors annoncés et une formulation libre restent joints', () => {
  expect(scenesDecor('TINO\nMÊME DÉCOR QUE SCÈNE 2 (barque) ET SCÈNE 4 (hangar)')).toEqual([2, 4]);
  expect(scenesDecor('TINO + image de départ scène 2 (barque) + image de départ scène 4 (hangar)\n')).toEqual([2, 4]);
  expect(scenesDecor('TINO\nIdentique à la scène 2')).toEqual([2]);
});
