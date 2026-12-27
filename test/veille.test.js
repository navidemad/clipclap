// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Base } from '../desktop/src/moteur/base';
import { traiterVeille, Veille } from '../desktop/src/moteur/veille';

let dossier, base, veille;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), 'studio-veille-'));
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
});
afterEach(() => {
  vi.useRealTimers();
  base.sql.close();
  rmSync(dossier, { recursive: true, force: true });
});

const id = '7700000000000000001';
const releve = (date, vues, avant, depuis) => ({
  date,
  profiles: { demo: 'FR' },
  rows: [{ auteur: 'demo', video: id, publication: '2026-01-01T00:00:00.000Z', releve: date, vues, likes: 1, partages: 0, avant, depuis }],
});

test('chaque relevé ajoute un point sans écraser les précédents, pour recalculer une vitesse plus tard', () => {
  veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300, 100, '2026-01-01T04:00:00.000Z'));
  veille.enregistrer(releve('2026-01-01T12:00:00.000Z', 900, 300, '2026-01-01T08:00:00.000Z'));
  // Relire le même relevé ne crée pas de doublon, même avec un compteur différent : la première mesure fait foi.
  veille.enregistrer(releve('2026-01-01T12:00:00.000Z', 950, 300, '2026-01-01T08:00:00.000Z'));
  expect(veille.historique([id])[id]).toEqual([
    [Date.parse('2026-01-01T04:00:00.000Z'), 100],
    [Date.parse('2026-01-01T08:00:00.000Z'), 300],
    [Date.parse('2026-01-01T12:00:00.000Z'), 900],
  ]);
});

test('les mesures de plus de 30 jours disparaissent pour que la base reste petite', () => {
  veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300));
  veille.enregistrer(releve('2026-02-01T08:00:00.000Z', 900));
  expect(veille.historique([id])[id]).toEqual([[Date.parse('2026-02-01T08:00:00.000Z'), 900]]);
});

test('la page ne peut ni écrire un relevé invalide ni demander autre chose que des vidéos', () => {
  expect(() => veille.enregistrer({ ...releve('2026-01-01T08:00:00.000Z', 1), profiles: { '../x': 'FR' } })).toThrow();
  for (const ids of ['7700000000000000001', ["1' OR 1=1 --"], Array(301).fill(id), [{}]])
    expect(() => veille.historique(ids)).toThrow(/invalides/);
  for (const [video, oui] of [
    ['abc', true],
    [id, 'oui'],
    [undefined, true],
  ])
    expect(() => veille.suivre(video, oui)).toThrow(/invalide/);
  expect(() => traiterVeille(veille, { nom: 'effacer', args: [] })).toThrow(/inconnue/);
});

test('une vidéo suivie le reste jusqu’à ce qu’on la retire, sans doublon', () => {
  veille.suivre(id, true);
  veille.suivre(id, true);
  expect(veille.suivies()).toEqual([id]);
  veille.suivre(id, false);
  expect(veille.suivies()).toEqual([]);
});

test('sans base d’historique, le Radar l’annonce au lieu d’échouer en silence', () => {
  expect(() => traiterVeille(undefined, { nom: 'suivies', args: [] })).toThrow(/indisponible/);
});

const analyse = {
  resume: 'Une trahison annoncée.',
  leviers: [
    { titre: 'Conflit', detail: 'Dès la première réplique.' },
    { titre: 'Série', detail: 'Les abonnés suivent les épisodes.' },
  ],
  reprendre: ['Ouvre sur la dispute.', 'Découpe en épisodes.'],
  prudence: '',
  contenu: true,
};

test('une analyse ChatGPT survit au redémarrage et la nouvelle remplace l’ancienne, pour ne pas repayer le quota', () => {
  veille.garderAnalyse(id, analyse);
  veille.garderAnalyse(id, { ...analyse, resume: 'Deuxième avis.' });
  base.sql.close();
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
  const gardees = veille.analyses([id, '7700000000000000002']);
  expect(Object.keys(gardees)).toEqual([id]);
  expect(gardees[id].analyse).toEqual({ ...analyse, resume: 'Deuxième avis.' });
});

test('le moteur revérifie l’analyse envoyée par la page avant de l’écrire', () => {
  for (const casse of [{ ...analyse, leviers: [] }, { ...analyse, contenu: 'oui' }, null, 'texte'])
    expect(() => veille.garderAnalyse(id, casse)).toThrow('Analyse incomplète');
  expect(() => veille.garderAnalyse('../etc', analyse)).toThrow('Vidéo du Radar invalide');
  expect(() => veille.analyses(['1'])).toThrow('Vidéos du Radar invalides');
  // Un champ trop long est coupé à l’écriture, comme à l’affichage.
  expect(veille.garderAnalyse(id, { ...analyse, resume: 'x'.repeat(900) }).analyse.resume).toHaveLength(300);
  expect(traiterVeille(veille, { nom: 'analyses', args: [[id]] })[id].analyse.resume).toHaveLength(300);
});

