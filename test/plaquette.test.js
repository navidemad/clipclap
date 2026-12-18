import { expect, test } from 'vitest';
import { catalogue, memeArbre } from '../scripts/plaquette/catalogue.mjs';

const vue = (id, largeur) => ({ id, titre: 'Projet', source: 'Sidebar.svelte', capture: { fichier: `${id}-${largeur}.png` } });

test('un retour sur la fenêtre étroite retrouve le même écran après réorganisation de la planche', () => {
  const vues = catalogue([vue('M01', 1440), vue('S01', 1440)], [vue('M01', 1180), vue('S01', 1180)]);
  expect(vues[0].id).toBe('S01');
  expect(vues[0].captures[1180].fichier).toBe('S01-1180.png');
  expect(vues[0].captures[1440].fichier).toBe('S01-1440.png');
});

test('refuse une capture manquante ou décalée qui attribuerait le problème au mauvais écran', () => {
  expect(() => catalogue([vue('S01', 1440)], [])).toThrow(/incomplète/);
  expect(() => catalogue([vue('S01', 1440)], [vue('M01', 1180)])).toThrow(/S01/);
});

test('deux états avec la même référence écraseraient le premier PNG', () => {
  const doublon = (largeur) => [vue('S01', largeur), vue('S01', largeur)];
  expect(() => catalogue(doublon(1440), doublon(1180))).toThrow(/S01/);
});

const bandeau = (etapes) =>
  [
    '- banner:',
    '  - list "Étapes du film":',
    ...etapes.map((e) => `    - listitem:\n      - button "${e}"`),
    '  - button "Comptes"',
    '- main:',
    '  - heading "Le film"',
  ].join('\n');

test('les étapes repliées du bandeau large ne font pas échouer la comparaison des deux largeurs', () => {
  const large = bandeau(['Voir les étapes : Préparer 4/4', '5 Planches', 'Voir les étapes : Finir 0/2']);
  const etroit = bandeau(['1 Source', '2 Personnages', '5 Planches', '9 Montage']);
  expect(memeArbre(large)).toBe(memeArbre(etroit));
});

test('un écart hors des étapes du film reste signalé entre les deux largeurs', () => {
  const etroit = bandeau(['1 Source']).replace('"Comptes"', '"Comptes prêts"');
  expect(memeArbre(bandeau(['1 Source']))).not.toBe(memeArbre(etroit));
  expect(memeArbre(bandeau(['1 Source']).replace('  - list "Étapes du film":', '  - list "Autre"'))).toContain('button "1 Source"');
});
