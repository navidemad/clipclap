// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import { chargerRadar, lireRadar as lire } from '../desktop/src/radar.ts';

const lireRadar = (stockage, coffre, fichier) => lire(stockage, coffre, fichier, chargerRadar);

import {
  aLaUne,
  analyser,
  centiles,
  chaines,
  courbe,
  detailSerie,
  dureeCourse,
  elanSerie,
  etiquetteLangue,
  FILTRES,
  filtrer,
  HORS_FR,
  idVideo,
  languesDuReleve,
  nouvelles,
  progression,
  repartir,
  serieChaine,
  trier,
  verifierRadar,
  vitesses,
  vitesseTexte,
  vuesCourtes,
  vuesEn,
} from '../src/lib/radar.ts';

const mesure = {
  auteur: 'demo',
  video: '7700000000000000001',
  publication: '2026-01-01T10:00:00.000Z',
  releve: '2026-01-01T13:00:00.000Z',
  vues: 190,
  likes: 5,
  partages: 1,
  depuis: '2026-01-01T11:30:00.000Z',
  avant: 100,
};
const radar = { date: mesure.releve, profiles: { demo: 'FR' }, rows: [mesure] };
const lien = 'https://api.apify.com/v2/key-value-stores/demo/records/radar-12345678901234567890123456789012?signature=exemple';
afterEach(() => vi.unstubAllGlobals());

test('un petit compte qui monte passe devant une vidéo populaire sans deuxième point de comparaison', () => {
  const recente = { ...mesure, vues: 3000, avant: undefined, depuis: undefined };
  expect(progression(mesure).taux).toBe(60);
  expect(progression(recente).taux).toBeNull();
  expect(progression({ ...mesure, avant: 200 }).taux).toBeNull();
  expect(progression({ ...mesure, avant: 190 }).taux).toBe(0);
  const [l, r] = analyser([mesure, recente]);
  expect(trier([r, l], 'vitesse')[0].video).toBe(mesure.video);
  expect(trier([l, r], 'vues')[0].video).toBe(recente.video);
});

// Un relevé fictif de 36 vidéos sur 6 chaînes, assez large pour comparer les vidéos entre elles (R05).
const passage = '2026-01-03T12:00:00.000Z';
const heure = (h) => new Date(Date.parse(passage) - h * 3600000).toISOString();
function video(n, auteur, { age = 10, vues = 10000, avant = 6000, likes = 500, partages = 5 } = {}) {
  return {
    auteur,
    video: String(7700000000000000000n + BigInt(n)),
    publication: heure(age),
    releve: passage,
    vues,
    likes,
    partages,
    avant,
    depuis: heure(4),
  };
}
const auteurs = ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'];
const corpus = auteurs.flatMap((a, i) => Array.from({ length: 6 }, (_, j) => video(i * 10 + j, a)));
const profils = Object.fromEntries(auteurs.map((a, i) => [a, i < 3 ? 'FR' : 'ES']));
const releve = { date: passage, profiles: profils, rows: corpus };

test('une vidéo qui accélère se distingue de celle qui vit sur sa lancée, même avec plus de vues', () => {
  // 12 h d'âge, 9 000 vues au relevé précédent (8 h) : 1 125 vues/h en moyenne, puis 5 000 en 4 h.
  const [part, lancee] = analyser([
    video(1, 'aa', { age: 12, vues: 29000, avant: 9000 }),
    video(2, 'bb', { age: 12, vues: 900000, avant: 880000 }),
  ]);
  expect(part.tendance).toBe('accelere');
  expect(part.elan).toBeCloseTo(5000 / 1125);
  // 110 000 vues/h avant, 5 000 vues/h maintenant : elle ralentit malgré son total.
  expect(lancee.tendance).toBe('ralentit');
  expect(analyser([video(3, 'aa', { avant: 10000 })])[0].tendance).toBe('stable');
  expect(analyser([video(4, 'aa', { vues: 9000, avant: 10000 })])[0].tendance).toBe('baisse');
});

