import { expect, test } from 'vitest';
import { acousticTiming, envelope, passagesParles, pauseChoices } from '../src/lib/audioCues';
import { differences, possibleHomophone } from '../src/lib/dialogues.svelte';
import { buildSrt, subtitleCues } from '../src/lib/parse';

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

// Niveaux relevés sur la première prise Happy Wan (23 décembre 2026) : fond du hall, froissement à 0,36 s,
// une reprise de souffle dans la première réplique, la réponse, puis un bruit de tissu à 5,54 s.
const hall = Array(301).fill(0.006).fill(0.03, 18, 23).fill(0.1, 42, 81).fill(0.1, 92, 128).fill(0.1, 164, 226).fill(0.04, 277, 281);
const vid = `RÉPLIQUE 1 — LE VIGILE : "Tu vaux vingt euros, tu travailles pas ici !"
RÉPLIQUE 2 — LE PATRON : "Appelle ton directeur, il m'attend."`;
test('sans calage enregistré, le sous-titre suit la voix et ne reste pas sous le personnage suivant', () => {
  const voix = passagesParles(hall);
  const [vigile, patron] = subtitleCues([{ vid, dur: 6.03, voix }]);
  // Le partage au nombre de mots affichait 0,2 à 3,7 s : trop tôt, puis par-dessus la réponse qui commence à 3,28 s.
  expect(vigile.start).toBeCloseTo(0.76);
  expect(vigile.end).toBeCloseTo(2.74);
  expect(patron.start).toBeCloseTo(3.2);
  expect(patron.end).toBeCloseTo(4.7);
});
test('un temps corrigé à la main passe avant les voix entendues', () => {
  const timing = [
    { start: 1, end: 2 },
    { start: 3, end: 4 },
  ];
  expect(buildSrt([{ vid, dur: 6, voix: passagesParles(hall), timing }])).toContain('00:00:01,000 --> 00:00:02,000');
});
test('un son continu ou absent garde le partage de toute la scène', () => {
  // Une musique ou un moteur couvre les pauses : inventer une coupure serait pire que l'estimation d'avant.
  const seule = 'RÉPLIQUE 1 — A : "Je rends les clés demain."';
  for (const niveau of [0.1, 0])
    expect(subtitleCues([{ vid: seule, dur: 6, voix: passagesParles(Array(300).fill(niveau)) }])[0]).toMatchObject({
      start: 0.2,
      end: 5.8,
    });
});
test('deux répliques enchaînées sans pause se partagent le temps de parole, pas le silence autour', () => {
  const voix = passagesParles(Array(300).fill(0).fill(0.1, 100, 200));
  const [a, b] = subtitleCues([{ vid: 'RÉPLIQUE 1 — A : "Un deux trois."\nRÉPLIQUE 2 — B : "Quatre."', dur: 6, voix }]);
  expect(a.start).toBeCloseTo(1.92);
  expect(a.end).toBeCloseTo(b.start);
  expect(b.start).toBeCloseTo(3.42);
  expect(b.end).toBeCloseTo(4.18);
});
