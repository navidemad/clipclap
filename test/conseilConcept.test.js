// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { conceptsConseilles } from '../src/lib/conseilConcept';

const liste = `Intro.

## Concept 1 — La fausse médaille
Un.

## Concept 2 — Le piano fantôme
Deux.

## Concept 3 — Le faux prince
Trois.`;
const lire = (fin) => {
  const { concepts, apres } = conceptsConseilles(`${liste}\n\n${fin}`);
  return { n: concepts.find((c) => c.conseil)?.n, conseil: concepts.find((c) => c.conseil)?.conseil, apres, trois: concepts[2].texte };
};

// « Mon choix » écrit sous le concept 3 se lisait comme un choix du créateur, sur le mauvais concept.
test('le conseil de l’IA se range sur le concept qu’il nomme, et quitte le dernier', () => {
  const { concepts, apres } = conceptsConseilles(readFileSync('test/fixtures/concepts.md', 'utf8'));
  expect(concepts.map((c) => c.conseil)).toEqual([undefined, 'Le piano fantôme. On comprend la triche en un seul plan.', undefined]);
  expect(concepts[2].texte).not.toMatch(/Mon choix|triche/);
  expect(apres).toBe('');
});

test.each([
  ['**Ma recommandation : le concept 2.** La triche se voit.', 2],
  ['### Ma recommandation\n\nLe **concept 1 — La fausse médaille.** Le prix au dos suffit.', 1],
  ['Je te recommande le concept 3, « Le faux prince », pour sa chute.', 3],
  ['Mon choix — Le piano fantôme : plus clair que La fausse médaille.', 2],
  ['**Mon préféré :** La Fausse Medaille, sans hésiter.', 1],
])('le concept se reconnaît à son titre ou à son numéro : %s', (fin, n) => {
  expect(lire(fin)).toMatchObject({ n, trois: '## Concept 3 — Le faux prince\nTrois.' });
});

// Une étiquette sur le mauvais concept ferait écrire le mauvais film. Le texte, lui, reste toujours vrai.
test.each([
  'Mon choix — Le plus clair à l’écran, sans hésiter.',
  'Mon choix — J’hésite entre La fausse médaille et Le piano fantôme.',
  'Mon choix — Pas le concept 1, trop vu.',
  'Mon choix — Le concept 1 est drôle, mais je prends le 2.',
  'Ma recommandation\n- Concept 1 : trop vu.\n- Concept 2 : le plus clair.',
])('au moindre doute, le conseil reste lisible tel quel sous la liste : %s', (fin) => {
  expect(lire(fin)).toMatchObject({ n: undefined, apres: fin, trois: '## Concept 3 — Le faux prince\nTrois.' });
});

test('une question posée après le conseil reste sous la liste, et une phrase entière n’est pas amputée', () => {
  expect(lire('Mon choix — Concept 2. Il est clair.\n\nLequel développes-tu ?')).toMatchObject({ n: 2, apres: 'Lequel développes-tu ?' });
  expect(lire('Je recommande le concept 2 pour sa triche.').conseil).toBe('Je recommande le concept 2 pour sa triche.');
  // Sans conseil, rien ne change.
  expect(conceptsConseilles(liste)).toMatchObject({ avant: 'Intro.', apres: '' });
  expect(conceptsConseilles('Bonjour')).toBeUndefined();
});