test('une analyse de plus de 30 jours disparaît avec les mesures, et une ligne illisible n’empêche pas les autres', () => {
  veille.garderAnalyse(id, analyse);
  base.sql.prepare('INSERT INTO analyse VALUES(?,?,?)').run('7700000000000000002', Date.now(), '{pas du json');
  expect(Object.keys(veille.analyses([id, '7700000000000000002']))).toEqual([id]);
  const dans31Jours = new Date(Date.now() + 31 * 86400000).toISOString();
  vi.useFakeTimers({ now: Date.parse(dans31Jours) });
  veille.enregistrer(releve(dans31Jours, 300));
  expect(veille.analyses([id])).toEqual({});
});

const lecture = {
  resume: 'Une belle-mère vole la machine à laver.',
  concept: 'belle-mère voleuse',
  genre: 'fruits',
  avertissements: ['cru'],
  accroche: 'Pourquoi tu laves à la main ?',
};

test('les lectures de légendes survivent au redémarrage, pour ne pas relire ni repayer les mêmes vidéos', () => {
  veille.garderLectures({ [id]: lecture });
  base.sql.close();
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
  const gardees = traiterVeille(veille, { nom: 'lectures', args: [[id, '7700000000000000002']] });
  expect(Object.keys(gardees)).toEqual([id]);
  expect(gardees[id].lecture).toEqual(lecture);
});

test('le moteur revérifie chaque lecture et refuse le lot entier si une seule est invalide', () => {
  expect(() => veille.garderLectures({ [id]: lecture, '7700000000000000002': { ...lecture, genre: 'horreur' } })).toThrow(
    'Lecture incomplète',
  );
  expect(veille.lectures([id])).toEqual({});
  for (const casse of [
    null,
    [lecture],
    { '../x': lecture },
    Object.fromEntries(Array.from({ length: 301 }, (_, i) => [String(7700000000000000000n + BigInt(i)), lecture])),
  ])
    expect(() => veille.garderLectures(casse)).toThrow(/invalides/);
  expect(veille.garderLectures({ [id]: { ...lecture, resume: 'x'.repeat(900) } })[id].lecture.resume).toHaveLength(240);
});

test('une lecture de plus de 30 jours disparaît avec les mesures, et une ligne illisible rend seulement sa vidéo à lire', () => {
  veille.garderLectures({ [id]: lecture });
  base.sql.prepare('INSERT INTO lecture VALUES(?,?,?)').run('7700000000000000002', Date.now(), '{pas du json');
  expect(Object.keys(veille.lectures([id, '7700000000000000002']))).toEqual([id]);
  vi.useFakeTimers({ now: Date.now() + 31 * 86400000 });
  veille.enregistrer(releve(new Date().toISOString(), 300));
  expect(veille.lectures([id])).toEqual({});
});

test('une vidéo garde l’heure de sa première réception, pour dire ce qui est nouveau depuis la dernière visite', () => {
  vi.useFakeTimers({ now: Date.parse('2026-01-01T09:00:00.000Z') });
  try {
    veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300));
    vi.setSystemTime(Date.parse('2026-01-01T13:00:00.000Z'));
    // Relue plus tard dans un nouveau relevé, elle reste apparue à 9 h.
    veille.enregistrer(releve('2026-01-01T12:00:00.000Z', 900, 300, '2026-01-01T08:00:00.000Z'));
    expect(traiterVeille(veille, { nom: 'apparitions', args: [[id, '7700000000000000002']] })).toEqual({
      [id]: Date.parse('2026-01-01T09:00:00.000Z'),
    });
    // Purgée avec les mesures au-delà de 30 jours.
    vi.setSystemTime(new Date('2026-02-15T09:00:00.000Z'));
    veille.enregistrer({ ...releve('2026-02-15T08:00:00.000Z', 1), rows: [] });
    expect(veille.apparitions([id])).toEqual({});
    expect(() => veille.apparitions(['abc'])).toThrow(/invalides/);
    // Une vidéo épinglée, toujours au relevé après 30 jours, ne redevient pas « nouvelle ».
    vi.setSystemTime(new Date('2026-03-01T09:00:00.000Z'));
    veille.enregistrer(releve('2026-03-01T08:00:00.000Z', 1));
    vi.setSystemTime(new Date('2026-04-02T09:00:00.000Z'));
    veille.enregistrer(releve('2026-04-02T08:00:00.000Z', 2));
    vi.setSystemTime(new Date('2026-04-02T13:00:00.000Z'));
    veille.enregistrer(releve('2026-04-02T12:00:00.000Z', 3));
    expect(veille.apparitions([id])).toEqual({ [id]: Date.parse('2026-03-01T09:00:00.000Z') });
  } finally {
    vi.useRealTimers();
  }
});

