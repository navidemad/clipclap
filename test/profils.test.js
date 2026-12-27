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

test('la fin en cliffhanger se décide dès la proposition, pas au moment du package déjà validé', () => {
  // Le créateur valide l'histoire sur la proposition : si la méthode n'arrivait qu'au package, la fin changerait après son accord
  for (const profil of ['concepts', 'scenario', 'package']) {
    const texte = profilEcriture(guide, profil);
    const section = texte.split('## 🪤 LE CLIFFHANGER')[1]?.split('\n## ')[0] ?? '';
    // Sans dénouement avant la coupe, le film n'a pas de fin et le spectateur se sent floué
    const temps = ['SEMER', 'PAYER', 'ROUVRIR', 'COUPER'].map((t) => section.indexOf(`**${t}**`));
    expect(temps.every((i) => i > 0)).toBe(true);
    expect(temps).toEqual([...temps].sort((a, b) => a - b));
    expect(section).toContain('« Cliffhanger : Non »');
  }
});

test('un nouvel épisode répond à la question du précédent avant d’en poser une autre', () => {
  // Une question jamais refermée apprend au public à ne plus revenir
  const bible = guide.split('\n').find((l) => l.startsWith('**BIBLE DE SÉRIE'));
  expect(bible).toMatch(/question laissée au spectateur, donne la vraie réponse.*nouveau CLIFFHANGER/);
});

test('les règles de clarté laissent une exception au cliffhanger, sinon l’IA donne la réponse dans la dernière réplique', () => {
  const ligne = (debut) => guide.split('\n').find((l) => l.startsWith(debut));
  expect(ligne('**RULE 93 —')).toContain('CLIFFHANGER');
  expect(ligne('11. **LA FIN OU LE CLIFFHANGER**')).toContain('pose la question');
});