test('au-delà d’un million de vues, la vitesse s’affiche comme un ordre de grandeur', () => {
  // TikTok arrondit ces compteurs à 100 000 près : 49 999 vues/h n’a pas cette précision.
  const [grosse] = analyser([video(1, 'aa', { vues: 6100000, avant: 5900000 })]);
  expect(grosse.approx).toBe(true);
  expect(vitesseTexte(grosse)).toBe('≈ 50 k/h');
  expect(vitesseTexte({ vitesse: 19424, approx: false })).toBe('19 424/h');
});

test('sans habitude au même âge, aucun écart : trois jours de vues face à quatre heures ne disent rien', () => {
  const rows = [video(1, 'aa', { age: 60, vues: 60000 }), video(2, 'aa', { vues: 3000 }), video(3, 'aa', { vues: 5000 })];
  expect(analyser(rows).map((l) => l.ecart)).toEqual([null, null, null]);
  expect(analyser(rows, {}, { [rows[0].video]: { fois: 2 } })[0].ecart).toBe(2);
});

test('la tendance se juge face au relevé : quand tout TikTok s’endort ou se réveille, aucune vidéo n’a changé', () => {
  // Toutes les vidéos passent de 1 000 à `apres` vues/h ; la première fait deux fois mieux que les autres.
  const passer = (apres, rows = corpus) => {
    const fin = Date.parse(passage);
    const series = {};
    const vues = rows.map((x, i) => {
      const v = apres * (i === 0 ? 2 : 1) * 4;
      series[x.video] = [
        [fin - 8 * 3600000, 2000],
        [fin - 4 * 3600000, 6000],
        [fin, 6000 + v],
      ];
      return { ...x, avant: 6000, vues: 6000 + v };
    });
    return analyser(vues, series);
  };
  for (const apres of [300, 1000, 3000]) {
    const [une, ...autres] = passer(apres);
    expect(une.tendance, `${apres} vues/h`).toBe('accelere');
    expect(new Set(autres.map((l) => l.tendance)), `${apres} vues/h`).toEqual(new Set(['reguliere']));
  }
  // Trop peu de vidéos pour connaître le rythme du moment : l'élan se lit seul.
  expect(passer(300, corpus.slice(0, 6))[1].tendance).toBe('ralentit');
});

test('au-delà d’un million, un compteur figé quatre heures par l’arrondi n’est pas une vidéo à l’arrêt', () => {
  const fin = Date.parse(passage);
  const suite = (vues) => vues.map((v, i) => [fin - (vues.length - 1 - i) * 4 * 3600000, v]);
  const lire = (vues) => {
    const x = video(1, 'aa', { age: 40, vues: vues.at(-1), avant: vues.at(-2) });
    return analyser([x], { [x.video]: suite(vues) })[0];
  };
  // 200 000 vues en 24 h, arrivées par à-coups : 8 333 vues/h, ni 0 ni 25 000.
  const figee = lire([1_900_000, 1_900_000, 2_000_000, 2_000_000, 2_100_000, 2_100_000, 2_100_000]);
  expect(figee.vitesse).toBeCloseTo(200_000 / 24);
  expect(figee.tendance).toBe('reguliere');
  // Un gain bien plus grand que le pas se lit sur le dernier intervalle, sans moyenne qui le retarderait.
  expect(lire([1_900_000, 2_000_000, 2_600_000]).vitesse).toBe(150_000);
  expect(lire([2_100_000, 2_100_000, 2_100_000, 2_100_000, 2_100_000, 2_100_000, 2_100_000]).tendance).toBe('stable');
});

test('sans corpus comparable, aucun score : le tri brut ne prétend pas départager', () => {
  expect(analyser(corpus.slice(0, 29)).every((l) => l.score === null)).toBe(true);
  expect(analyser(corpus).every((l) => l.score !== null)).toBe(true);
  // Les ex æquo partagent le même rang centile.
  expect(centiles([1, 2, 2, 3])).toEqual([0, 50, 50, 100]);
});

test('même avec assez de vidéos pour un score, l’archive conserve les signaux sans classer des relevés différents', () => {
  const lignes = analyser(corpus);
  expect(lignes.some((l) => l.score !== null)).toBe(true);
  expect(analyser(corpus, {}, {}, 'archive')).toEqual(lignes.map((l) => ({ ...l, score: null, raisons: [] })));
});

