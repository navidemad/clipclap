import { expect, test } from 'vitest';
import { bornes, bornesValides, couper, vueRaccord } from '../src/lib/coupe';
import { fits } from '../src/lib/timing';

const voix = [
  { start: 1, end: 2 },
  { start: 2.5, end: 4 },
];

test('garde 0,15 s avant la première voix et 0,35 s après la dernière, sans toucher aux pauses du milieu', () => {
  expect(bornes(voix, [], 6)).toEqual({ debut: 25, fin: 131 });
});

test('garde la prise entière quand rien ne permet de couper sans risque', () => {
  // Voix non repérée : un silence et une écoute en échec donnent tous deux une liste vide.
  expect(bornes([], [{ start: 1, end: 2 }], 6)).toBeUndefined();
  for (const duree of [0, Number.NaN, undefined]) expect(bornes(voix, [], duree)).toBeUndefined();
  // Moins de 0,3 s gagnées : la coupe ne se verrait pas.
  expect(bornes([{ start: 0.3, end: 5.6 }], [], 6)).toBeUndefined();
  expect(bornes([{ start: 0.3, end: 5.45 }], [], 6)).toEqual({ debut: 4, fin: 174 });
  // Moins de 2 s gardées : un plan trop bref pour être lu.
  expect(bornes([{ start: 2, end: 3 }], [], 6)).toBeUndefined();
  // Son plus long que l’image : la voix ne tombe sur aucune image.
  expect(bornes([{ start: 6.5, end: 7 }], [], 6)).toBeUndefined();
});

test('un geste muet prévu à un bord reste entier, l’autre bord se coupe toujours', () => {
  expect(bornes(voix, [], 6, { debut: false, fin: true })).toEqual({ debut: 25, fin: 180 });
  expect(bornes(voix, [], 6, { debut: true, fin: false })).toEqual({ debut: 0, fin: 131 });
  expect(bornes(voix, [], 6, { debut: true, fin: true })).toBeUndefined();
});

test('un sous-titre calé à la main hors de la voix reste dans le film', () => {
  expect(bornes(voix, [{ start: 0.4, end: 5.5 }], 6)).toEqual({ debut: 12, fin: 165 });
  expect(bornes(voix, [{ start: 0, end: 6 }], 6)).toBeUndefined();
});

test('la scène coupée se lit depuis zéro, repères compris, et la prise d’origine ne change pas', () => {
  const prise = {
    n: 1,
    dur: 6,
    voix,
    timing: [
      { start: 1, end: 2 },
      { start: 2.5, end: 5 },
    ],
  };
  const avant = structuredClone(prise);
  const film = couper(prise);
  expect(prise).toEqual(avant);
  expect(film.coupe).toEqual({ debut: 25, fin: 150 });
  expect(film.dur).toBeCloseTo(125 / 30);
  expect(film.voix[0].start).toBeCloseTo(1 - 25 / 30);
  expect(film.timing[1].start - film.timing[0].start).toBeCloseTo(1.5);
  // Un repère refusé par `fits` ferait repasser ce sous-titre à l’estimation, sans prévenir le créateur.
  for (let ms = 4000; ms <= 5600; ms += 7) {
    const { dur, timing } = couper({ dur: 6.0417, voix, timing: [{ start: 1.007, end: ms / 1000 }] });
    expect(fits(timing, 1, dur)).toBe(true);
  }
  const fin = couper({ dur: 6.0417, voix: [{ start: 2, end: 5.9 }], timing: [{ start: 2, end: 6.0417 }] });
  expect(fits(fin.timing, 1, fin.dur)).toBe(true);
});

test('le montage n’accepte que des bornes entières, une par scène, avec au moins deux secondes gardées', () => {
  // Elles arrivent de la page et finissent dans une commande FFmpeg.
  expect(bornesValides([{ debut: 25, fin: 131 }, undefined], 2)).toBe(true);
  const refus = [
    null,
    {},
    '1-90',
    { debut: -1, fin: 90 },
    { debut: 0.5, fin: 90 },
    { debut: 0, fin: '90' },
    { debut: 0, fin: 59 },
    { debut: 0, fin: Infinity },
  ];
  for (const c of refus) expect(bornesValides([c], 1)).toBe(false);
  for (const liste of [undefined, null, [], [undefined, undefined]]) expect(bornesValides(liste, 1)).toBe(false);
});

test('la vue de raccord précède la dernière image gardée', () => {
  expect(vueRaccord(undefined, 6)).toBe(0.9);
  expect(vueRaccord({ debut: 0, fin: 175 }, 6)).toBe(0.9);
  expect(vueRaccord({ debut: 25, fin: 131 }, 6) * 6).toBeCloseTo(130 / 30);
});
