import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import RadarView from '../src/components/radar/RadarView.svelte';
import { projects } from '../src/lib/production.svelte';
import { FILTRES } from '../src/lib/radar';
import { radar } from '../src/lib/radarEtat.svelte';

const H = 3600000;
const T = Date.parse('2026-01-03T12:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const auteurs = ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'];
// 36 vidéos de 6 chaînes : assez pour un score. La première de chaque chaîne est la plus rapide.
const rows = Array.from({ length: 36 }, (_, i) => ({
  auteur: auteurs[i % 6],
  video: String(7700000000000000000n + BigInt(i)),
  publication: iso(T - (10 + i) * H),
  releve: iso(T),
  vues: 50000 - i * 100,
  likes: 500,
  partages: 5,
  avant: 20000 + i * 200,
  depuis: iso(T - 4 * H),
  duree: 85,
}));
let vue, cible, api, actions;
beforeEach(() => {
  vi.useFakeTimers({ now: T + H, toFake: ['Date', 'setInterval', 'clearInterval'] });
  api = {
    lire: vi.fn(async () => ({ date: iso(Date.now() - H), profiles: Object.fromEntries(auteurs.map((a) => [a, 'ES'])), rows })),
    archive: async () => ({ profiles: {}, rows: [] }),
    historique: async () => ({}),
    suivies: async () => [rows[3].video],
    analyses: async () => ({}),
    lectures: async () => ({}),
    apparitions: async () => ({ [rows[0].video]: T }),
    visiter: vi.fn(async () => T - 5 * H),
  };
  window.studio = { ...window.studio, radar: api };
  projects.list = [];
  Object.assign(radar, { data: null, onglet: 'videos', filtres: { ...FILTRES }, vu: 0, visiteLue: false });
  actions = { onadapter: vi.fn(), onouvrir: vi.fn() };
  cible = document.createElement('div');
  document.body.append(cible);
});
afterEach(async () => {
  if (vue) await unmount(vue);
  vue = undefined;
  cible.remove();
  projects.list = [];
  vi.useRealTimers();
});
const poser = async () => {
  for (let i = 0; i < 30; i++) await tick();
  flushSync();
};
const ouvrir = async () => {
  vue = mount(RadarView, { target: cible, props: actions });
  await poser();
};
const fermer = async () => {
  await unmount(vue);
  vue = undefined;
};
const bouton = (nom) => [...cible.querySelectorAll('button')].find((b) => nom.test(b.getAttribute('aria-label') ?? b.textContent.trim()));

test('« Voir les nouvelles » ne vide pas les vidéos suivies et rend la période d’avant', async () => {
  await ouvrir();
  expect(bouton(/^Suivies \(1\)$/)).toBeTruthy();
  bouton(/^Voir la nouvelle$/).click();
  await poser();
  expect(bouton(/^Vidéos \(1\)$/)).toBeTruthy();
  expect(bouton(/^Suivies \(1\)$/)).toBeTruthy();
  expect(radar.filtres.periode).toBe('3j');
});

test('un lien récupéré puis abandonné reste proposé, et se reprend au lieu de créer un second projet', async () => {
  projects.list = [
    { key: 'draft:1', tiktok: rows[0].video },
    { key: 'pkg:2', tiktok: rows[1].video },
  ];
  await ouvrir();
  // Le film est masqué par défaut, le brouillon non.
  expect(bouton(/^Vidéos \(35\)$/)).toBeTruthy();
  bouton(/^Reprendre, @aa/).click();
  expect(actions.onouvrir).toHaveBeenCalledWith('draft:1');
  expect(actions.onadapter).not.toHaveBeenCalled();
});

test('de retour le lendemain, le Radar relit le relevé et compte une nouvelle visite ; après un détour, non', async () => {
  await ouvrir();
  expect(api.lire).toHaveBeenCalledTimes(1);
  await fermer();
  vi.setSystemTime(T + 2 * H);
  await ouvrir();
  // Un aller-retour vers un projet ne rejette pas les nouveautés pas encore regardées.
  expect(api.lire).toHaveBeenCalledTimes(1);
  expect(api.visiter).toHaveBeenCalledTimes(1);
  await fermer();
  vi.setSystemTime(T + 20 * H);
  await ouvrir();
  expect(api.lire).toHaveBeenCalledTimes(2);
  expect(api.visiter).toHaveBeenCalledTimes(2);
});

test('l’onglet reste ouvert au retour d’un projet, sans filtre là où il n’agit pas', async () => {
  await ouvrir();
  bouton(/^Suites/).click();
  await poser();
  expect(cible.querySelector('input[type=search]')).toBeNull();
  await fermer();
  await ouvrir();
  expect(bouton(/^Suites/).getAttribute('aria-pressed')).toBe('true');
});

test('un filtre trop étroit ne passe pas pour un relevé trop petit', async () => {
  await ouvrir();
  radar.filtres.recherche = 'introuvable';
  await poser();
  expect(cible.textContent).not.toContain('Il faut au moins 30 vidéos');
  bouton(/^Effacer les filtres$/).click();
  await poser();
  expect(cible.textContent).not.toContain('ne correspond à tes filtres');
});
