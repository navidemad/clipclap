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
  Object.assign(radar, { data: null, lectures: {}, onglet: 'videos', filtres: { ...FILTRES }, vu: 0, visiteLue: false });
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

test('la période disparaît quand on ne montre que les nouvelles, car elle n’y change rien', async () => {
  await ouvrir();
  expect(cible.querySelector('[aria-label="Publiée depuis"]')).toBeTruthy();
  bouton(/^Voir la nouvelle$/).click();
  await poser();
  expect(cible.querySelector('[aria-label="Publiée depuis"]')).toBeNull();
});

test('« Reprendre » ouvre le dernier brouillon touché, et le film passe avant lui', async () => {
  // La liste des projets va du plus récent au plus ancien.
  projects.list = [
    { key: 'draft:recent', tiktok: rows[0].video },
    { key: 'draft:ancien', tiktok: rows[0].video },
    { key: 'draft:repris', tiktok: rows[6].video },
    { key: 'pkg:film', tiktok: rows[6].video },
  ];
  await ouvrir();
  radar.filtres.masquerAdaptees = false;
  await poser();
  bouton(/^Reprendre, @aa/).click();
  expect(actions.onouvrir).toHaveBeenLastCalledWith('draft:recent');
  bouton(/^Ouvrir le projet, @aa/).click();
  expect(actions.onouvrir).toHaveBeenLastCalledWith('pkg:film');
});

test('une suite ne renvoie vers ta partie précédente que si elle a un scénario', async () => {
  // L'épisode suivant se crée depuis un film : un brouillon n'a pas encore de personnages à garder.
  const partie = (i, n) => ({ ...rows[i], legende: `La fraise se venge partie ${n}` });
  const suite = rows.map((r, i) => (i === 0 ? partie(0, 2) : i === 6 ? partie(6, 1) : r));
  api.lire.mockImplementation(async () => ({ date: iso(T), profiles: Object.fromEntries(auteurs.map((a) => [a, 'ES'])), rows: suite }));
  const lu = (episode) => ({ lecture: { resume: '', concept: '', genre: 'fruits', avertissements: [], accroche: '', episode } });
  api.lectures = async () => ({ [rows[0].video]: lu(2), [rows[6].video]: lu(1) });
  api.suivies = async () => [rows[6].video];
  projects.list = [{ key: 'draft:1', tiktok: rows[6].video }];
  await ouvrir();
  radar.onglet = 'suites';
  await poser();
  expect(bouton(/^Adapter la partie 2/)).toBeTruthy();
  expect(bouton(/^Ouvrir ta partie précédente$/)).toBeUndefined();
  projects.list = [{ key: 'pkg:1', tiktok: rows[6].video }];
  await poser();
  expect(bouton(/^Ouvrir ta partie précédente$/)).toBeTruthy();
});

test('une vidéo française sans texte ne réclame pas une lecture impossible', async () => {
  // Aucun bouton ne pourrait la lire : le conseil resterait affiché trente jours.
  const concept = 'belle-mère voleuse';
  const lues = rows.map((r, i) => (i === 5 ? r : { ...r, legende: 'La suegra' }));
  api.lire.mockImplementation(async () => ({
    date: iso(T),
    profiles: { aa: 'ES', bb: 'EN', cc: 'ES', dd: 'ES', ee: 'ES', ff: 'FR' },
    rows: lues,
  }));
  api.lectures = async () =>
    Object.fromEntries(
      lues
        .filter((r) => r.legende)
        .map((r) => [r.video, { lecture: { resume: 'Elle vole.', concept, genre: 'fruits', avertissements: [] } }]),
    );
  await ouvrir();
  radar.onglet = 'concepts';
  await poser();
  expect(cible.textContent).toContain('Vidéos françaises lues : 5 sur 5');
  expect(cible.textContent).not.toContain('Lis les autres légendes');
});

test('une chaîne sans langue connue garde une ligne d’origine propre', async () => {
  api.lire.mockImplementation(async () => ({
    date: iso(T),
    profiles: Object.fromEntries(auteurs.slice(0, 5).map((a) => [a, 'ES'])),
    rows,
  }));
  await ouvrir();
  const lignes = [...cible.querySelectorAll('p')].map((p) => p.textContent.trim());
  expect(lignes.some((t) => t.startsWith('@ff · 1:25'))).toBe(true);
  expect(lignes.some((t) => t.startsWith('ES · @ee'))).toBe(true);
});

// Une vidéo que sa chaîne a poussée hors du relevé, mesurée pour la dernière fois il y a deux jours.
const sortie = (i, plus = {}) => ({
  ...rows[0],
  video: String(7600000000000000000n + BigInt(i)),
  publication: iso(T - 100 * H),
  releve: iso(T - 48 * H),
  depuis: iso(T - 52 * H),
  vues: 4_700_000,
  avant: 4_500_000,
  ...plus,
});
const lignesDuTableau = () => [...cible.querySelectorAll('tbody tr')];

test('un succès reste dans Vidéos quand sa chaîne publie, daté et sans passer pour un choix du moment', async () => {
  // Le collecteur ne rend que deux vidéos par chaîne : la vidéo à 4,7 M disparaissait au bout de deux publications.
  api.archive = async () => ({
    profiles: { aa: 'ES' },
    rows: [sortie(1), sortie(2, { publication: iso(T - 60 * H), vues: 900_000, avant: 100_000 })],
  });
  await ouvrir();
  // Trois jours par défaut : seule la plus récente des deux passe.
  expect(bouton(/^Vidéos \(37\)$/)).toBeTruthy();
  // Au tri par vitesse, son dernier rythme connu ne la met pas devant celles d'aujourd'hui.
  expect(lignesDuTableau().at(-1).textContent).toContain('Mesurée jusqu’au');
  radar.filtres.periode = '7j';
  bouton(/^Vues$/).click();
  await poser();
  const premiere = lignesDuTableau()[0].textContent;
  expect(premiere).toContain('4,7 M');
  expect(premiere).toContain('Mesurée jusqu’au');
  // L'âge compte jusqu'au relevé du jour, pas jusqu'à sa dernière mesure (2 j).
  expect(premiere).toContain('4 j');
  expect(cible.querySelector('[aria-labelledby=radarUne]').textContent).not.toContain('Mesurée jusqu’au');
  radar.tri = 'vitesse';
});

test('un mois d’archive n’affiche pas deux mille lignes d’un coup', async () => {
  api.archive = async () => ({ profiles: { aa: 'ES' }, rows: Array.from({ length: 250 }, (_, i) => sortie(i)) });
  await ouvrir();
  radar.filtres.periode = 'tout';
  await poser();
  expect(lignesDuTableau()).toHaveLength(200);
  bouton(/^Voir plus de vidéos \(86 restantes\)$/).click();
  await poser();
  expect(lignesDuTableau()).toHaveLength(286);
});
