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
const { AtelierFilm, atelierDuFilm, atelierLibre, garderMiniatures } = await import('../src/lib/atelier.svelte');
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

// Un film réglé quand le titre pouvait être posé par ClipClap garde son lettrage et son image : ouvrir le studio n’y touche pas.
test('un film dont la miniature a été faite sans ChatGPT la garde quand on change son numéro', async () => {
  const { default: overlay } = await import('./fixtures/calque.json');
  const image = new Blob(['ancienne'], { type: 'image/png' });
  const refs = [p.jobs.find((j) => j.group === 'char').out];
  records.set(`media${p.pkg.id}:mini`, image);
  await p.open(p.pkg.id);
  await p.setThumbnail({ title: 'La clé perdue', part: '1', style: 'fire', overlay, moment: '', refs });
  const a = new AtelierFilm(p.pkg.id);
  a.lire(p.thumbnail);
  a.regler({ part: '2' });
  expect(await a.garder()).toBe(true);
  expect(enregistres()).toMatchObject({ part: '2', style: 'fire', overlay });
  expect(p.ready.mini).toBe(true);
  expect(records.get(`media${p.pkg.id}:mini`)).toBe(image);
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
  expect(atelierLibre.cover.style).toBe('fire');
  atelierLibre.regler({ part: '5' });
  await atelierLibre.garder();
  expect(records.get('state__atelier')).toMatchObject({ cover: { title: 'La clé perdue', part: '5' }, ambiance: 'Pluie' });
});

test('fermer l’app enregistre le réglage qui attendait la fin de la frappe, dans le film comme dans le studio', async () => {
  const a = atelierDuFilm(p.pkg.id);
  a.lire(p.thumbnail);
  a.refs = [p.jobs.find((j) => j.group === 'char').out];
  a.regler({ title: 'Dernier titre' });
  await atelierLibre.charger();
  atelierLibre.regler({ title: 'Titre libre' });
  await garderMiniatures();
  expect(enregistres()).toMatchObject({ title: 'Dernier titre' });
  expect(records.get('state__atelier').cover.title).toBe('Titre libre');
});
