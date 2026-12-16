// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { aAjouter, lireRadar, mesures } from '../scripts/radar/lecture.mjs';

const lien = 'https://api.apify.com/v2/datasets/exemple/items?signature=exemple';
const ligne = {
  auteur: 'exemple',
  video: '7700000000000000001',
  publication: '2026-12-01T10:00:00.000Z',
  releve: '2026-12-01T10:30:00.000Z',
  vues: 10,
  likes: 1,
  commentaires: 0,
  partages: 0,
  favoris: 1,
};
test('une reprise de synchronisation ne compte pas deux fois les mêmes vues', () => {
  const suite = { ...ligne, releve: '2026-12-01T11:30:00.000Z', vues: 42 };
  expect(mesures([suite, ligne, { ...ligne }])).toEqual([ligne, suite]);
  expect(() => mesures([ligne, { ...ligne, vues: 12 }])).toThrow('contradictoires');
});
test('les postes refusent les données privées et les compteurs approximatifs ou absents', () => {
  for (const diff of [{ texte: 'privé' }, { vues: null }, { vues: '3K' }, { video: Number(ligne.video) }, { releve: 'hier' }])
    expect(() => mesures([{ ...ligne, ...diff }])).toThrow();
});
test('la lecture seule ne transporte aucun jeton de compte et ne suit pas de redirection', async () => {
  const requete = vi.fn(async () => Response.json([ligne]));
  for (const url of [lien.replace('apify.com', 'apify.com.example.org'), lien.replace('signature', 'token'), `${lien}&token=x`])
    await expect(lireRadar(url, requete)).rejects.toThrow();
  expect(requete).not.toHaveBeenCalled();
  expect(await lireRadar(lien, requete)).toEqual([ligne]);
  expect(requete).toHaveBeenCalledWith(lien, { redirect: 'error', signal: expect.anything() });
  await expect(
    lireRadar(lien, async () => {
      throw Error(lien);
    }),
  ).rejects.toThrow(/^Lecture impossible\. Vérifie la connexion et la validité du lien\.$/);
});

test('le collecteur ne publie que les compteurs autorisés et reprend après une écriture partielle', () => {
  const auteurs = ['exemple', 'deux', 'trois', 'quatre'];
  const brut = {
    author: ligne.auteur,
    id: ligne.video,
    published: ligne.publication,
    observed: ligne.releve,
    playCount: 10,
    diggCount: 1,
    commentCount: 0,
    shareCount: 0,
    collectCount: 1,
    texte: 'privé',
    run: 'privé',
  };
  const suite = { ...brut, observed: '2026-12-01T11:30:00.000Z' };
  expect(aAjouter([], [brut, brut], auteurs)).toEqual([ligne]);
  expect(aAjouter([ligne], [brut, suite], auteurs)).toEqual([{ ...ligne, releve: suite.observed }]);
  expect(aAjouter([ligne], [brut], auteurs)).toEqual([]);
  expect(() => aAjouter([ligne], [{ ...brut, playCount: 11 }], auteurs)).toThrow('contradictoires');
  expect(() => aAjouter([], [{ ...brut, author: 'hors_liste' }], auteurs)).toThrow('Périmètre');
});
