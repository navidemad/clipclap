import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import SettingsFiles from '../src/components/SettingsFiles.svelte';
import SettingsLevel from '../src/components/SettingsLevel.svelte';
import SettingsMedia from '../src/components/SettingsMedia.svelte';
import SettingsSpace from '../src/components/SettingsSpace.svelte';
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
async function ouvrir(composant, choix = {}) {
  Object.assign(settings, choix);
  const target = document.createElement('div');
  app = mount(composant, { target });
  await tick();
  return target;
}
const groupe = (target, nom) => target.querySelector(`[role=group][aria-label="${nom}"]`);
const carte = (target, texte) => [...target.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.includes(texte));

// Choisir un moteur engage de l’argent ou un abonnement : la carte le dit avant le clic, pas après.
test('chaque moteur annonce son compte et son coût, et Magi 2 prévient qu’il faut un compte Enterprise', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'grok' });
  const cartes = [...groupe(target, 'Moteur des prochaines vidéos').querySelectorAll('button')].map((b) => b.textContent);
  expect(cartes).toHaveLength(3);
  for (const texte of cartes) expect(texte).toMatch(/Compte nécessaire[\s\S]*Coût/);
  expect(cartes[0]).toContain('Compris dans ton abonnement');
  for (const texte of cartes.slice(1)) expect(texte).toMatch(/Le prix s’affiche avant chaque lancement/);
  expect(cartes[2]).toMatch(/Enterprise.*ça ne marchera pas/);
  carte(target, 'Magi 2').click();
  await tick();
  expect(settings.moteurVideo).toBe('magi');
  expect(target.textContent).toContain('Magi 2 demande un compte Higgsfield Enterprise');
});

test.each(['grok', 'wan', 'magi'])('avec %s, ni raccord, ni planches, ni message, ni délai à régler', async (moteurVideo) => {
  const target = await ouvrir(SettingsMedia, { moteurVideo });
  expect(target.querySelector('input, textarea, [role=switch]')).toBeNull();
});

test('Happy Wan conseille 720p pour publier et garde 480p pour les essais', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'wan', definitionWan: '720p' });
  expect(carte(target, '720p').textContent).toContain('Conseillé pour publier');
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

// Lire la taille de chaque média en boucle figerait la page.
test('ouvrir l’espace disque mesure les médias une seule fois', async () => {
  const espace = vi.fn(async () => ({ total: 4.2e9, horsProjets: 0 }));
  vi.stubGlobal('studio', { projets: { espace } });
  const target = await ouvrir(SettingsSpace);
  await vi.waitFor(() => expect(target.textContent).toContain('4,2 Go'));
  expect(espace).toHaveBeenCalledTimes(1);
});