test('les trois choix du moment : une vidéo par chaîne, ni déjà adaptée ni en perte de vitesse', () => {
  const rows = corpus.map((x, i) => (i < 2 ? { ...x, vues: 80000 + i, avant: 20000 } : x));
  const lignes = analyser(rows);
  const choix = aLaUne(lignes, new Set());
  expect(choix).toHaveLength(3);
  expect(new Set(choix.map((l) => l.auteur)).size).toBe(3);
  expect(choix[0].auteur).toBe('aa');
  expect(aLaUne(lignes, new Set([choix[0].video])).some((l) => l.video === choix[0].video)).toBe(false);
});

test('une pépite passe devant un meilleur score, mais une vidéo de quatre jours ne s’adapte plus « maintenant »', () => {
  const rows = corpus.map((x, i) =>
    i < 6 ? { ...x, vues: 90000, avant: 20000 } : i === 6 ? { ...x, publication: heure(96), vues: 99000 } : x,
  );
  const lignes = analyser(rows);
  const pepite = lignes[12];
  expect(aLaUne(lignes, new Set())[0].auteur).toBe('aa');
  const choix = aLaUne(lignes, new Set(), [lignes[6].video, pepite.video]);
  expect(choix.map((l) => l.auteur).slice(0, 2)).toEqual([pepite.auteur, 'aa']);
  expect(choix).not.toContain(lignes[6]);
});

test('filtres : langue, période de publication et vidéos déjà adaptées', () => {
  const rows = [...corpus.slice(0, 5), video(90, 'ee', { age: 100 })];
  const lignes = analyser(rows);
  const tout = { langue: '', recherche: '', periode: 'tout', masquerAdaptees: false };
  expect(filtrer(lignes, releve, { ...tout, langue: 'ES' }, new Set()).map((l) => l.auteur)).toEqual(['ee']);
  expect(filtrer(lignes, releve, { ...tout, periode: '3j' }, new Set())).toHaveLength(5);
  expect(filtrer(lignes, releve, { ...tout, recherche: '@ee' }, new Set())).toHaveLength(1);
  expect(filtrer(lignes, releve, { ...tout, masquerAdaptees: true }, new Set([rows[0].video]))).toHaveLength(5);
});

test('la recherche trouve un sujet dans la légende ou le résumé, et « Hors FR » écarte seulement le français', () => {
  const rows = [{ ...corpus[0], legende: 'Le secret du MARIÉ' }, { ...corpus[18], legende: 'La boda' }, video(90, 'aa', { age: 100 })];
  const lignes = analyser(rows);
  const f = { ...FILTRES, periode: 'tout', masquerAdaptees: false };
  const lus = { [rows[1].video]: { genre: 'fruits', resume: 'Un mariage tourne mal.', concept: 'mariage secret' } };
  const trouver = (plus, nouvelles) => filtrer(lignes, releve, { ...f, ...plus }, new Set(), lus, nouvelles).map((l) => l.video);
  expect(trouver({ recherche: 'marie' })).toEqual([rows[0].video]);
  expect(trouver({ recherche: 'Mariage secret' })).toEqual([rows[1].video]);
  // ChatGPT écrit la même idée avec ou sans article : cliquer sur le thème ne doit pas ouvrir une liste vide.
  expect(trouver({ recherche: 'Le mariage-secret' })).toEqual([rows[1].video]);
  // Un signe seul n'est pas une idée.
  expect(trouver({ recherche: '…' })).toEqual([]);
  expect(trouver({ langue: HORS_FR })).toEqual([rows[1].video]);
  // Une chaîne qui entre au relevé apporte des vidéos déjà anciennes : elles sont nouvelles malgré les « 3 jours ».
  expect(trouver({ periode: '3j', nouvelles: true }, new Set([rows[2].video]))).toEqual([rows[2].video]);
});

