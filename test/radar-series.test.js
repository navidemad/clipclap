import { expect, test } from 'vitest';
import { analyser } from '../src/lib/radar';
import { nomEpisode, partiesTexte, pisteSerie, series, tenueTexte } from '../src/lib/radarSeries';

const fin = Date.parse('2026-01-10T12:00:00.000Z');
const H = 3600000;
let n = 0;
const video = (auteur, vues, age, plus = {}) => ({
  auteur,
  video: String(7700000000000000000n + BigInt(++n)),
  publication: new Date(fin - age * H).toISOString(),
  releve: new Date(fin).toISOString(),
  vues,
  likes: 1,
  partages: 0,
  ...plus,
});
const lu = (serie, episode = null) => ({ resume: 'x', concept: 'x', genre: 'fruits', avertissements: [], accroche: '', serie, episode });
const trouver = (cas, points = {}) =>
  series(analyser(cas.map(([v]) => v)), Object.fromEntries(cas.map(([v, l]) => [v.video, l])), points, fin);

test('une série réunit les parties d’une chaîne, jamais celles d’une autre qui raconte la même chose', () => {
  const liste = trouver([
    [video('mx', 400, 20), lu('Appétit criminel', 2)],
    [video('mx', 300, 90), lu('L’appétit criminel', 1)],
    [video('copie', 200, 50), lu('Appétit criminel', 3)],
    [video('mx', 900, 40), lu('')],
  ]);
  expect(liste.map((s) => [s.auteur, s.episodes.map((e) => e.numero)])).toEqual([
    ['mx', [1, 2]],
    ['copie', [3]],
  ]);
});

test('sans numéro, deux vidéos de la même histoire font une série, une seule n’en fait pas', () => {
  const [premiere, seconde] = [video('tv', 10, 55), video('tv', 10, 51)];
  const [s, ...reste] = trouver([
    [seconde, lu('Le bûcheron fluet')],
    [premiere, lu('Le bûcheron fluet')],
    [video('tv', 10, 5), lu('Le mangeur fluet')],
  ]);
  expect(reste).toEqual([]);
  expect(s.episodes.map((e) => e.ligne.video)).toEqual([premiere.video, seconde.video]);
  expect(partiesTexte(s)).toBe('2 vidéos de la même histoire');
  // Publiées le même jour, elles gardent deux noms différents.
  expect(nomEpisode(s.episodes[0])).toMatch(/^8 janv\./);
  expect(nomEpisode(s.episodes[0])).not.toBe(nomEpisode(s.episodes[1]));
});

test('la série la plus vue par partie passe devant, sans qu’un pilote exceptionnel ou une partie d’une heure ne trompe', () => {
  const liste = trouver([
    // Un pilote à 8 M, puis le public part : la médiane le dit, le cumul le cacherait.
    [video('flop', 8_000_000, 90), lu('Feu de paille', 1)],
    [video('flop', 9000, 60), lu('Feu de paille', 2)],
    [video('flop', 7000, 30), lu('Feu de paille', 3)],
    [video('solide', 300_000, 90), lu('Solide', 1)],
    [video('solide', 280_000, 40), lu('Solide', 2)],
    [video('solide', 900, 1), lu('Solide', 3)],
    // Une partie 1 seule ne prouve rien, même très vue ; une série abandonnée non plus ne passe pas devant.
    [video('neuve', 2_000_000, 20), lu('Pilote', 1)],
    [video('vieille', 5_000_000, 400), lu('Terminée', 1)],
    [video('vieille', 5_000_000, 300), lu('Terminée', 2)],
  ]);
  expect(liste.map((s) => [s.nom, s.vues, s.debut])).toEqual([
    ['Solide', 290_000, false],
    ['Feu de paille', 9000, false],
    ['Terminée', 5_000_000, false],
    ['Pilote', 2_000_000, true],
  ]);
});

test('la tenue compare deux parties au même âge, sinon la plus ancienne gagnerait toujours', () => {
  const [a, b] = [video('mx', 900_000, 100), video('mx', 120_000, 13)];
  const points = {
    [a.video]: [
      [fin - 88 * H, 100_000],
      [fin, 900_000],
    ],
    [b.video]: [
      [fin - H, 120_000],
      [fin, 120_000],
    ],
  };
  const cas = [
    [a, lu('S', 1)],
    [b, lu('S', 2)],
  ];
  const [s] = trouver(cas, points);
  expect(s.tenue.age).toBe(12);
  expect(s.tenue.fois).toBeCloseTo(1.2);
  expect(tenueTexte(s.tenue)).toBe('Les vues tiennent : la partie 2 fait ×1,2 les vues de la partie 1, 12 h après leur sortie');
  // Jamais mesurées au même âge : rien à dire plutôt qu'une fausse chute.
  expect(trouver(cas)[0].tenue).toBeNull();
});

test('une partie sortie il y a 8 h n’est jamais comparée « 12 h après sa sortie »', () => {
  // Le relevé de 8 h est assez proche de 12 h pour servir d’estimation, mais la phrase annoncerait un âge que la vidéo n’a pas.
  const [a, b] = [video('mx', 283_000, 22), video('mx', 205_000, 8)];
  const points = {
    [a.video]: [
      [fin - 15 * H, 90_000],
      [fin - 9 * H, 110_000],
      [fin, 283_000],
    ],
  };
  const [s] = trouver(
    [
      [a, lu('S', 1)],
      [b, lu('S', 2)],
    ],
    points,
  );
  expect(s.tenue.age).toBe(6);
  expect(tenueTexte(s.tenue)).toContain('6 h après leur sortie');
});

test('les parties manquantes ne sont pas comblées', () => {
  const parties = (...numeros) => partiesTexte({ episodes: numeros.map((numero) => ({ numero })) });
  expect(parties(1, 2, 3, 4)).toBe('Parties 1 à 4');
  expect(parties(1, 2)).toBe('Parties 1 et 2');
  expect(parties(122, 123, 127, 128)).toBe('Parties 122, 123, 127 et 128');
  expect(parties(1, 2, 3, 4, 5, 6, 9)).toBe('7 parties vues, de la 1 à la 9');
  expect(parties(4)).toBe('Partie 4');
});

test('la consigne passée au projet reste une piste valide, même avec un titre très long', () => {
  // Au-delà de 240 signes, une sauvegarde du projet serait refusée à l'import (studioArchive).
  const e = { numero: 1 };
  expect(pisteSerie({ nom: 'x'.repeat(60) }, e).length).toBeLessThanOrEqual(240);
  expect(pisteSerie({ nom: 'Le Saumon' }, e)).toMatch(/partie 1 d’une série, « Le Saumon ».*question ouverte/);
});
