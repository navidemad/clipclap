import { expect, test } from 'vitest';
import { matchTiming, partagerVoix } from '../src/lib/timing';
import { fixture, parse } from './load.js';

const scene = parse.parsePackage(parse.mdToHtml(fixture('replique-fr'))).scenes[0];
const speech = [
  { text: 'bonjour je suis dans le studio', timestamp: [0.5, 2] },
  { text: 'nous allons vérifier le son de cette vidéo', timestamp: [2.3, 4] },
];
test('les pauses détectées décalent le SRT et l’aperçu ensemble sans modifier le dialogue approuvé ni la scène suivante', () => {
  const timing = matchTiming(parse.repliques(scene.vid), { chunks: speech }, 6);
  expect(timing).toEqual([{ start: 0.5, end: 4 }]);
  const list = [{ ...scene, timing }, scene];
  expect(parse.cueAt(parse.subtitleCues(list), 0.3)).toBe('');
  expect(parse.buildSrt(list)).toContain('00:00:00,500 --> 00:00:04,000\nBonjour, je suis dans le studio.');
  expect(parse.buildSrt(list)).toContain('00:00:06,200');
});
test('une phrase inventée, un chevauchement ou une fin manquante laissent les temps précédents intacts', () => {
  expect(matchTiming(['Un autre texte'], { chunks: speech }, 6)).toBeUndefined();
  const lines = speech.map((c) => c.text);
  expect(matchTiming(lines, { chunks: speech }, 6)).toEqual([
    { start: 0.5, end: 2 },
    { start: 2.3, end: 4 },
  ]);
  for (const end of [null, 4])
    expect(matchTiming(lines, { chunks: [{ ...speech[0], timestamp: [0, end] }, speech[1]] }, 6)).toBeUndefined();
});

test('un écart orthographique isolé ne prive pas tout le film du calage, un mot court ou un nombre changé reste suspect', () => {
  const match = (text) => matchTiming(['Bonjour je suis dans le studio'], { chunks: [{ text, timestamp: [0.5, 2] }] }, 6);
  expect(match('Bonjour je suis dans le studios')).toEqual([{ start: 0.5, end: 2 }]);
  expect(match('Bonjour je suis dans la studio')).toBeUndefined();
  expect(match('Bonjour je suis dans le jardin')).toBeUndefined();
  expect(matchTiming(['Il a gagné 10000 euros'], { chunks: [{ text: 'Il a gagné 10001 euros', timestamp: [0, 2] }] }, 6)).toBeUndefined();
});
test('quand Whisper regroupe deux personnages, leurs répliques gardent des temps distincts sans combler les pauses', () => {
  const result = {
    chunks: [
      { text: 'Tu viens oui', timestamp: [0, 3] },
      { text: 'demain', timestamp: [4, 5] },
    ],
  };
  expect(matchTiming(['Tu viens', 'Oui demain'], result, 6)).toEqual([
    { start: 0, end: 2 },
    { start: 2, end: 5 },
  ]);
  expect(matchTiming(['Tu viens', 'Oui'], result, 6)).toBeUndefined();
});

test('entre deux pauses aussi proches, la réplique change à la plus longue', () => {
  // Mesures d'une vraie prise : le souffle au milieu de « Je regarde votre moteur » passait pour le changement de personnage.
  const sons = [
    { start: 1.7, end: 3.76 },
    { start: 4.1, end: 4.3 },
    { start: 4.54, end: 5.86 },
    { start: 7.78, end: 8.48 },
    { start: 8.88, end: 9.88 },
  ];
  const [lulu, tino] = partagerVoix([9, 5, 8], sons, () => 0.5);
  expect(lulu.end).toBeCloseTo(3.76);
  expect(tino).toEqual({ start: 4.1, end: expect.closeTo(5.86) });
});
