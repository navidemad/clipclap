import { expect, test } from 'vitest';
import { voiceSample } from '../src/lib/voice';

const vid = 'RÉPLIQUE 1 — LÉA : "Non !"';
const scenes = [
  { n: 1, dur: 6, vid: '' },
  { n: 2, dur: 10, vid },
  { n: 3, dur: 6, vid },
];
test('écouter le plus court dialogue sans gaspiller une prise sur un plan muet', () => {
  expect(voiceSample(scenes, {})).toBe(3);
  expect(voiceSample([scenes[1]], {})).toBeUndefined();
  expect(
    voiceSample(
      scenes.map((s) => ({ ...s, vid: '' })),
      {},
    ),
  ).toBeUndefined();
});
test('proposer de revoir une prise existante et retirer le raccourci une fois le lot avancé', () => {
  expect(voiceSample(scenes, { 'video:2': true })).toBe(2);
  expect(voiceSample(scenes, { 'video:2': true, 'video:3': true })).toBeUndefined();
});
