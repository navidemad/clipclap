import { beforeEach, expect, test, vi } from 'vitest';
import { fixture } from './load';

const records = new Map();
vi.mock('../src/lib/db', () => ({
  projectNameKey: (key) => `__name:${key}`,
  get: vi.fn(async (s, k) => records.get(s + k)),
  put: vi.fn(async (s, k, v) => records.set(s + k, structuredClone(v))),
  commit: vi.fn(async (writes, _mode, remove = []) => {
    for (const key of remove) records.delete(`media${key}`);
    for (const [s, k, v] of writes) records.set(s + k, v);
  }),
  keys: vi.fn(async () => []),
}));
vi.mock('../src/lib/acpMedia', () => ({ codex: vi.fn(), grok: vi.fn() }));
vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));

const { production: p } = await import('../src/lib/production.svelte');
const { AtelierFilm, atelierDuFilm, atelierLibre, garderAteliers } = await import('../src/lib/atelier.svelte');
const film = fixture('conforme');
const enregistres = () => records.get(`state${p.pkg.id}`)?.thumbnail;
beforeEach(async () => {
  records.clear();
  await p.importText(film);
});

test('un film sans miniature n’en gagne une que sur demande : une génération de plus serait comptée', async () => {
  await p.importText(film.split('## 🖼️ MINIATURE')[0] + '\n[FIN DU PACKAGE]\n');
  expect(p.producer('mini')).toBeUndefined();
  const a = new AtelierFilm(p.pkg.id);
  a.lire(p.thumbnail);
  a.regler({ part: '3' });
  expect(await a.garder()).toBe(false);
  expect(p.producer('mini')).toBeUndefined();
  a.refs = [p.jobs.find((j) => j.group === 'char').out];
  expect(await a.garder(true)).toBe(true);
  expect(p.producer('mini')).toBeDefined();
});

test('un réglage impossible attend dans le studio et garde le dernier réglage bon du film', async () => {
  const a = new AtelierFilm(p.pkg.id);
  a.lire(p.thumbnail);
  a.refs = [p.jobs.find((j) => j.group === 'char').out];
  a.regler({ title: 'La clé', part: '3' });
  expect(await a.garder()).toBe(true);
  a.regler({ part: 'trois' });
  expect(await a.garder()).toBe(false);
  expect(a.erreur || a.invalide).toBeTruthy();
  expect(enregistres()).toMatchObject({ title: 'La clé', part: '3' });
  // Relire le film ne remplace pas ce que le créateur est en train d’écrire.
  a.lire(p.thumbnail);
  expect(a.cover.part).toBe('trois');
});

test('les réglages d’un film quitté ne s’écrivent jamais dans celui qui vient de s’ouvrir', async () => {
  const a = new AtelierFilm('un-autre-film');
  a.lire(p.thumbnail);
  a.regler({ title: 'Titre du premier film' });
  expect(await a.garder()).toBe(false);
  expect(enregistres()?.title).not.toBe('Titre du premier film');
});

test('le brouillon du studio libre ne s’écrit pas avant d’être relu, puis chaque réglage reste', async () => {
  records.set('state__atelier', { cover: { title: 'La clé perdue', part: '4', style: 'fire' }, ambiance: 'Pluie' });
  // Écrire avant la relecture remplacerait le travail d’hier par une page vide.
  expect(await atelierLibre.garder()).toBe(false);
  expect(records.get('state__atelier').cover.title).toBe('La clé perdue');
  await atelierLibre.charger();
  expect(atelierLibre.choisie).toBe('fire');
  atelierLibre.regler({ part: '5' });
  await atelierLibre.garder();
  expect(records.get('state__atelier')).toMatchObject({ cover: { title: 'La clé perdue', part: '5' }, ambiance: 'Pluie' });
});

test('fermer l’app pendant la frappe garde le dernier réglage, sans rien réécrire quand tout est déjà enregistré', async () => {
  await atelierLibre.charger();
  await atelierLibre.garder();
  const a = atelierDuFilm(p.pkg.id);
  a.lire(p.thumbnail);
  a.refs = [p.jobs.find((j) => j.group === 'char').out];
  // Aucun délai n’est passé : la fermeture arrive avant l’enregistrement automatique.
  atelierLibre.regler({ title: 'Le dernier mot' });
  a.regler({ title: 'La clé', part: '3' });
  await garderAteliers();
  expect(records.get('state__atelier').cover.title).toBe('Le dernier mot');
  expect(enregistres()).toMatchObject({ title: 'La clé', part: '3' });
  records.delete('state__atelier');
  await garderAteliers();
  expect(records.has('state__atelier')).toBe(false);
});
