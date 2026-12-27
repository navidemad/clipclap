// @vitest-environment node
/* Le relevé d'Higgsfield ne détaille pas chaque vidéo. Un partage hasardeux afficherait un faux coût réel,
   pire que le prix accepté : dans le doute, rien ne doit être rendu. */
import { expect, test } from 'vitest';
import { coutsReels, identifier, lireReleve } from '../desktop/src/couts.ts';

const chemins = { wan: '/alibaba/happy-wan', magi: '/sand/magi-2' };
const le = (heure) => Date.parse(`2026-12-${heure}Z`);
const ligne = (sortie, usd, plus) => ({ sortie, usd, moteur: 'wan', ...plus });
const trace = (heure, plus) => ({ suivi: 'https://api.higgsfield.ai/requests/x/status', le: le(heure), ...plus });
const prete = (heure, usd, plus) => trace(heure, { usd, modele: 'wan', fin: 'prete', ...plus });
const heure = (bucket, quantity, cost, plus) => ({
  bucket: `2026-12-${bucket}:00:00`,
  results: [
    { model: 'alibaba/happy-wan/reference-to-video', unit: 'generation', quantity, unit_price: '0', cost, currency: 'USD', ...plus },
  ],
});
const releve = (...time_series) => lireReleve({ time_series });
const calculer = (lignes, traces, r, tentatives = []) => coutsReels(lignes, identifier(lignes, tentatives), traces, r, chemins);

// Relevé et débits réels des 23 et 27 décembre 2026, pendant la promotion de 55 %. L'historique affichait 0,27, 0,45 et 0,68 $.
test('un film d’avant cette version retrouve les montants débités, vidéo par vidéo', () => {
  const lignes = [0.6, 0.6, 0.6, 0.6, 1, 1, 1.5, 1, 0.6, 0.6].map((usd, i) => ligne(`video:${Math.max(i, 1)}`, usd));
  const heures = ['02:36', '02:53', '03:12', '03:17', '03:21', '03:27', '03:33', '03:42', '03:49', '03:54'];
  const traces = Object.fromEntries(heures.map((h, i) => [`t${i}`, trace(`27T${h}:00`)]));
  const tentatives = lignes.map((l, i) => ({ id: `t${i}`, tache: l.sortie.replace('video', 'vid') }));
  const r = releve(heure('23T18', '1', '0.1350'), heure('27T02', '2', '0.5400'), heure('27T03', '8', '3.1050'));
  expect(calculer(lignes, traces, r, tentatives)).toEqual([0.27, 0.27, 0.27, 0.27, 0.45, 0.45, 0.675, 0.45, 0.27, 0.27]);
  // Une tentative de trop pour la scène 1 : impossible de savoir laquelle est dans le bilan.
  const flou = calculer(lignes, traces, r, [...tentatives, { id: 't99', tache: 'vid:1' }]);
  expect(flou.slice(0, 2)).toEqual([null, null]);
});

test('une vidéo faite ailleurs, un relevé en retard ou une vidéo sans réponse laissent le coût inconnu', () => {
  const lignes = [ligne('video:1', 0.6, { id: 'a' })];
  const traces = { a: prete('27T10:00:00', 0.6) };
  expect(calculer(lignes, traces, releve(heure('27T10', '1', '0.27')))).toEqual([0.27]);
  expect(calculer(lignes, traces, releve(heure('27T10', '2', '0.54')))).toEqual([null]);
  expect(calculer(lignes, traces, releve())).toEqual([null]);
  // Un autre film attend encore sa vidéo, qui peut déjà être celle que compte le relevé.
  expect(calculer(lignes, { ...traces, b: { ...prete('27T10:05:00', 1), fin: undefined } }, releve(heure('27T10', '1', '0.45')))).toEqual([
    null,
  ]);
  // Plus cher que le prix accepté : ce n'est pas la même vidéo.
  expect(calculer(lignes, traces, releve(heure('27T10', '1', '1.00')))).toEqual([null]);
  // Happy Wan Prime est un autre modèle, avec un autre tarif.
  expect(calculer(lignes, traces, releve(heure('27T10', '1', '0.27', { model: 'alibaba/happy-wan-prime/reference-to-video' })))).toEqual([
    null,
  ]);
});

test('les autres films comptent dans l’heure, une vidéo refusée non', () => {
  const traces = {
    a: prete('27T10:00:00', 0.6),
    autreFilm: prete('27T10:20:00', 1),
    refusee: prete('27T10:30:00', 1.5, { fin: 'nulle' }),
  };
  expect(calculer([ligne('video:1', 0.6, { id: 'a' })], traces, releve(heure('27T10', '2', '0.72')))).toEqual([0.27]);
});

test('une vidéo commandée à la fin d’une heure se retrouve par la journée', () => {
  const traces = { a: prete('27T11:00:01', 0.6), b: prete('27T11:30:00', 0.6) };
  const lignes = [ligne('video:1', 0.6, { id: 'a' }), ligne('video:2', 0.6, { id: 'b' })];
  expect(calculer(lignes, traces, releve(heure('27T10', '1', '0.27'), heure('27T11', '1', '0.27')))).toEqual([0.27, 0.27]);
});

test('un relevé de forme inconnue est refusé, jamais lu comme zéro', () => {
  for (const r of [{}, { time_series: [{ bucket: 'x', results: [] }] }, { time_series: [heure('27T10', '1', '')] }])
    expect(() => lireReleve(r)).toThrow(/illisible/);
  expect(() => releve(heure('27T10', '1', '0.27', { currency: 'EUR' }))).toThrow(/illisible/);
});
