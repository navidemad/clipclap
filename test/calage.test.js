/* Calage des sous-titres sur la voix, d'après l'écoute locale. Les mesures viennent de vraies prises Happy Wan, chaque passage réécouté seul. */
import { expect, test } from 'vitest';
import { calerVoix } from '../src/lib/calage';
import { rangerPhrases } from '../src/lib/phrasesEntendues';

const departs = (cale) => cale?.times.map((t) => +t.start.toFixed(2));
const fins = (cale) => cale?.times.map((t) => +t.end.toFixed(2));

// Whisper Base arrondit ses repères à la seconde. Mesures de deux vraies prises de « Casier 13 », chaque passage réécouté seul (28 décembre 2026).
/** Passages [début, fin, niveau]. Une voix vaut 0,1, un souffle bien moins. */
const niveaux = (secondes, passages) =>
  passages.reduce((l, [a, b, n = 0.1]) => l.fill(n, Math.round(a * 50), Math.round(b * 50)), Array(secondes * 50).fill(0));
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

// Vraie scène 4 de « Casier 13 » : le clic laissait la première réplique à 2,87 s, sur le choc de la porte, pour une voix à 4,5 s.
const casier = ['Votre boîte sonne !', "J'ai failli tomber dans les pommes.", "N'ouvre pas.", 'Si Octave entend, on est fichus.'];
const porte = {
  ...segments(
    [0, 2, '*bruits de trompe*'],
    [2, 4, '*bruits de trompe*'],
    [4, 7, "Votre boite sonne, j'ai failli tomber dans les pommes"],
    [7, 10, 'Nous vrons pas, si octaventant on est fichu'],
  ),
  levels: niveaux(10, [
    [0.16, 0.6, 0.02],
    [1.74, 3.44],
    [3.7, 4, 0.02],
    [4.5, 5.26],
    [5.68, 6.7],
    [6.94, 7.24, 0.02],
    [7.46, 7.98],
    [8.38, 9.82],
  ]),
};
const plansPorte = [
  { start: 3.1, end: 6.7 },
  { start: 6.7, end: 10 },
];
test('des mots mal compris, un choc et des souffles ne décalent pas les répliques', () => {
  for (const plans of [plansPorte, []]) {
    const cale = calerVoix(casier, porte, 10, plans);
    expect(departs(cale)).toEqual([4.42, 5.6, 7.38, 8.3]);
    // Le texte reconnu n'est pas exact : le message doit demander une réécoute.
    expect(cale.approximate).toBe(true);
  }
});
test('un souffle en fin de scène ne retient pas le dernier sous-titre à l’écran', () => {
  const levels = [...prise.levels].fill(0.02, 14.28 * 50, 14.94 * 50);
  expect(fins(calerVoix(menace, { ...prise, levels }, 15, plansMenace)).at(-1)).toBe(14.06);
});
test('un repère de Whisper faux de près d’une seconde ne donne pas la réplique au personnage suivant', () => {
  // « Cent pièces par mois » est dit de 4,12 à 4,84 s, dans le segment que Whisper donne à la réplique d'après.
  const lignes = [
    'Ma coquille est à louer.',
    'Cent pièces par mois.',
    'Marché conclu, Madame Flamba !',
    'Un seul retard, et je reprends les clés.',
  ];
  const ecoute = {
    ...segments(
      [0, 4, 'Ma coquille est allouée, sans pièce par moi.'],
      [4, 6, 'Marchez conclut, Madame Flambas.'],
      [7, 12, 'Un seul retard et je reprends les clés.'],
    ),
    levels: niveaux(15, [
      [2.56, 3.62],
      [4.12, 4.84],
      [5.96, 7.24],
      [7.84, 8],
      [11.16, 11.96],
      [12.38, 13.24],
    ]),
  };
  const plans = [
    { start: 2.2, end: 4.9 },
    { start: 4.9, end: 7.3 },
    { start: 10.9, end: 13.2 },
  ];
  expect(departs(calerVoix(lignes, ecoute, 15, plans))).toEqual([2.48, 4.04, 5.88, 11.08]);
});
test('une voix partie avant son plan garde son vrai début, et chaque réplique sa voix', () => {
  // Le découpage prévu seul laissait « Démarrez, madame ! » un dixième de seconde à l'écran.
  const lignes = [
    "C'était juste un tuyau percé.",
    'Démarrez, madame !',
    "Brando me l'a gardée trois semaines !",
    'Tout le quartier va le savoir.',
  ];
  const ecoute = {
    ...segments(
      [0, 4, "- C'était juste un tuyau percé. Démarrer, madame."],
      [4, 9, '- Brandeau me la gardait trois semaines. Tout le quartier va le savoir.'],
    ),
    levels: niveaux(10, [
      [1.86, 2.96],
      [3.28, 3.92],
      [4.26, 7.24],
      [7.5, 8.58],
    ]),
  };
  const plans = [
    { start: 1.5, end: 3.9 },
    { start: 5.4, end: 8.5 },
  ];
  expect(departs(calerVoix(lignes, ecoute, 10, plans))).toEqual([1.78, 3.2, 4.18, 7.42]);
});
test('un autre texte que celui du scénario ne se range nulle part', () => {
  // Une prise qui dit autre chose reste à réécouter : la caler ferait croire que la voix suit le scénario.
  expect(
    rangerPhrases(casier, segments([0, 5, 'Bonjour à tous les meilleurs étudiants.'], [5, 9, 'Je vais vous parler du train.']), 10),
  ).toBeUndefined();
  // Une courte réplique manque ou devient une autre, même si le reste est juste : une autre voix passerait pour elle.
  for (const dit of ['', ' Allez, viens.']) {
    const ecoute = segments(
      [0, 5, "Votre boîte sonne. J'ai failli tomber dans les pommes."],
      [5, 9, `${dit} Si Octave entend, on est fichus.`],
    );
    expect(rangerPhrases(casier, ecoute, 10)).toBeUndefined();
  }
  expect(rangerPhrases(casier, { text: '' }, 10)).toBeUndefined();
  // Un nombre écrit en chiffres se dit pareil.
  expect(rangerPhrases(['Trente barques.'], segments([1, 3, '30 barques.']), 10).phrases).toEqual([
    { line: 'Trente barques.', start: 1, end: 3 },
  ]);
});
