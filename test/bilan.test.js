import { expect, test } from 'vitest';
import { bilanFilm, lireBilan } from '../src/lib/bilan';

const demandes = [
  { sortie: 'mini', ms: 4400, reprise: false },
  { sortie: 'video:1', ms: 15000, reprise: false },
  { sortie: 'video:1', ms: 20000, reprise: true },
];
test('les tarifs inconnus ne rendent pas gratuites les vidéos, un zéro explicite est admis', () => {
  const partiel = bilanFilm({ demandes, image: 0.1 });
  expect(partiel.cout).toBeUndefined();
  expect(partiel.services[0].cout).toBe(0.1);
  expect(bilanFilm({ demandes, image: 0.1, video: 0 }).cout).toBe(0.1);
});
test('les relances pèsent dans le coût et dans le temps, une interruption ne crée pas une nuit d’attente', () => {
  const b = bilanFilm({ demandes: [...demandes, { sortie: 'scene:2', reprise: false }], image: 0.1, video: 0.5 });
  expect(b).toMatchObject({ nombre: 4, reprises: 1, incompletes: 1, ms: 39400, cout: 1.2 });
  expect(b.details[0]).toMatchObject({ sortie: 'video:1', ms: 35000, cout: 1, reprises: 1 });
});

test('les dollars d’Higgsfield restent à part des tarifs en euros et survivent à une sauvegarde', () => {
  const b = lireBilan({
    video: 0.1,
    demandes: [
      { sortie: 'video:1', reprise: false, ms: 10 },
      { sortie: 'video:2', reprise: false, ms: 10, moteur: 'magi', usd: 0.48 },
      { sortie: 'video:2', reprise: true, ms: 10, moteur: 'magi', usd: 0 },
      { sortie: 'video:3', reprise: false, ms: 10, moteur: 'wan', usd: 0.6 },
    ],
  });
  const bilan = bilanFilm(b);
  // Additionner les deux monnaies ou compter Happy Wan au tarif Grok fausserait la dépense affichée.
  expect([bilan.cout, bilan.usd]).toEqual([0.1, 1.08]);
  expect(bilan.services.find((s) => s.nom === 'Vidéos Grok').nombre).toBe(1);
  expect(bilan.services.find((s) => s.nom === 'Vidéos Magi 2')).toMatchObject({ nombre: 2, cout: undefined, usd: 0.48 });
  expect(bilan.services.find((s) => s.nom === 'Vidéos Happy Wan')).toMatchObject({ nombre: 1, usd: 0.6 });
  expect(() => lireBilan({ demandes: [{ sortie: 'video:1', reprise: false, moteur: 'magi', usd: -1 }] })).toThrow(/invalide/);
});
