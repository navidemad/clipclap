import { createRawSnippet, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import SettingsFiles from '../src/components/SettingsFiles.svelte';
import SettingsLevel from '../src/components/SettingsLevel.svelte';
import SettingsMedia from '../src/components/SettingsMedia.svelte';
import SettingsPage from '../src/components/SettingsPage.svelte';
import { production } from '../src/lib/production.svelte';
import { settings } from '../src/lib/settings.svelte';

const avant = { ...settings };
let app;
beforeEach(() => vi.stubGlobal('studio', { stockage: { ecrire: vi.fn() } }));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  production.outDir = null;
  Object.assign(settings, avant);
  vi.unstubAllGlobals();
});
async function ouvrir(composant, choix = {}, props = {}) {
  Object.assign(settings, choix);
  const target = document.createElement('div');
  app = mount(composant, { target, props });
  await tick();
  return target;
}
const groupe = (target, nom) => target.querySelector(`[role=group][aria-label="${nom}"]`);
const carte = (target, texte) => [...target.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.includes(texte));

// Choisir un moteur engage de l’argent ou un abonnement : la carte le dit avant le clic, pas après.
test('chaque moteur annonce son compte et son coût, et Magi 2, réservé aux offres Enterprise, n’est plus proposé', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'grok' });
  const cartes = [...groupe(target, 'Moteur des prochaines vidéos').querySelectorAll('button')].map((b) => b.textContent);
  expect(cartes).toHaveLength(2);
  for (const texte of cartes) expect(texte).toMatch(/Compte nécessaire[\s\S]*Coût/);
  expect(cartes[0]).toContain('Compris dans ton abonnement');
  expect(cartes[1]).toMatch(/Le prix s’affiche avant chaque lancement/);
  expect(target.textContent).not.toMatch(/Magi 2|Enterprise/);
});

// 720p et 480p laissent croire que le film sera moins net que ce que TikTok demande.
test.each(['grok', 'wan'])('avec %s, le réglage dit que le film sort en 1080p', async (moteurVideo) => {
  const target = await ouvrir(SettingsMedia, { moteurVideo });
  expect(target.textContent).toContain('Ton film sort toujours en 1080p');
});

test.each(['grok', 'wan'])('avec %s, ni raccord, ni planches, ni message, ni délai à régler', async (moteurVideo) => {
  const target = await ouvrir(SettingsMedia, { moteurVideo });
  expect(target.querySelector('input, textarea, [role=switch]')).toBeNull();
});

test('Happy Wan conseille 720p pour publier et garde 480p pour les essais', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'wan', definitionWan: '720p' });
  expect(carte(target, '720p').textContent).toMatch(/Recommandé\s*Pour publier/);
  expect(carte(target, '720p').getAttribute('aria-pressed')).toBe('true');
  expect(carte(target, 'Pour les essais').textContent).toContain('480p');
});

test('chaque niveau dit ce qu’il change, et le choix des modèles reste replié tant qu’il ne sert pas', async () => {
  const target = await ouvrir(SettingsLevel, { profile: 'balanced' });
  const niveaux = [...groupe(target, 'Niveau d’écriture').querySelectorAll('button')];
  expect(niveaux).toHaveLength(3);
  for (const b of niveaux) expect(b.textContent).toMatch(/Qualité[\s\S]*Attente[\s\S]*Quota/);
  expect(target.querySelector('details').open).toBe(false);
});

// Sans niveau coché ni volet ouvert, rien ne dirait ce qui sert pour écrire.
test('des modèles déjà choisis restent visibles à l’ouverture', async () => {
  const target = await ouvrir(SettingsLevel, { profile: 'custom' });
  expect(target.querySelector('details').open).toBe(true);
  expect(groupe(target, 'Niveau d’écriture').querySelector('[aria-pressed=true]')).toBeNull();
});

test('un sous-dossier personnalisé avant sa disparition de l’écran reste celui des films', async () => {
  const target = await ouvrir(SettingsFiles, { folder: 'Mes fruits' });
  expect(target.textContent).toContain('Téléchargements/Mes fruits');
  expect(target.querySelector('input')).toBeNull();
  production.outDir = { id: 'x', name: 'Vidéos' };
  await tick();
  expect(target.textContent).not.toContain('Mes fruits');
});

// Deux conseils dans un groupe n’aident plus à choisir, et l’app ne pousse ni un moteur payant ni un abonnement.
test('« Recommandé » marque un seul niveau et une seule définition, jamais un moteur', async () => {
  const recommandes = (target, nom) =>
    [...groupe(target, nom).querySelectorAll('button')].filter((b) => b.textContent.includes('Recommandé')).map((b) => b.textContent);
  const niveaux = recommandes(await ouvrir(SettingsLevel, { profile: 'eco' }), 'Niveau d’écriture');
  expect(niveaux).toEqual([expect.stringContaining('Équilibré')]);
  await unmount(app);
  const videos = await ouvrir(SettingsMedia, { moteurVideo: 'wan', definitionWan: '480p' });
  expect(recommandes(videos, 'Moteur des prochaines vidéos')).toEqual([]);
  expect([...videos.querySelectorAll('button')].filter((b) => b.textContent.includes('Recommandé'))).toHaveLength(1);
});

test('la carte choisie le dit en toutes lettres, pas seulement par sa couleur', async () => {
  const target = await ouvrir(SettingsLevel, { profile: 'quality' });
  const choisies = [...groupe(target, 'Niveau d’écriture').querySelectorAll('button')].filter((b) => b.textContent.includes('Choisi'));
  expect(choisies).toEqual([groupe(target, 'Niveau d’écriture').querySelector('[aria-pressed=true]')]);
});

// Une version précédente avait la rubrique « Espace disque » : y revenir doit montrer une page, pas un écran vide.
test('une rubrique retirée ouvre les Réglages sur la sauvegarde', async () => {
  const children = createRawSnippet(() => ({ render: () => '<p>Sauvegarde complète</p>' }));
  const target = await ouvrir(SettingsPage, {}, { view: 'space', onselect: vi.fn(), children });
  expect(target.querySelector('nav').textContent).not.toContain('Espace disque');
  expect(target.textContent).toContain('Sauvegarde complète');
});
