import { expect, test } from 'vitest';
import { enteteSerie } from '../src/lib/catalogue';
import { mdToHtml, parsePackage } from '../src/lib/parse';
import { episodeSuivant, inscrireSerie, nomDeSerie, numeroter, placerFilm, placeSeule, seriesDuStudio } from '../src/lib/serie';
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

test('le moteur lit la série comme la page, sans DOM, même après un changement de place', () => {
  const html = mdToHtml(fixture('conforme'));
  const bible = { ...episodeSuivant(parsePackage(html)), nom: 'L’été & <co>', episode: 4 };
  const inscrit = inscrireSerie(html, bible);
  const lu = ({ nom, episode } = {}) => ({ nom, episode });
  expect(enteteSerie(inscrit)).toEqual({ nom: 'L’été & <co>', episode: 4 });
  expect(enteteSerie(inscrit)).toEqual(lu(parsePackage(inscrit).serie));
  const place = placerFilm(inscrit, { nom: 'Hiver', episode: 9 });
  expect(enteteSerie(place)).toEqual({ nom: 'Hiver', episode: 9 });
  expect(parsePackage(place).scenes).toEqual(parsePackage(inscrit).scenes);
  expect(enteteSerie(placerFilm(html, { nom: 'Hiver', episode: 1 }))).toEqual({ nom: 'Hiver', episode: 1 });
  // Séparé, le film perd son lien, pas l'histoire ni les secrets écrits pour sa suite.
  const seul = placerFilm(place, {});
  expect(enteteSerie(seul)).toEqual({});
  expect(parsePackage(seul).serie.faits).toBe(parsePackage(inscrit).serie.faits);
});

test('un numéro de partie écrit par l’IA suit la nouvelle place : l’affiche garderait sinon l’ancien', () => {
  const html = mdToHtml(fixture('miniature'));
  expect(enteteSerie(html).episode).toBe(2);
  const place = parsePackage(placerFilm(html, { nom: 'La clé', episode: 1 }));
  expect(place.serie.episode).toBe(1);
  expect(place.meta.join('|')).not.toMatch(/Partie 2/);
});

// Les numéros sont déjà dessinés sur les affiches : ajouter un film à la fin ne doit en changer aucun.
test('relier garde les numéros des épisodes en place et ne renumérote que ce que l’ordre impose', () => {
  const [e1, e3, e3bis] = [1, 3, 3].map((episode, i) => film(`e${i}`, 'x', { nom: 'Tino', episode }));
  const ajout = film('n', 'x', { episode: 7 });
  const serie = [e1, e3, e3bis];
  expect(numeroter([...serie, ajout], serie)).toEqual([1, 3, 3, 4]);
  expect(numeroter([ajout, ...serie], serie)).toEqual([1, 2, 3, 3]);
  expect(numeroter([e3, e3bis, e1, ajout], serie)).toEqual([1, 1, 2, 3]);
  expect(numeroter([film('a', 'x', { episode: 1 }), film('b', 'y', { episode: 1 })])).toEqual([1, 2]);
});

test('le nom proposé est la partie commune des titres, sinon le premier titre', () => {
  expect(nomDeSerie('Le garage de Tino : Viré', 'Le garage de Tino : Embauché')).toBe('Le garage de Tino');
  expect(nomDeSerie('Viré : la suite', 'La fuite')).toBe('Viré : la suite');
});

test('le film qui a donné son nom à la série peut la quitter sans la rejoindre aussitôt', () => {
  const origine = film('1', 'Viré', { nom: 'Viré', episode: 1 });
  const suites = [film('2', 'La fuite', { nom: 'Viré', episode: 2 }), film('3', 'Le procès', { nom: 'Viré', episode: 3 })];
  const place = placeSeule(origine, [origine, ...suites]);
  expect(cles([{ ...origine, serie: place }, ...suites])).toEqual([['Viré', ['pkg:2', 'pkg:3']]]);
  // Une vidéo dont le titre est libre redevient un film sans série.
  expect(placeSeule(suites[0], [origine, ...suites])).toEqual({});
});

// Deux films reliés après coup ont été écrits séparément : sans ce rappel, la suite contredirait le premier.
test('la suite de films reliés après coup connaît l’histoire de tous les épisodes, sans répéter une histoire déjà cumulée', () => {
  const html = mdToHtml(fixture('conforme'));
  const film = (titre, episode, change) => {
    const p = parsePackage(placerFilm(html, { nom: 'Tino', episode }));
    return { ...p, title: titre, scenes: p.scenes.map((s, i) => ({ ...s, change: i ? '' : change, title: i ? s.title : '' })) };
  };
  const un = film('Viré', 1, 'Tino est viré');
  const deux = film('Embauché', 2, 'Tino retrouve un garage');
  const trois = film('Accusé', 3, 'Tino est accusé');
  const { faits, episode } = episodeSuivant(trois, [un, deux]);
  expect(episode).toBe(4);
  expect(['viré', 'garage', 'accusé'].map((mot) => faits.indexOf(mot))).toEqual(
    ['viré', 'garage', 'accusé'].map((mot) => faits.indexOf(mot)).sort((a, b) => a - b),
  );
  for (const mot of ['est viré', 'un garage', 'est accusé']) expect(faits).toContain(mot);
  // L’épisode 2 porte déjà l’histoire du premier : la rappeler encore la ferait compter deux fois.
  const cumule = { ...deux, serie: { ...deux.serie, faits: 'Viré puis embauché' } };
  expect(episodeSuivant(trois, [un, cumule]).faits).not.toContain('Tino est viré');
  expect(episodeSuivant({ ...trois, serie: { ...trois.serie, faits: 'Tout est dit' } }, [un, deux]).faits).toBe('Tout est dit');
});