test('les vidéos à l’arrêt et les vieux premiers relevés passent sous le classement', () => {
  const lignes = analyser([
    video(1, 'aa'),
    video(2, 'aa', { avant: 10000 }),
    { ...video(3, 'aa', { age: 2 }), avant: undefined, depuis: undefined },
    { ...video(4, 'aa', { age: 30 }), avant: undefined, depuis: undefined },
  ]);
  const { vives, repliees } = repartir(lignes);
  expect(vives.map((l) => l.video.slice(-1))).toEqual(['1', '3']);
  expect(repliees.map((l) => l.video.slice(-1))).toEqual(['2', '4']);
});

test('un succès sorti du relevé se classe par ses vues, jamais par une vitesse qui date', () => {
  const [lente, arretee, sortie] = analyser([
    video(1, 'aa'),
    video(2, 'aa', { avant: 10000 }),
    video(3, 'aa', { age: 80, vues: 4_700_000, avant: 4_500_000 }),
  ]);
  const sorties = new Set([sortie.video]);
  // Sa vitesse d'il y a trois jours la placerait devant tout ce qui monte aujourd'hui.
  expect(trier([sortie, arretee, lente], 'vitesse', sorties)).toEqual([lente, arretee, sortie]);
  expect(trier([lente, arretee, sortie], 'vues', sorties)[0]).toBe(sortie);
  // Sans nouvelle mesure, rien ne dit qu'elle est à l'arrêt : la replier la ferait disparaître à nouveau.
  const figee = { ...sortie, vitesse: 0, tendance: 'stable' };
  expect(repartir([lente, arretee, figee], sorties)).toEqual({ vives: [lente, figee], repliees: [arretee] });
});

test('chaque chaîne suivie apparaît, même sans vidéo dans le relevé', () => {
  const data = { ...releve, profiles: { ...profils, zz: 'PT' } };
  const liste = chaines(analyser(corpus), data);
  expect(liste).toHaveLength(7);
  expect(liste.at(-1)).toMatchObject({ auteur: 'zz', videos: 0, meilleure: null, derniere: null });
  expect(liste[0].vitesse).toBe(6000);
});

test('un projet reconnaît sa vidéo TikTok d’origine, quelle que soit la forme du lien', () => {
  expect(idVideo('https://www.tiktok.com/@a.b/video/7700000000000000001?lang=fr')).toBe('7700000000000000001');
  expect(idVideo('https://vm.tiktok.com/ZMabc/')).toBeUndefined();
});
test('les liens TikTok proviennent de profils et vidéos valides, sans doublons ni mesures impossibles', () => {
  for (const diff of [{ auteur: '../x' }, { video: '?id=x' }, { depuis: mesure.releve }, { vues: -1 }, { likes: '1K' }])
    expect(() => verifierRadar({ ...radar, rows: [{ ...mesure, ...diff }] })).toThrow();
  expect(() => verifierRadar({ ...radar, rows: [mesure, mesure] })).toThrow();
});
test('seul un relevé valide remplace l’accès chiffré, sans redirection ni jeton de compte', async () => {
  const stockage = { lire: () => ({}), ecrire: vi.fn() };
  const coffre = { encryptStringAsync: async () => Buffer.from('chiffré'), decryptStringAsync: async () => ({ result: lien }) };
  const get = vi.fn(async () => Response.json(radar));
  vi.stubGlobal('fetch', get);
  expect(await lireRadar(stockage, coffre)).toBeNull();
  for (const autre of [lien.replace('.com', '.com.example.org'), lien.replace('signature', 'token'), `${lien}&token=x`, {}])
    await expect(lireRadar(stockage, coffre, autre)).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
  get.mockResolvedValueOnce(Response.json({})).mockRejectedValueOnce(Error(lien));
  for (let i = 0; i < 2; i++) await expect(lireRadar(stockage, coffre, lien)).rejects.toThrow(/^Lecture du Radar impossible$/);
  expect(stockage.ecrire).not.toHaveBeenCalled();
  expect(await lireRadar(stockage, coffre, lien)).toEqual(radar);
  expect(stockage.ecrire).toHaveBeenCalledWith({ accesRadar: Buffer.from('chiffré').toString('base64') });
  expect(await lireRadar({ ...stockage, lire: () => ({ accesRadar: 'AAAA' }) }, coffre)).toEqual(radar);
  expect(get).toHaveBeenCalledWith(lien, { redirect: 'error', signal: expect.anything() });
});

