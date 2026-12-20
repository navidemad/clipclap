import { expect, test } from 'vitest';
import { profilEcriture } from '../src/lib/profils';
import { read } from './load.js';

const guide = read('src/public/metaprompt.txt');

test.each(['concepts', 'scenario'])('%s garde les deux points de départ et les durées, sans demander de produire les médias', (profil) => {
  const texte = profilEcriture(guide, profil);
  for (const mot of ['DIRECTION ARTISTIQUE', 'TEST HUMAIN', 'LOI ZÉRO', 'Adaptation fidèle', 'IDÉE ORIGINALE', 'DURÉE CIBLE']) {
    expect(texte).toContain(mot);
  }
  expect(texte).not.toMatch(/@image1|TITRES DU PACKAGE|PROMPT IMAGE|FIN DU PACKAGE|^SON :/m);
  expect(texte.length).toBeLessThan(guide.length / 2);
});

test('la proposition reste réalisable avec les images de départ et le temps de parole disponible', () => {
  const texte = profilEcriture(guide, 'scenario');
  for (const mot of ['ZÉRO ENTRÉE DE CHAMP', 'SCÈNES CHORALES', 'SYSTÈME DE NOMMAGE', 'temps de parole', 'MODIFICATIONS']) {
    expect(texte).toContain(mot);
  }
});

test('un guide renommé, ambigu ou incomplet conserve toutes ses consignes plutôt que de perdre une loi', () => {
  for (const autre of [
    guide.replace('# 🛠️ OUTILS DE PRODUCTION', '# OUTILS'),
    guide.replace('# 🔒 LOI ZÉRO', '# 🔒 LOI ZÉRO\n# 🔒 LOI ZÉRO'),
    guide.replace('**RULE 79 —', '**79 —'),
  ]) {
    expect(profilEcriture(autre, 'scenario') === autre).toBe(true);
  }
});

test('le scénariste prépare le geste sans imposer le format de production avant la validation', () => {
  const scenario = profilEcriture(guide, 'scenario');
  expect(scenario).toContain('Action principale');
  expect(scenario).not.toContain('Raccord principal :');
  expect(profilEcriture(guide, 'package')).toContain('Raccord principal : [nom stable] | [état initial] | [état final]');
});
