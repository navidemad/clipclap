// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Base } from '../desktop/src/moteur/base';
import { traiterVeille, Veille } from '../desktop/src/moteur/veille';

let dossier, base, veille;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), 'studio-veille-'));
  base = new Base(join(dossier, 'radar.sqlite'));
  veille = new Veille(base);
});
afterEach(() => {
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
