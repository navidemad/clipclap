import { expect, test } from 'vitest';
import { analyser } from '../src/lib/radar.ts';
import { suites } from '../src/lib/radarLecture.ts';
import { hashtags, hashtagsRepris, jauge, parlant, pepites, reperes, themes, vuesA } from '../src/lib/radarTendances.ts';

const H = 3600000;
const T = Date.parse('2026-03-20T12:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
let suivant = 0;
/** Une vidéo mesurée à chaque âge donné : [[âge en heures, vues], …]. */
function video(auteur, publieeIlYa, mesures, plus = {}) {
  const publication = T - publieeIlYa * H;
  const points = mesures.map(([age, vues]) => [publication + age * H, vues]);
  const [avant, fin] = points.slice(-2).length === 2 ? points.slice(-2) : [undefined, points[0]];
  return {
    points,
    row: {
      auteur,
      video: String(7700000000000000000n + BigInt(++suivant)),
      publication: iso(publication),
      releve: iso(fin[0]),
      vues: fin[1],
      likes: null,
      partages: null,
      ...(avant && { avant: avant[1], depuis: iso(avant[0]) }),
      ...plus,
    },
  };
}
const corpus = (videos) => ({ rows: videos.map((v) => v.row), series: Object.fromEntries(videos.map((v) => [v.row.video, v.points])) });
/** Trois anciennes vidéos ordinaires d'une chaîne : 1 000 vues par tranche de 4 h pendant un jour. */
const habitude = (auteur, vues = 1000) =>
  [100, 150, 200].map((il) =>
    video(
      auteur,
      il,
      [4, 8, 12, 16, 20, 24].map((a) => [a, (a / 4) * vues]),
    ),
  );

test('une vidéo se compare à sa chaîne au même âge, pas au total de vidéos plus anciennes', () => {
  // 4 000 vues à 8 h : moins que les 6 000 finales de ses aînées, mais le double de ce qu'elles faisaient à 8 h.
  const jeune = video('aa', 8, [[8, 4000]]);
  const { rows, series } = corpus([...habitude('aa'), jeune]);
  expect(reperes(rows, series)[jeune.row.video]).toMatchObject({ age: 8, videos: 3 });
  expect(reperes(rows, series)[jeune.row.video].fois).toBeCloseTo(2);
  // Le classement reprend cet écart : avec deux vidéos par chaîne dans le relevé, l’écart restait toujours vide.
  expect(analyser([jeune.row], series)[0].ecart).toBeNull();
  expect(analyser([jeune.row], series, reperes(rows, series))[0].ecart).toBeCloseTo(2);
});

test('une vidéo de référence ne relit pas ses compteurs pour chaque autre vidéo de la chaîne', () => {
  const videos = [...habitude('aa'), ...habitude('aa', 2000)];
  const { rows, series } = corpus(videos);
  let lectures = 0;
  // Compter les accès plutôt que chronométrer le calcul sur la machine de test.
  const points = videos[0].points;
  for (const point of points) {
    const vues = point[1];
    Object.defineProperty(point, 1, {
      get() {
        lectures++;
        return vues;
      },
    });
  }
  expect(reperes(rows, series)[rows[0].video]).toEqual({ age: 24, videos: 5, fois: 0.5 });
  expect(lectures).toBe(points.length);
});

test('sous trois vidéos comparables, pas d’habitude : un seul raté ne fait pas passer la suivante pour une pépite', () => {
  const jeune = video('aa', 8, [[8, 4000]]);
  const { rows, series } = corpus([...habitude('aa').slice(1), jeune]);
  expect(reperes(rows, series)[jeune.row.video]).toBeUndefined();
  // Les vidéos d'une autre chaîne ne comblent pas le manque.
  const autres = corpus([...habitude('aa').slice(1), ...habitude('bb'), jeune]);
  expect(reperes(autres.rows, autres.series)[jeune.row.video]).toBeUndefined();
});

test('un trou dans les relevés donne une valeur inconnue plutôt qu’inventée', () => {
  const pub = T - 100 * H;
  const points = [
    [pub + 4 * H, 1000],
    [pub + 60 * H, 50000],
  ];
  expect(vuesA(points, pub, 5)).toBe(1000);
  expect(vuesA(points, pub, 20)).toBeNull();
  expect(vuesA([], pub, 20)).toBeNull();
  // Entre deux relevés proches, la valeur reste entre les deux compteurs.
  const v = vuesA(
    [
      [pub + 8 * H, 2000],
      [pub + 12 * H, 3000],
    ],
    pub,
    10,
  );
  expect(v).toBeGreaterThan(2000);
  expect(v).toBeLessThan(3000);
});

test('les hashtags de diffusion ne sont pas des thèmes, et accents ou majuscules ne séparent pas le même', () => {
  expect(hashtags('Guerre ! #FYP #pourtoi #Télénovela #telenovela #frutas #viralvideo')).toEqual(['telenovela', 'frutas']);
  expect(hashtags(undefined)).toEqual([]);
});

test('un hashtag conseillé est partagé par plusieurs chaînes : une chaîne prolifique n’impose pas le sien', () => {
  const rows = [
    ...Array.from({ length: 9 }, () => ({ auteur: 'aa', legende: '#maserie #fruitdrama #fyp' })),
    { auteur: 'bb', legende: '#FruitDrama #fruitstory #fyp' },
    { auteur: 'cc', legende: '#fruitstory #fruitstory' },
    { auteur: 'dd', legende: '#fruitstory' },
    { auteur: 'ee' },
  ];
  expect(hashtagsRepris(rows, { aa: 'FR', bb: 'ES-MX', cc: 'EN', dd: 'ES' })).toEqual([
    { hashtag: 'fruitstory', chaines: 3, langues: ['EN', 'ES'] },
    { hashtag: 'fruitdrama', chaines: 2, langues: ['ES', 'FR'] },
  ]);
});

/** Une chaîne ordinaire et une vidéo récente à `fois` fois son habitude, portant `legende`. */
const chaine = (auteur, fois, legende, vues = 1000) => [
  ...habitude(auteur, vues),
  video(
    auteur,
    12,
    [
      [4, 1000 * fois * (vues / 1000)],
      [8, 1800 * fois * (vues / 1000)],
      [12, 3000 * fois * (vues / 1000)],
    ],
    { legende },
  ),
];
const calculer = (videos, lectures = {}) => {
  const { rows, series } = corpus(videos);
  const reps = reperes(rows, series);
  return { rows, series, reps, liste: themes(rows, lectures, reps, T) };
};

test('un thème se juge à l’habitude de chaque chaîne : une grosse chaîne ne fait pas une recette de son hashtag', () => {
  const { liste } = calculer([
    ...chaine('aa', 4, '#trahison'),
    ...chaine('bb', 3, '#trahison'),
    ...chaine('cc', 2, '#trahison'),
    // Cent fois plus de vues, mais rien d'inhabituel pour ces chaînes.
    ...chaine('dd', 1, '#geant', 100000),
    ...chaine('ee', 1, '#geant', 100000),
    ...chaine('ff', 1, '#geant', 100000),
  ]);
  expect(liste.map((t) => t.nom)).toEqual(['#trahison', '#geant']);
  expect(liste[0].fois).toBeCloseTo(3);
  expect(liste[1].fois).toBeCloseTo(1);
});

test('une chaîne prolifique ne fait pas une tendance à elle seule', () => {
  const { liste } = calculer([
    ...chaine('aa', 9, '#saga'),
    ...chaine('aa', 9, '#saga'),
    ...chaine('aa', 9, '#saga'),
    ...chaine('bb', 9, '#saga'),
  ]);
  expect(liste).toEqual([]);
});

test('les idées lues par ChatGPT se regroupent entre chaînes comme les hashtags', () => {
  const videos = ['aa', 'bb', 'cc'].flatMap((a) => chaine(a, 3, undefined));
  const recentes = videos.filter((v) => v.points.length === 3);
  const lectures = Object.fromEntries(recentes.map((v) => [v.row.video, { concept: 'belle-mère voleuse' }]));
  expect(calculer(videos, lectures).liste).toMatchObject([{ type: 'idee', nom: 'Belle-mère voleuse', chaines: 3 }]);
});

test('le rythme compare des parts de chaînes actives, et un petit nombre de chaînes ne fait pas une mode', () => {
  const noms = Array.from({ length: 20 }, (_, i) => `c${String(i).padStart(2, '0')}`);
  const pub = (a, il, legende) => video(a, il, [[4, 1000]], { legende });
  // Moitié des chaînes avant (10), le double ensuite (20). #constant garde la même part, #hasard passe de 0 à 3, #mode de 0 à 8.
  const videos = [
    ...noms.flatMap((a) => habitude(a).slice(1)),
    ...noms.slice(0, 10).map((a, i) => pub(a, 100, i < 4 ? '#constant' : '')),
    ...noms.map((a, i) => pub(a, 20, i < 8 ? '#constant' : i < 11 ? '#hasard' : i < 19 ? '#mode' : '')),
    ...noms.map((a) => pub(a, 250, '')),
  ];
  const rythmes = (v) => Object.fromEntries(calculer(v).liste.map((t) => [t.nom, t.rythme]));
  expect(rythmes(videos)).toEqual({ '#mode': 'monte', '#constant': 'stable', '#hasard': 'stable' });
  // Sans période précédente assez fournie, aucun rythme n'est annoncé.
  expect(rythmes(videos.filter((v) => v.row.publication !== iso(T - 100 * H)))['#mode']).toBeNull();
});

const lignesDuMoment = ({ rows, series, reps }) =>
  analyser(
    rows.filter((x) => Date.parse(x.publication) > T - 72 * H),
    series,
    reps,
  );

test('une pépite dépasse trois fois son habitude, et un thème qui marche ailleurs la fait passer devant', () => {
  const c = calculer([
    ...chaine('aa', 4, '#trahison'),
    ...chaine('bb', 3.5, '#trahison'),
    ...chaine('cc', 2, '#trahison'),
    ...chaine('dd', 6, '#seule'),
    ...chaine('ee', 1, ''),
    ...chaine('ff', 1, ''),
    ...chaine('gg', 1, ''),
  ]);
  const trouvees = pepites(lignesDuMoment(c), c.reps, c.liste);
  // dd fait le plus gros écart, mais rien d'autre ne la confirme ; cc et les ordinaires ne sont pas des pépites.
  expect(trouvees.map((p) => p.ligne.auteur)).toEqual(['aa', 'bb', 'dd']);
  expect(trouvees[0].preuves).toContainEqual({ type: 'theme', texte: '#trahison : ×2,8 aussi chez 2 autres chaînes' });
  expect(trouvees[2].preuves.map((p) => p.type)).not.toContain('theme');
});

test('le succès d’une vidéo ne prouve pas son propre thème', () => {
  // Trois chaînes sur #solo, mais seule aa y dépasse son habitude.
  const c = calculer([...chaine('aa', 8, '#solo'), ...chaine('bb', 1, '#solo'), ...chaine('cc', 1, '#solo')]);
  const [p] = pepites(lignesDuMoment(c), c.reps, c.liste);
  expect(p.ligne.auteur).toBe('aa');
  expect(p.preuves.map((x) => x.type)).not.toContain('theme');
});

test('une vidéo qui s’essouffle n’est plus une pépite, même très au-dessus de son habitude', () => {
  const finie = video('aa', 12, [
    [4, 20000],
    [8, 60000],
    // Encore 2 500 vues/h, plus que toutes les autres : seul son ralentissement l'écarte.
    [12, 70000],
  ]);
  const c = calculer([...habitude('aa'), finie, ...chaine('bb', 1, ''), ...chaine('cc', 1, '')]);
  expect(c.reps[finie.row.video].fois).toBeGreaterThan(3);
  expect(pepites(lignesDuMoment(c), c.reps, c.liste)).toEqual([]);
});

test('une vidéo poussée hors du relevé par les suivantes de sa chaîne reste une pépite, après celles encore mesurées', () => {
  const sortie = chaine('zz', 9, '#seule');
  const c = calculer([...chaine('aa', 4, ''), ...sortie, ...chaine('bb', 1, ''), ...chaine('cc', 1, '')]);
  const id = sortie.at(-1).row.video;
  const lignes = lignesDuMoment(c);
  const trouver = (maintenant) =>
    pepites(
      lignes.filter((l) => l.video !== id),
      c.reps,
      c.liste,
      lignes.filter((l) => l.video === id),
      maintenant,
    ).map((p) => p.ligne.auteur);
  expect(trouver(T)).toEqual(['aa', 'zz']);
  // Son âge continue de courir après sa dernière mesure.
  expect(trouver(T + 61 * H)).toEqual(['aa']);
});

test('à preuves égales, une habitude tirée de cinq vidéos passe devant un plus grand écart tiré de trois', () => {
  const c = calculer([...chaine('aa', 9, ''), ...habitude('bb'), ...chaine('bb', 5, ''), ...chaine('cc', 1, ''), ...chaine('dd', 1, '')]);
  expect(pepites(lignesDuMoment(c), c.reps, c.liste).map((p) => p.ligne.auteur)).toEqual(['bb', 'aa']);
});

test('une suite se retrouve même quand l’épisode adapté est sorti du relevé', () => {
  const un = video('aa', 90, [[24, 5000]], { legende: 'La trahison partie 1' });
  const deux = video('aa', 5, [[4, 5000]], { legende: 'La trahison partie 2' });
  const [l1, l2] = analyser([un.row, deux.row]);
  const adaptees = new Set([un.row.video]);
  const lu = (episode) => ({ resume: '', concept: '', genre: 'autre', avertissements: [], accroche: '', episode });
  const lectures = { [un.row.video]: lu(1), [deux.row.video]: lu(2) };
  expect(suites([l2], lectures, adaptees, new Set())).toEqual([]);
  expect(suites([l2], lectures, adaptees, new Set(), [l1, l2])).toMatchObject([{ episode: 2, reference: { video: un.row.video } }]);
});

test('un thème ordinaire se range à part, mais un thème qui marche mal reste montré : savoir quoi éviter sert aussi', () => {
  const t = (fois, rythme = 'stable') => parlant({ fois, rythme });
  expect([t(1.1), t(0.9), t(2), t(0.5), t(1, 'monte'), t(1, null)]).toEqual([false, false, true, true, true, false]);
});

test('la jauge montre autant une perte de moitié qu’un doublement, et reste dans son cadre', () => {
  expect(jauge(1)).toBe(0);
  expect(jauge(2)).toBe(-jauge(0.5));
  expect(jauge(200)).toBe(1);
  expect(jauge(0)).toBe(-1);
});