const h = (n) => n * 3600000;
test('avec l’historique, l’élan compare les deux dernières vitesses plutôt que la moyenne depuis la publication', () => {
  // 1 000 vues/h puis 3 000 vues/h : elle accélère, même si sa moyenne depuis la publication est élevée.
  const points = [
    [h(0), 1000],
    [h(4), 5000],
    [h(8), 17000],
  ];
  expect(vitesses(points)).toEqual([1000, 3000]);
  expect(elanSerie(points)).toBe(3);
  // Lancée très fort (3 000 vues/h de moyenne en 5 h), elle semble ralentir à 500 vues/h…
  const x = video(1, 'aa', { age: 9, vues: 17000, avant: 15000 });
  expect(analyser([x])[0].tendance).toBe('ralentit');
  // … mais l’historique montre qu’elle repart : 400 puis 500 vues/h.
  const reprise = [
    [h(0), 13400],
    [h(4), 15000],
    [h(8), 17000],
  ];
  expect(analyser([x], { [x.video]: reprise })[0].tendance).toBe('accelere');
  // Un seul intervalle connu : retour à la comparaison avec la moyenne précédente.
  expect(elanSerie(points.slice(1))).toBeNull();
});

test('une baisse de compteur coupe la série : on ne calcule pas une vitesse à travers une correction', () => {
  expect(
    vitesses([
      [h(0), 100],
      [h(1), 500],
      [h(2), 300],
      [h(3), 600],
    ]),
  ).toEqual([300]);
});

test('la courbe occupe tout le cadre, du premier au dernier relevé, et reste vide sous deux points', () => {
  expect(courbe([[h(0), 5]], 100, 20)).toBe('');
  expect(
    courbe(
      [
        [h(0), 10],
        [h(2), 30],
      ],
      100,
      20,
    ),
  ).toBe('2.0,18.0 98.0,2.0');
});

test('une chaîne ne gagne que les vues réellement gagnées, pas celles d’une vidéo qui apparaît', () => {
  const ancienne = [
    [h(0), 1000],
    [h(4), 1500],
    [h(8), 1700],
  ];
  const nouvelle = [[h(8), 900000]];
  expect(serieChaine([ancienne, nouvelle])).toEqual([
    [h(4), 500],
    [h(8), 700],
  ]);
});

test('légende, durée et commentaires du collecteur sont facultatifs, mais jamais du code ni des valeurs absurdes', () => {
  const avec = { ...mesure, legende: '<img src=x onerror=alert(1)> Partie 2 🍋', duree: 151, commentaires: 42 };
  expect(verifierRadar({ ...radar, rows: [avec] }).rows[0].legende).toBe(avec.legende);
  expect(verifierRadar({ ...radar, rows: [{ ...mesure, commentaires: null }] })).toBeTruthy();
  // L'accroche venue du collecteur est du texte borné, jamais interprété.
  expect(verifierRadar({ ...radar, rows: [{ ...mesure, accroche: '<b>¡Hola!</b>' }] }).rows[0].accroche).toBe('<b>¡Hola!</b>');
  for (const diff of [
    { legende: 'x'.repeat(2201) },
    { legende: 3 },
    { accroche: 'x'.repeat(281) },
    { accroche: ['x'] },
    { duree: 0 },
    { duree: 1.5 },
    { duree: 7200 },
    { commentaires: -1 },
  ])
    expect(() => verifierRadar({ ...radar, rows: [{ ...mesure, ...diff }] })).toThrow();
});

test('les commentaires complètent le score quand le collecteur les fournit', () => {
  const rows = corpus.map((x, i) => ({ ...x, commentaires: i === 0 ? 400 : 10 }));
  const avec = analyser(rows)[0];
  expect(avec.commentaire).toBe(40);
  expect(avec.raisons).toContain('Très commentée');
  expect(analyser(corpus)[0].commentaire).toBeNull();
});

test('la fiche détaille le gain et la vitesse de chaque relevé', () => {
  expect(
    detailSerie([
      [h(0), 100],
      [h(2), 300],
      [h(4), 250],
    ]),
  ).toEqual([
    { t: h(0), vues: 100, gain: null, vitesse: null },
    { t: h(2), vues: 300, gain: 200, vitesse: 100 },
    { t: h(4), vues: 250, gain: -50, vitesse: null },
  ]);
});

