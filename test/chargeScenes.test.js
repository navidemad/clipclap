// @vitest-environment node
import { expect, test } from 'vitest';
import { chargeScenes, demandeAlleger, scenesTropPleines } from '../src/lib/chargeScenes';
import { demandeRelectureHistoire } from '../src/lib/relectureHistoire';
import { read } from './load.js';

const proposition = read('test/fixtures/scene-trop-pleine.md');
const tour = (text, plus) => ({ who: 'claude', text, ...plus });
const compter = (text) => chargeScenes([tour(text)]);
const trop = (text) => scenesTropPleines([tour(text)]).map((s) => s.scene);

/* « La Consigne » (28 décembre 2026) : la relecture a ajouté une menace à une scène de 10 s, sans toucher à sa durée.
   La clé qui tombe dans la tasse, gag de l’épisode, n’avait plus qu’une seconde. Rien ne le disait avant de payer la vidéo. */
test('une scène dont les répliques mangent le temps du geste se voit dans la proposition', () => {
  expect(compter(proposition)).toEqual([
    { scene: 1, duree: 6, paroles: 3.6 },
    { scene: 2, duree: 10, paroles: 9 },
    { scene: 3, duree: 15, paroles: 2.8 },
  ]);
  expect(trop(proposition)).toEqual([2]);
  // Les mêmes mots dans 15 s laissent la place au geste : c’est la correction que le créateur a gardée.
  expect(trop(proposition.replace('(10 s, 23 h 50', '(15 s, 23 h 50'))).toEqual([]);
});

test('le débit de chaque personnage compte : un homme posé remplit une scène qu’une voix vive laisse respirer', () => {
  const debit = (d) => compter(proposition.replace('Grave, calme. Débit naturel', `Grave, calme. Débit ${d}`))[0].paroles;
  expect([debit('posé'), debit('naturel'), debit('vif')]).toEqual([4.5, 3.6, 3]);
  // Sans débit écrit, le plus rapide : l’alerte ne part que si la scène déborde de toute façon.
  expect(compter(proposition.replaceAll(/Débit \S+/g, ''))[0].paroles).toBe(3);
  // Une fiche en plusieurs lignes se lit comme un tableau.
  const fiche = proposition.replace(/\| \*\*Octave[^\n]*/, '\n### Octave — figue, 58 ans\n- Costume gris\n- Voix : grave, débit posé\n');
  expect(compter(fiche)[0].paroles).toBe(4.5);
});

test('les titres de scène que l’IA écrit vraiment se lisent tous', () => {
  for (const titre of [
    '### Scène 2 : La menace (10 s, chorale)',
    '### Scène 2 — La menace (10 s) 🤪',
    '**Scène 2 — La menace — 10 secondes**',
    '## 🔪 SCÈNE 2 | La menace | 10 sec.',
  ])
    expect(trop(proposition.replace(/^## Scène 2 .*$/m, titre)), titre).toEqual([2]);
});

// Une fausse alerte ferait raccourcir une bonne scène : au moindre doute, la scène n’est pas comptée.
test('une durée absente, ambiguë ou impossible ne compte pas la scène, sans empêcher de lire les autres', () => {
  for (const titre of [
    '## Scène 2 | La menace',
    '## Scène 2 | de 6 à 16 s',
    '## Scène 2 | 0-10 s',
    '## Scène 2 | 21 s',
    '## Scène 2 | 6 s ou 10 s',
  ])
    expect(
      compter(proposition.replace(/^## Scène 2 .*$/m, titre)).map((s) => s.scene),
      titre,
    ).toEqual([1, 3]);
  expect(chargeScenes([tour(proposition, { cut: true })])).toEqual([]);
  expect(compter(proposition.split('## Répliques')[0])).toEqual([]);
  expect(chargeScenes([])).toEqual([]);
});

/* Après une retouche, l’IA ne redonne souvent que les scènes changées, sans les fiches (deux essais sur trois). Lue seule, sa réponse
   donnait à Octave une voix vive, et la scène trop pleine passait pour bonne. */
test('une réponse partielle se complète avec la version d’avant, jamais avec une histoire d’un autre découpage', () => {
  const partielle = `## Scène 2 | La menace (10 s)\n\n## Répliques${proposition.split('## Répliques')[1]}`;
  const suite = (avant, texte = partielle) => chargeScenes([tour(avant), { who: 'me', text: 'Change la scène 2' }, tour(texte)]);
  expect(suite(proposition)).toEqual(compter(proposition));
  // La durée la plus récente l’emporte, même illisible.
  expect(suite(proposition, partielle.replace('10 s', '15 s'))[1].duree).toBe(15);
  expect(suite(proposition, partielle.replace(' (10 s)', '')).map((s) => s.scene)).toEqual([1, 3]);
  const autreDecoupage = `${proposition}\n**Scène 4**\nSacha : "Ouvrez !"`;
  expect(suite(autreDecoupage).map((s) => s.scene)).toEqual([2]);
});

test('une scène muette et une indication de jeu ne sont pas des paroles', () => {
  const paroles = (texte) => compter(proposition.replace(/^Sacha : "C'est.*$/m, texte))[2].paroles;
  expect(paroles('Muette.')).toBe(0);
  expect(paroles('Scène muette : Sacha regarde longtemps le badge de son frère.')).toBe(0);
  expect(paroles('Sacha (à voix très basse, en regardant la porte) : « Mon frère ! »')).toBe(0.8);
});

test('la demande d’allègement donne les secondes à tenir et protège ce qui fait l’histoire', () => {
  const demande = demandeAlleger(scenesTropPleines([tour(proposition)]));
  expect(demande).toMatch(/Scène 2 : environ 9 s de paroles sur 10 s\. Vise 8,5 s au plus/);
  expect(demande).toMatch(/menaces.*geste important.*durée totale/);
});

// La relecture devait compter les mots elle-même, et elle s’est trompée en ajoutant les siens.
test('la relecture reçoit le temps de parole déjà calculé de la dernière version', () => {
  const donnees = (text) =>
    JSON.parse(
      demandeRelectureHistoire('Consigne', [{ who: 'me', text: 'Idée' }, tour(text)], '', '')
        .split('\n')
        .slice(1)
        .join('\n'),
    );
  expect(donnees(proposition).temps[1]).toEqual({ scene: 2, duree: 10, paroles: 9 });
  expect(donnees('Version sans rubrique')).not.toHaveProperty('temps');
});
