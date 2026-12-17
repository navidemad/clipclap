import { expect, test } from 'vitest';
import { acousticTiming, envelope, pauseChoices } from '../src/lib/audioCues';
import { differences, possibleHomophone } from '../src/lib/dialogues.svelte';

const lines = ['Regarde papa.', 'La montre remarche.'];
const pcm = new Float32Array(16000 * 6).fill(0.2, 0, 16000).fill(0.2, 25600, 72000);
const speech = { text: lines.join(' '), levels: envelope(pcm) };
test('une fin Whisper manquante permet un calage approché si les deux phrases ont une pause nette', () => {
  const match = acousticTiming(lines, speech, 6, false);
  expect(match.approximate).toBe(true);
  expect(match.times[0].end).toBeLessThan(1.3);
  expect(match.times[1].start).toBeCloseTo(1.52);
  expect(acousticTiming(lines, { ...speech, levels: envelope(new Float32Array(96000)) }, 6, false)).toBeUndefined();
});
test('les pauses seules ne valident pas des mots différents sans écoute humaine', () => {
  const mismatch = { ...speech, text: 'Regarde la moto' };
  expect(acousticTiming(lines, mismatch, 6, false)).toBeUndefined();
  expect(acousticTiming(lines, mismatch, 6, true).times).toHaveLength(2);
  expect(possibleHomophone('Tellement fière', 'tellement fier')).toBe(true);
  expect(
    differences('Tellement fière', 'tellement fier')
      .filter((t) => t.changed)
      .map((t) => t.part),
  ).toEqual(['fière']);
});
test('une hésitation avant le prénom ne doit pas imposer la plus longue pause comme changement de voix', () => {
  const levels = Array(300).fill(0).fill(0.2, 0, 134).fill(0.2, 161, 235).fill(0.2, 265, 290);
  expect(pauseChoices(levels, 6)).toEqual([
    { end: 2.68, start: 3.22 },
    { end: 4.7, start: 5.3 },
  ]);
  expect(acousticTiming(lines, { ...speech, levels }, 6, true)).toBeUndefined();
});
