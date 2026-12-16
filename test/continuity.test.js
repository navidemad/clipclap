import { expect, test } from 'vitest';
import { castFor, continuitySource } from '../src/lib/continuity';

const chars = [{ name: 'Maëlle', tag: 'LA MARIÉE', voice: 'timbre chaud' }];
test('le plan précédent est celui du montage, sauf indication de décor plus précise', () => {
  const scene = { n: 12, refs: 'Maëlle', cont: '' };
  const pkg = { chars, scenes: [{ n: 2, refs: 'Paul' }, { n: 8, refs: 'MAELLE' }, scene, { n: 17, refs: 'Paul' }] };
  expect(continuitySource(pkg, 2)).toBeUndefined();
  expect(continuitySource(pkg, 12)).toBe(8);
  expect(continuitySource(pkg, 17)).toBeUndefined();
  scene.cont = 'MÊME DÉCOR QUE SCÈNE 2';
  expect(continuitySource(pkg, 12)).toBe(2);
  for (const n of [12, 17, 99]) {
    scene.cont = `MÊME DÉCOR QUE SCÈNE ${n}`;
    expect(continuitySource(pkg, 12)).toBeUndefined();
  }
});
test('une voix hors champ reste reconnaissable par son étiquette sans imposer sa planche', () => {
  const pkg = { chars, scenes: [{ n: 3, vid: 'La mariée (hors champ)' }] };
  expect(castFor(pkg, 3, [])).toContain('timbre chaud');
});
