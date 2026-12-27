import { expect, test } from 'vitest';
import { profilEcriture } from '../src/lib/profils';
import { read } from './load.js';

const guide = read('src/public/metaprompt.txt');

test.each(['concepts', 'scenario'])('%s garde les deux points de départ et les durées, sans demander de produire les médias', (profil) => {
  const texte = profilEcriture(guide, profil);
  for (const mot of [
    'DIRECTION ARTISTIQUE',
    'TEST HUMAIN',
    'LOI ZÉRO',
    'Adaptation fidèle',
    'IDÉE ORIGINALE',
    'DURÉE CIBLE',
    '**SCÈNES LONGUES —',
  ]) {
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

test('une révélation tirée de la source reste reconnaissable dans le prompt autonome envoyé au moteur vidéo', () => {
  for (const profil of ['concepts', 'scenario', 'package']) {
    const texte = profilEcriture(guide, profil);
    expect(texte).toContain('Preuve visuelle de la source');
    const fidele = texte.slice(
      texte.indexOf('**Adaptation fidèle (par défaut)**'),
      texte.indexOf('**Réinventer le concept (uniquement sur demande)**'),
    );
    expect(fidele).toContain('le geste, sa cible et le critère de réussite');
  }
  const production = profilEcriture(guide, 'package');
  const plan = production.slice(production.indexOf('### PLAN VISUEL'), production.indexOf('### MODULE DIALOGUE'));
  expect(plan).toContain('deux signes distinctifs');
  expect(profilEcriture(guide, 'scenario')).not.toContain('### PLAN VISUEL');
});
