import { expect, test } from 'vitest';
import { bibliotheque, catalogue, conseils, lienSon, repere, retenirSon, sonImporte, suggestions } from '../src/lib/musiques';

test('une restauration garde les favoris et le choix de chaque film sans accepter un titre inconnu', () => {
  const [a, b] = catalogue;
  expect(bibliotheque({ favoris: [a.id, 'absent'], films: { film: b.id } })).toMatchObject({ favoris: [a.id], films: { film: b.id } });
  expect(new Set(catalogue.map((s) => s.id)).size).toBeGreaterThanOrEqual(30);
  expect(decodeURIComponent(lienSon(a))).toContain('КАМИН');
});
test('les trois suggestions doivent désigner des morceaux différents et une scène du film', () => {
  const scenes = [{ n: 2 }];
  const propositions = [0, 1, 2].map((index) => ({ index, scene: 2, raison: 'La rupture' }));
  const lire = () => conseils(JSON.stringify(propositions), scenes, catalogue);
  expect(lire().map((c) => c.son)).toEqual(catalogue.slice(0, 3));
  for (const invalide of [{ index: 1 }, { index: 999 }, { scene: 1 }]) {
    propositions[0] = { index: 0, scene: 2, raison: 'La rupture', ...invalide };
    expect(lire).toThrow();
  }
});
test('réimporter un son garde son favori, deux sons originaux homonymes restent distincts', () => {
  const liste = bibliotheque();
  const son = { id: '123', titre: 'Son original', artiste: 'Jean' };
  retenirSon(liste, son);
  liste.favoris.push(sonImporte(son).id);
  retenirSon(liste, { ...son, id: '456' });
  retenirSon(liste, { ...son, artiste: 'Jeanne' });
  expect(bibliotheque(liste).imports.map((s) => s.artiste)).toEqual(['Jeanne', 'Jean']);
  expect(bibliotheque(liste).favoris).toEqual(['tt:123']);
  expect(lienSon(sonImporte(son))).toBe('https://www.tiktok.com/music/-123');
  expect(bibliotheque({ imports: [null, { ...son, id: '../' }] }).imports).toEqual([]);
});

const drame = ['Scènes : 2 — 2 × 6 s', 'Musique : Drame, scène 5 — l’aveu brise l’amitié.'];
const film = [
  { n: 2, title: 'La porte', dur: 4.25, vid: '' },
  { n: 5, title: 'La photocopie', dur: 6, vid: '' },
];

test('l’ambiance vient du scénariste, pas des mots du film, et les favoris départagent ses titres', () => {
  const favori = catalogue.filter((s) => s.ambiance === 'Drame').at(-1);
  const avis = suggestions(drame, film, [favori.id]);
  expect(avis[0]).toEqual({ son: favori, scene: 5, raison: 'l’aveu brise l’amitié.' });
  expect(avis.map((a) => a.son.ambiance)).toEqual(['Drame', 'Drame', 'Drame']);
  expect(new Set(avis.map((a) => a.son.id)).size).toBe(3);
});

test('un ancien film ou une ambiance inconnue ne reçoit pas de suggestion au hasard', () => {
  expect(suggestions([], film)).toEqual([]);
  expect(suggestions(['Musique : Tango, scène 5 — pour danser.'], film)).toEqual([]);
  expect(suggestions(drame, [])).toEqual([]);
});

test('une scène absente du film ne crée pas de repère, le titre reste proposé', () => {
  const [avis] = suggestions(['Musique : Amour, scène 9 — la demande.'], film);
  expect(avis).toMatchObject({ scene: undefined, raison: 'la demande.' });
  expect(repere(film, avis.scene)).toBe('');
});

test('le repère suit la durée réelle des scènes', () => {
  expect(repere(film, 5)).toContain('4,25 s');
  expect(repere([{ ...film[0], dur: 3 }, film[1]], 5)).toContain('3 s');
  expect(repere(film, 4)).toBe('');
});

test('les anciennes sélections sans repère restent lisibles et les repères orphelins sont écartés', () => {
  const films = { a: catalogue[0].id, b: catalogue[1].id };
  expect(bibliotheque({ films })).toMatchObject({ films, reperes: {} });
  expect(bibliotheque({ films, reperes: { a: 2, b: -1, c: 3 } }).reperes).toEqual({ a: 2 });
});

test('le morceau gardé depuis le Radar reste proposé, avec ou sans ambiance écrite dans le scénario', () => {
  const radar = catalogue.find((s) => s.ambiance === 'Drame');
  const favori = catalogue.filter((s) => s.ambiance === 'Drame').at(-1);
  const avis = suggestions(drame, film, [favori.id], radar.id);
  expect(avis).toHaveLength(3);
  expect(avis[0].son).toBe(favori);
  expect(avis[2]).toEqual({ son: radar, scene: 5, raison: expect.stringContaining('Radar') });
  expect(new Set(avis.map((a) => a.son.id)).size).toBe(3);
  expect(suggestions([], film, [], radar.id).map((a) => a.son)).toEqual([radar]);
  expect(suggestions(drame, film, [], 'inconnu')).toEqual(suggestions(drame, film));
});
