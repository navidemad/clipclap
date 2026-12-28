import { expect, test } from 'vitest';
import { acousticTiming, dansPlans, envelope, passagesParles, pauseChoices } from '../src/lib/audioCues';
import { differences } from '../src/lib/dialogues.svelte';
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

test('un trousseau de clés dans un plan muet ne lance pas le sous-titre avant la voix', () => {
  // Mesures d'une vraie prise Happy Wan : « Un seul retard… » s'affichait 3 s trop tôt, pendant le geste de la clé.
  const sons = [
    { start: 0.86, end: 1.04 },
    { start: 2.56, end: 4.84 },
    { start: 5.96, end: 7.24 },
    { start: 7.84, end: 8 },
    { start: 9.94, end: 10.1 },
    { start: 11.16, end: 13.24 },
  ];
  const plans = [
    { start: 2.2, end: 4.9 },
    { start: 4.9, end: 7.3 },
    { start: 10.9, end: 13.2 },
  ];
  expect(dansPlans(sons, plans)).toEqual([sons[1], sons[2], sons[5]]);
  // Le reste d'un bruit qui déborde sur le plan parlé n'est pas un début de phrase.
  expect(dansPlans([{ start: 1.04, end: 1.52 }, sons[1]], [{ start: 1.5, end: 4.9 }])).toEqual([sons[1]]);
  // La vidéo n'a pas suivi le découpage : mieux vaut un sous-titre en avance qu'une réplique sans voix.
  expect(dansPlans(sons, [...plans, { start: 13.8, end: 15 }])).toEqual(sons);
  expect(dansPlans(sons, [])).toEqual(sons);
});

test('« Caler les sous-titres » ne prend pas l’outil qui grince juste avant la réplique pour son début', () => {
  // Vraie scène : 0,28 s séparaient le grincement de la voix, le calage enregistrait un départ à 0 s.
  const levels = Array(300).fill(0).fill(0.1, 1, 74).fill(0.1, 88, 173);
  const speech = { text: 'Si je m’arrête, je perds le garage.', levels };
  const lines = ['Si je m’arrête, je perds le garage.'];
  expect(acousticTiming(lines, speech, 6, false).times[0].start).toBe(0);
  const [cale] = acousticTiming(lines, speech, 6, false, [{ start: 1.5, end: 3.7 }]).times;
  expect(cale.start).toBeCloseTo(1.68);
  expect(cale.end).toBeCloseTo(3.64);
});