test('« X vues en Y h » se lit d’un coup d’œil et n’annonce jamais plus que le compteur', () => {
  // Arrondi vers le bas : 999 999 vues ne deviennent pas « 1 000 k », ni 6 690 000 « 6,7 M ».
  expect(vuesCourtes(6_690_000)).toBe('6,6 M');
  expect(vuesCourtes(999_999)).toBe('999 k');
  expect(vuesCourtes(9_390)).toBe('9,3 k');
  expect(vuesCourtes(10_000)).toBe('10 k');
  expect(vuesCourtes(950)).toBe('950');
  expect(vuesCourtes(1_000_000)).toBe('1 M');
  // En heures jusqu'à trois jours, pour comparer 19 h et 66 h ; au-delà, en jours.
  expect(vuesEn({ vues: 6_600_000, heures: 19.9 })).toBe('6,6 M vues en 19 h');
  expect(vuesEn({ vues: 496_000, heures: 66.5 })).toBe('496 k vues en 66 h');
  expect(vuesEn({ vues: 68_900, heures: 900 })).toBe('68 k vues en 37 j');
  expect(dureeCourse(0.2)).toBe('12 min');
  expect(dureeCourse(0.001)).toBe('1 min');
});

test('le relevé accepte d’autres langues et un pays visé, mais refuse un code inconnu', () => {
  const avec = (code) => ({ ...radar, profiles: { demo: code } });
  for (const code of ['RO', 'DE', 'AR-MA', 'ES-MX', 'EN-US']) expect(() => verifierRadar(avec(code))).not.toThrow();
  // Langue absente de la liste, casse, séparateur ou pays qui n'existe pas : tout le relevé est refusé.
  for (const code of ['XX', 'es', 'ES-mx', 'ES_MX', 'ES-QQ', 'ES-MX-1', ''])
    expect(() => verifierRadar(avec(code)), code).toThrow('Relevé invalide');
});

test('le pays visé précise le public sans séparer la langue, pour le filtre comme pour l’affichage', () => {
  expect(etiquetteLangue('ES-MX')).toBe('ES · Mexique');
  expect(etiquetteLangue('RO')).toBe('RO');
  expect(etiquetteLangue(undefined)).toBe('');
  const profiles = { mx: 'ES-MX', us: 'ES-US', br: 'PT-BR', ro: 'RO', fr: 'FR', de: 'DE' };
  // Le français d'abord, puis la langue la plus suivie.
  expect(languesDuReleve(profiles)).toEqual(['FR', 'ES', 'DE', 'PT', 'RO']);
  const rows = Object.keys(profiles).map((auteur, i) => ({ ...mesure, auteur, video: `77000000000000009${i}` }));
  const data = { ...radar, profiles, rows };
  const tout = { ...FILTRES, periode: 'tout', masquerAdaptees: false };
  expect(filtrer(analyser(rows), data, { ...tout, langue: 'ES' }, new Set()).map((l) => l.auteur)).toEqual(['mx', 'us']);
});

test('n’est nouveau que ce que le Studio a reçu après la visite précédente, et rien à la toute première visite', () => {
  const apparitions = { a: 100, b: 200, c: 300 };
  expect([...nouvelles(apparitions, 200)]).toEqual(['c']);
  // Première visite : tout serait nouveau, le repère ne dirait plus rien.
  expect(nouvelles(apparitions, null).size).toBe(0);
  const rows = ['a', 'b'].map((auteur, i) => ({ ...mesure, auteur, video: `77000000000000008${i}` }));
  const data = { ...radar, profiles: { a: 'FR', b: 'FR' }, rows };
  const f = { ...FILTRES, periode: 'tout', masquerAdaptees: false, nouvelles: true };
  expect(filtrer(analyser(rows), data, f, new Set(), {}, new Set([rows[1].video])).map((l) => l.auteur)).toEqual(['b']);
  expect(filtrer(analyser(rows), data, { ...f, nouvelles: false }, new Set(), {}, new Set([rows[1].video]))).toHaveLength(2);
});