test('chaque visite rend la précédente et la remplace, même après redémarrage', () => {
  vi.useFakeTimers({ now: 1000 });
  try {
    expect(veille.visiter()).toBeNull();
    vi.setSystemTime(5000);
    base.sql.close();
    base = new Base(join(dossier, 'radar.sqlite'));
    veille = new Veille(base);
    expect(traiterVeille(veille, { nom: 'visiter', args: [] })).toBe(1000);
    expect(veille.visiter()).toBe(5000);
  } finally {
    vi.useRealTimers();
  }
});

test('une vidéo sortie du relevé garde sa chaîne, sa légende et ses compteurs, sans quoi aucune tendance ne se calcule', () => {
  const premier = releve('2026-01-01T08:00:00.000Z', 300);
  premier.rows[0].legende = 'La guerre #frutas';
  veille.enregistrer(premier);
  const second = releve('2026-01-01T12:00:00.000Z', 50);
  second.rows[0].video = '7700000000000000002';
  veille.enregistrer(second);
  const archive = traiterVeille(veille, { nom: 'archive', args: [] });
  expect(archive.profiles).toEqual({ demo: 'FR' });
  expect(archive.rows.map((x) => [x.video.slice(-1), x.vues, x.legende])).toEqual([
    ['2', 50, undefined],
    ['1', 300, 'La guerre #frutas'],
  ]);
});

test('l’archive garde la mesure la plus récente, même si un ancien relevé est relu ensuite', () => {
  veille.enregistrer(releve('2026-01-01T12:00:00.000Z', 900));
  veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300));
  expect(veille.archive().rows.map((x) => x.vues)).toEqual([900]);
});

test('l’archive oublie après 30 jours et une fiche abîmée n’empêche pas de lire les autres', () => {
  veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300));
  const ajouter = base.sql.prepare('INSERT INTO fiche VALUES(?,?,?,?)');
  ajouter.run('7700000000000000002', Date.now(), 'FR', '{pas du json');
  ajouter.run(
    '7700000000000000003',
    Date.now(),
    'FR',
    JSON.stringify({ ...releve('2026-01-01T08:00:00.000Z', 1).rows[0], auteur: '../x' }),
  );
  expect(veille.archive().rows.map((x) => x.video)).toEqual([id]);
  veille.enregistrer({ ...releve('2026-02-01T08:00:00.000Z', 900), rows: [] });
  expect(veille.archive().rows).toEqual([]);
});

test('un texte lu sur TikTok survit au redémarrage, borné : sinon chaque clic rouvrirait les mêmes pages', () => {
  veille.enregistrer(releve('2026-01-01T08:00:00.000Z', 300));
  traiterVeille(veille, { nom: 'garderTextes', args: [{ [id]: { legende: 'x'.repeat(9000), accroche: 'Hola', extrait: '', duree: 60 } }] });
  base.sql.close();
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
  const lus = traiterVeille(veille, { nom: 'textes', args: [[id, '7700000000000000002']] });
  expect(Object.keys(lus)).toEqual([id]);
  expect(lus[id]).toMatchObject({ accroche: 'Hola', duree: 60 });
  expect(lus[id].legende).toHaveLength(2200);
  for (const casse of [null, [], { abc: {} }, { [id]: null }]) expect(() => veille.garderTextes(casse)).toThrow(/invalide/);
  // Quand la vidéo quitte l'historique, son texte aussi.
  const autre = releve(new Date(Date.now() + 40 * 86400000).toISOString(), 1);
  autre.rows[0].video = '7700000000000000003';
  vi.useFakeTimers({ now: Date.parse(autre.date) });
  veille.enregistrer(autre);
  expect(veille.textes([id])).toEqual({});
});

test('un passage futur ne peut vider le Radar et une relecture tardive ne ressuscite pas une mesure expirée', () => {
  const maintenant = Date.now();
  const passage = (jours) => releve(new Date(maintenant + jours * 86400000).toISOString(), 1);
  veille.enregistrer(passage(-31));
  veille.enregistrer(passage(-30));
  veille.enregistrer({ ...passage(0), rows: [] });
  base.sql.close();
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
  veille.enregistrer(passage(-31));
  expect(veille.historique([id])[id]).toEqual([[maintenant - 30 * 86400000, 1]]);
  expect(() => veille.enregistrer(passage(60))).toThrow(/date/);
  expect(veille.archive().rows).toHaveLength(1);
});

test('un retour à une ancienne application laisse intact le numéro du Radar plus récent', () => {
  base.sql.exec('PRAGMA user_version=7');
  expect(() => new Veille(base)).toThrow(/jour/);
  expect(base.sql.prepare('PRAGMA user_version').get().user_version).toBe(7);
});

test('à la limite on peut confirmer un suivi, retirer une vidéo expirée et en suivre une autre', () => {
  base.sql.exec(
    'WITH RECURSIVE n(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM n WHERE i<499) INSERT INTO suivi SELECT CAST(7700000000000000001+i AS TEXT), i FROM n',
  );
  const autre = '7700000000000000999';
  veille.suivre(id, true);
  expect(() => veille.suivre(autre, true)).toThrow(/500/);
  veille.suivre(id, false);
  veille.suivre(autre, true);
  expect(veille.suivies()).toContain(autre);
});
