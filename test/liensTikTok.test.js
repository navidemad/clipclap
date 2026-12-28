import { expect, test } from 'vitest';
import { relierVideos } from '../src/lib/liensTikTok.ts';
import { consigneRetours, retoursSerie } from '../src/lib/retoursTikTok.ts';

const JOUR = 24 * 3600 * 1000;
const le = Date.UTC(2026, 11, 20, 18);
const video = (id, titre, autres = {}) => ({ id, titre, creee: le, duree: 75, vues: 1, likes: 1, commentaires: 1, partages: 1, ...autres });
const film = (key, autres = {}) => ({ key, title: key, at: le - 2 * JOUR, ...autres });
const DESC = 'Tino découvre que la clé de 12 a disparu et soupçonne son propre frère';

test('le texte préparé dans ClipClap suffit, même coupé par TikTok et suivi d’autres hashtags', () => {
  const films = [film('tino', { texte: DESC }), film('citron', { texte: 'Un citron vend sa famille pour une limonade glacée' })];
  expect(relierVideos([video('1', `${DESC.slice(0, 50)} #fruits #drama`)], films)).toEqual({ 1: { film: 'tino', sur: true } });
});
test('les hashtags communs à tous les films ne prouvent rien', () => {
  // Chaque vidéo du compte porte les mêmes : sans cette règle, tout irait au premier film venu, sans rien demander.
  const tags = '#fruits #drama #trahison #pourtoi #serie';
  expect(relierVideos([video('1', tags)], [film('tino', { texte: tags })])).toEqual({});
  expect(relierVideos([video('1', tags)], [film('tino', { texte: tags, duree: 75, publie: le })])[1].sur).toBe(false);
});
test('sans texte commun, la date et la durée posent la question, une seule des deux ne dit rien', () => {
  const v = [video('1', 'Mon chat dort')];
  expect(relierVideos(v, [film('tino', { texte: DESC, duree: 75, publie: le })])).toEqual({ 1: { film: 'tino', sur: false } });
  expect(relierVideos(v, [film('tino', { texte: DESC, duree: 75 })])).toEqual({});
  expect(relierVideos(v, [film('tino', { texte: DESC, publie: le })])).toEqual({});
});
test('un titre seul propose le film, la date ou la durée le confirme', () => {
  const v = [video('1', 'Le garage de Tino, la suite que vous attendiez')];
  const f = (autres) => [film('tino', { title: 'Le garage de Tino', ...autres })];
  expect(relierVideos(v, f({}))).toEqual({ 1: { film: 'tino', sur: false } });
  expect(relierVideos(v, f({ duree: 74 }))[1].sur).toBe(true);
  expect(relierVideos(v, f({ publie: le + JOUR }))[1].sur).toBe(true);
});
test('un film créé après la vidéo, un autre épisode ou un film trop court ne peuvent pas être cette vidéo', () => {
  const v = [video('1', `Épisode 2 : ${DESC}`)];
  expect(relierVideos(v, [film('tino', { texte: DESC, at: le + 1000 })])).toEqual({});
  expect(relierVideos(v, [film('tino', { texte: DESC, serie: { nom: 'Tino', episode: 3 } })])).toEqual({});
  expect(relierVideos(v, [film('tino', { texte: DESC, duree: 40 })])).toEqual({});
  expect(relierVideos(v, [film('tino', { texte: DESC, serie: { nom: 'Tino', episode: 2 } })])[1].sur).toBe(true);
});
test('deux films ou deux vidéos à égalité demandent une confirmation', () => {
  // Une variante garde la description de l'original : choisir au hasard donnerait les chiffres du mauvais film.
  const deux = relierVideos([video('1', DESC)], [film('tino', { texte: DESC }), film('variante', { texte: DESC })]);
  expect(deux[1].sur).toBe(false);
  const republiee = relierVideos([video('1', DESC), video('2', DESC)], [film('tino', { texte: DESC })]);
  expect(Object.values(republiee)).toEqual([{ film: 'tino', sur: false }]);
});
test('la réponse du créateur l’emporte, et libère le film pour l’autre vidéo', () => {
  const videos = [video('1', DESC), video('2', DESC)];
  const films = [film('tino', { texte: DESC })];
  expect(relierVideos(videos, films, { 1: '' })).toEqual({ 1: { sur: true }, 2: { film: 'tino', sur: true } });
  expect(relierVideos(videos, films, { 2: 'tino' })).toEqual({ 2: { film: 'tino', sur: true } });
  // Le film choisi a été supprimé depuis : la vidéo redevient libre.
  expect(relierVideos([video('1', DESC)], films, { 1: 'supprime' })[1]).toEqual({ film: 'tino', sur: true });
});

const analyse = (ecart, autres = {}) => ({
  jours: 7,
  comparees: 8,
  mesures: { partages: { valeur: 1.2, habitude: 3.4, ecart } },
  ...autres,
});
const serie = [
  film('pkg:1', { scenario: 'Le garage' }),
  ...[2, 3, 4, 5].map((episode) => film(`pkg:${episode}`, { serie: { nom: 'Le garage', episode } })),
  film('pkg:x', { serie: { nom: 'Autre série', episode: 1 } }),
];
const liens = Object.fromEntries(serie.map((f) => [`v${f.key.slice(4)}`, { film: f.key, sur: true }]));
const mesurees = Object.fromEntries(Object.keys(liens).map((v) => [v, analyse('bas')]));
const suite = { nom: 'le  garage', episode: 5 };

test('la suite reçoit les trois derniers épisodes publiés de sa série, jamais les suivants ni une autre série', () => {
  expect(retoursSerie(suite, serie, liens, mesurees).map((r) => r.episode)).toEqual([4, 3, 2]);
  // Le premier film ne porte pas le nom de la série : il compte quand même.
  expect(retoursSerie({ ...suite, episode: 2 }, serie, liens, mesurees).map((r) => r.episode)).toEqual([1]);
});
test('un film à confirmer ou sans résultat ne donne aucune consigne', () => {
  const doute = { ...liens, v4: { film: 'pkg:4', sur: false } };
  const attente = { ...mesurees, v3: analyse('bas', { mesures: {}, attente: 'vues' }) };
  expect(retoursSerie(suite, serie, doute, attente).map((r) => r.episode)).toEqual([2, 1]);
});
test('l’IA reçoit des mesures et nos pistes, jamais un texte lu sur TikTok', () => {
  const [r] = retoursSerie(suite, serie, liens, mesurees);
  const texte = consigneRetours([r]);
  expect(texte).toContain('Partages : 1,2 pour 1 000 vues, contre 3,4 d’habitude'.replace(/1 000/, '1 000'));
  expect(texte).toContain('pas des causes prouvées');
  expect(Object.keys(r).sort()).toEqual(['comparees', 'episode', 'essayer', 'garder', 'mesures']);
  expect(consigneRetours([])).toBe('');
});
