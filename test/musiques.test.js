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

test('un geste muet oriente les recommandations et les favoris départagent les titres de même ambiance', () => {
  const scenes = [
    { n: 2, title: 'Le départ', dur: 4.25, vid: '' },
    { n: 5, title: 'Le saut', dur: 6, vid: 'RÉALISATION : ACTION MUETTE' },
  ];
  const favori = catalogue.filter((s) => s.ambiance === 'Chaos').at(-1);
  const avis = suggestions(scenes, [favori.id]);
  expect(avis[0]).toMatchObject({ son: favori, scene: 5 });
  expect(new Set(avis.map((a) => a.son.id)).size).toBe(3);
  expect(repere(scenes, 5)).toContain('4,25 s');
  scenes[0].dur = 3;
  expect(repere(scenes, 5)).toContain('3 s');
  expect(repere(scenes, 4)).toBe('');
  expect(suggestions([])).toEqual([]);
});

test('la réplique oriente le choix sans exposer de titre inventé même si aucun indice ne ressort', () => {
  const avis = (texte) => suggestions([{ n: 1, title: 'La lettre', vid: `RÉPLIQUE 1 — LINA : "${texte}"` }]);
  expect(avis('Il cache un secret.')[0].son.ambiance).toBe('Suspense');
  expect(avis('Je t’aime !')[0].son.ambiance).toBe('Amour');
  expect(avis('Bonjour.')).toHaveLength(3);
  expect(avis('Bonjour.').every((a) => catalogue.includes(a.son))).toBe(true);
});

test('les anciennes sélections sans repère restent lisibles et les repères orphelins sont écartés', () => {
  const films = { a: catalogue[0].id, b: catalogue[1].id };
  expect(bibliotheque({ films })).toMatchObject({ films, reperes: {} });
  expect(bibliotheque({ films, reperes: { a: 2, b: -1, c: 3 } }).reperes).toEqual({ a: 2 });
});

test('le morceau du Radar garde le repère du film sans éliminer le favori ou les autres ambiances', () => {
  const scenes = [
    { n: 5, title: 'Le secret', vid: '' },
    { n: 8, title: 'La chute', vid: '' },
  ];
  const radar = catalogue.find((s) => s.ambiance === 'Suspense');
  const favori = catalogue.filter((s) => s.ambiance === 'Suspense').at(-1);
  const avis = suggestions(scenes, [favori.id], radar.id);
  expect(avis.find((a) => a.son.id === radar.id)).toMatchObject({ scene: 5, raison: expect.stringContaining('Radar') });
  expect(avis.some((a) => a.son.id === favori.id)).toBe(true);
  expect(new Set(avis.map((a) => a.son.id)).size).toBe(3);
  expect(suggestions(scenes, [], 'inconnu')).toEqual(suggestions(scenes));
  expect(suggestions([], [], radar.id)).toEqual([]);
});
