import { expect, test } from 'vitest';
import { bilanFilm } from '../src/lib/bilan';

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
