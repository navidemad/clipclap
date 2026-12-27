import { expect, test } from 'vitest';
import { enteteSerie } from '../src/lib/catalogue';
import { mdToHtml, parsePackage } from '../src/lib/parse';
import { episodeSuivant, inscrireSerie, nommerSerie, seriesDuStudio } from '../src/lib/serie';
import { fixture } from './load';

const film = (key, scenario, serie, at = 0) => ({ key: `pkg:${key}`, scenario, serie, at });
const cles = (projets) => seriesDuStudio(projets).map((s) => [s.nom, s.episodes.map((e) => e.key)]);

test('les épisodes d’une même série se suivent dans l’ordre des numéros, puis des variantes', () => {
  const projets = [
    film('3', 'Le procès', { nom: 'Tino', episode: 3 }, 1),
    film('2b', 'Variante', { nom: 'tino ', episode: 2 }, 5),
    film('2', 'La fuite', { nom: 'Tino', episode: 2 }, 2),
    film('1', 'Viré', { nom: 'Tino', episode: 1 }, 9),
    film('x', 'Sans rapport', {}, 3),
  ];
  expect(cles(projets)).toEqual([['Tino', ['pkg:1', 'pkg:2', 'pkg:2b', 'pkg:3']]]);
  // Un seul épisode ne fait pas une série : le film s'ouvre directement.
  expect(cles(projets.slice(0, 1))).toEqual([]);
});

// Le premier film ne sait pas qu'il a lancé une série. Un lien deviné à tort mêlerait deux histoires et bloquerait un nom.
test('le film d’origine rejoint sa série par son titre et son numéro, jamais dans le doute', () => {
  const suite = film('2', 'La fuite', { nom: 'Viré', episode: 2 });
  expect(cles([suite, film('1', 'Viré', {})])).toEqual([['Viré', ['pkg:1', 'pkg:2']]]);
  expect(cles([suite, film('1', 'Viré', {}), film('1b', 'Viré', {})])).toEqual([]);
  expect(cles([suite, film('4', 'Viré', { episode: 4 })])).toEqual([]);
  expect(cles([film('3', 'La fuite', { nom: 'Viré', episode: 3 }), film('1', 'Viré', {})])).toEqual([]);
});

test('le moteur lit la série comme la page, sans DOM, même après un changement de nom', () => {
  const html = mdToHtml(fixture('conforme'));
  const bible = { ...episodeSuivant(parsePackage(html)), nom: 'L’été & <co>', episode: 4 };
  const inscrit = inscrireSerie(html, bible);
  const lu = ({ nom, episode } = {}) => ({ nom, episode });
  expect(enteteSerie(inscrit)).toEqual({ nom: 'L’été & <co>', episode: 4 });
  expect(enteteSerie(inscrit)).toEqual(lu(parsePackage(inscrit).serie));
  const renomme = nommerSerie(inscrit, 'Hiver', 9);
  // Le numéro déjà écrit reste ; seul un premier épisode qui n'en avait pas le reçoit.
  expect(enteteSerie(renomme)).toEqual({ nom: 'Hiver', episode: 4 });
  expect(parsePackage(renomme).scenes).toEqual(parsePackage(inscrit).scenes);
  expect(enteteSerie(nommerSerie(html, 'Hiver', 1))).toEqual(lu(parsePackage(nommerSerie(html, 'Hiver', 1)).serie));
});
