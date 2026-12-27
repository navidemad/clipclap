// @vitest-environment node
import { expect, test } from 'vitest';
import { avancee, deplacementMolette } from '../src/lib/bande';
import { rangerFiche, termesDeVoix } from '../src/lib/ficheFilm';

test('la fiche sépare les repères du récit, sans perdre un libellé que l’IA invente', () => {
  const { faits, recit } = rangerFiche([
    { nom: 'Épisode', valeur: '1' },
    { nom: 'Univers', valeur: '🌳Nimbora, ville dans les arbres' },
    { nom: 'Objets', valeur: 'Aucun' },
    { nom: 'Couleur du rêve', valeur: 'Bleu 🌙' },
  ]);
  // L’icône de la ligne remplace l’emoji de tête ; un emoji dans la phrase reste.
  expect(faits).toEqual([
    { nom: 'Univers', valeur: 'Nimbora, ville dans les arbres' },
    { nom: 'Épisode', valeur: '1' },
  ]);
  expect(recit).toEqual([{ nom: 'Couleur du rêve', valeur: 'Bleu 🌙' }]);
  // Un chiffre est un « emoji » pour Unicode : il ne doit pas disparaître.
  expect(rangerFiche([{ nom: 'Scènes', valeur: '9 scènes' }]).faits[0].valeur).toBe('9 scènes');
});

test('les repères d’une voix ressortent sans changer un mot de sa description', () => {
  const voix = 'voix adulte homme : claire, accent français neutre, débit naturel, ton intonation tonique';
  const morceaux = termesDeVoix(voix);
  expect(morceaux.map((m) => m.texte).join('')).toBe(voix);
  expect(morceaux.filter((m) => m.fort).map((m) => m.texte)).toEqual(['voix adulte homme', 'accent', 'débit', 'ton', 'intonation']);
  expect(termesDeVoix('')).toEqual([]);
});

test('la molette fait défiler la bande, puis rend la page quand la bande est au bout', () => {
  const roue = { deltaX: 0, deltaY: 120, deltaMode: 0, ctrlKey: false };
  const bande = { scrollLeft: 0, clientWidth: 1000, scrollWidth: 3000 };
  expect(deplacementMolette(roue, bande)).toBe(120);
  expect(deplacementMolette({ ...roue, deltaY: 3, deltaMode: 1 }, bande)).toBe(120);
  // Bout de bande, haut de bande, geste horizontal du pavé et zoom : la page garde la main, sinon elle paraît bloquée.
  expect(deplacementMolette(roue, { ...bande, scrollLeft: 2000 })).toBe(0);
  expect(deplacementMolette({ ...roue, deltaY: -120 }, bande)).toBe(0);
  expect(deplacementMolette({ ...roue, deltaX: 200 }, bande)).toBe(0);
  expect(deplacementMolette({ ...roue, ctrlKey: true }, bande)).toBe(0);
});

test('un clic sur « Suivantes » garde une image de la vue précédente comme repère', () => {
  expect(avancee(0, 1000, 1)).toBeLessThan(1000);
  expect(avancee(100, 1000, -1)).toBe(0);
});
