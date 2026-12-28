import { expect, test } from 'vitest';
import { acousticTiming, calerVoix, dansPlans, envelope, passagesParles, pauseChoices } from '../src/lib/audioCues';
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

// Whisper Base arrondit ses repères à la seconde. Mesures de deux vraies prises de « Casier 13 », chaque passage réécouté seul (28 décembre 2026).
const niveaux = (secondes, passages) =>
  passages.reduce((l, [a, b]) => l.fill(0.1, Math.round(a * 50), Math.round(b * 50)), Array(secondes * 50).fill(0));
const segments = (...liste) => ({
  text: liste.map(([, , t]) => t).join(' '),
  chunks: liste.map(([a, b, text]) => ({ text, timestamp: [a, b] })),
});
const menace = [
  'Vous ramenez encore votre fraise, Madame Rose ?',
  "J'attends mon train.",
  'Retrouve la clé du 13.',
  "Le dernier qui m'a menti n'est jamais rentré.",
];
const prise = {
  ...segments([0, 3, menace[0]], [3, 5, menace[1]], [9, 11, menace[2]], [11, 14, menace[3]]),
  // Une clé tombe dans le café à 6,68 s, pendant un plan muet.
  levels: niveaux(15, [
    [1.1, 3.12],
    [3.74, 4.52],
    [6.68, 6.92],
    [9.58, 10.8],
    [11.86, 13.88],
  ]),
};
const plansMenace = [
  { start: 0, end: 3.1 },
  { start: 3.1, end: 4.6 },
  { start: 8.9, end: 11.1 },
  { start: 11.1, end: 15 },
];
test('un texte parfaitement reconnu se cale sur le son, pas sur les secondes rondes de Whisper', () => {
  // Le premier sous-titre partait à 0 s, 1,1 s avant la voix, et recaler rendait toujours les mêmes temps.
  for (const plans of [plansMenace, []]) {
    const { times, approximate } = calerVoix(menace, prise, 15, plans);
    expect(approximate).toBe(false);
    expect(times.map((t) => +t.start.toFixed(2))).toEqual([1.02, 3.66, 9.5, 11.78]);
    expect(times.map((t) => +t.end.toFixed(2))).toEqual([3.3, 4.7, 10.98, 14.06]);
  }
});
test('une voix en retard sur son plan garde sa réplique au lieu de la prêter au personnage suivant', () => {
  // « Mon frère ! » est dit à 7,7 s, après la fin de son plan : le découpage prévu seul l’affichait sur « Lui aussi ».
  const lignes = ["C'est le badge de Basile !", 'Mon frère !', 'Lui aussi, il a ouvert.'];
  const ecoute = {
    ...segments([0, 9, "C'est le badge de Basil, mon frère!"], [9, 13, 'Lui aussi, il a ouvert.']),
    levels: niveaux(15, [
      [0.18, 0.46],
      [6.14, 7.02],
      [7.7, 8.16],
      [9.22, 9.84],
      [10.72, 11.28],
      [11.74, 12.34],
    ]),
  };
  const plans = [
    { start: 4, end: 7.4 },
    { start: 9.8, end: 12.4 },
  ];
  expect(calerVoix(lignes, ecoute, 15, plans).times.map((t) => +t.start.toFixed(2))).toEqual([6.06, 7.62, 10.64]);
});
test('un souffle avant une réplique courte ne prend pas sa place', () => {
  // « Le 13 ? » est dit à 5,7 s, après une inspiration à 5,04 s dans le même segment.
  const lignes = ["Qu'est-ce qui sonne dans le 13 ?", 'Le 13 ?', 'Il est vide.', 'Alors ouvre-le.'];
  const ecoute = {
    ...segments([0, 3, lignes[0]], [5, 7, 'Le 13? Il est vide?'], [7, 9, 'Alors ouvre le!']),
    levels: niveaux(10, [
      [1.92, 2.94],
      [5.04, 5.24],
      [5.7, 6.16],
      [6.56, 7],
      [7.86, 8.48],
    ]),
  };
  const plans = [
    { start: 0, end: 3 },
    { start: 4.6, end: 7 },
    { start: 7, end: 8.5 },
  ];
  const [, treize, vide] = calerVoix(lignes, ecoute, 10, plans).times;
  expect(treize.end).toBeCloseTo(6.34);
  expect(vide.start).toBeCloseTo(6.48);
});
test('sans son qui sépare les voix, le calage ne les invente pas', () => {
  // Une musique couvre les pauses : les repères de Whisper, même ronds, restent la seule mesure.
  expect(calerVoix(menace, { ...prise, levels: Array(750).fill(0.1) }, 15)).toBeUndefined();
  expect(calerVoix(menace, { ...prise, levels: undefined }, 15)).toBeUndefined();
  // Un segment sans aucun son : la voix est trop faible pour être mesurée, ne pas la placer sur une autre.
  expect(
    calerVoix(
      menace,
      {
        ...prise,
        levels: niveaux(15, [
          [1.1, 2],
          [2.4, 3.12],
          [9.58, 10.8],
          [11.86, 13.88],
        ]),
      },
      15,
    ),
  ).toBeUndefined();
  expect(calerVoix(['Un autre texte.'], prise, 15)).toBeUndefined();
});
