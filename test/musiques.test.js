import { expect, test } from 'vitest';
import { bibliotheque, catalogue, conseils, lienSon } from '../src/lib/musiques';

test('une restauration garde les favoris et le choix de chaque film sans accepter un titre inconnu', () => {
  const [a, b] = catalogue;
  expect(bibliotheque({ favoris: [a.id, 'absent'], films: { film: b.id } })).toMatchObject({ favoris: [a.id], films: { film: b.id } });
  expect(new Set(catalogue.map((s) => s.id)).size).toBeGreaterThanOrEqual(30);
  expect(decodeURIComponent(lienSon(a))).toContain('КАМИН');
});
test('les trois suggestions doivent désigner des morceaux différents et une scène du film', () => {
  const scenes = [{ n: 2 }];
  const propositions = [0, 1, 2].map((index) => ({ index, scene: 2, raison: 'La rupture' }));
  const lire = () => conseils(JSON.stringify(propositions), scenes, catalogue);
  expect(lire().map((c) => c.son)).toEqual(catalogue.slice(0, 3));
  for (const invalide of [{ index: 1 }, { index: 999 }, { scene: 1 }]) {
    propositions[0] = { index: 0, scene: 2, raison: 'La rupture', ...invalide };
    expect(lire).toThrow();
  }
});
