import { createRawSnippet, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import SettingsFiles from '../src/components/SettingsFiles.svelte';
import SettingsLevel from '../src/components/SettingsLevel.svelte';
import SettingsMedia from '../src/components/SettingsMedia.svelte';
import SettingsPage from '../src/components/SettingsPage.svelte';
import { prixDollars } from '../src/lib/bilan';
import { production } from '../src/lib/production.svelte';
import { settings, tarifsSeconde } from '../src/lib/settings.svelte';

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
  expect(cartes).toHaveLength(3);
  for (const texte of cartes) expect(texte).toMatch(/Compte nécessaire[\s\S]*Coût/);
  expect(cartes[0]).toContain('Compris dans ton abonnement');
  for (const payante of cartes.slice(1)) expect(payante).toMatch(/Le prix s’affiche avant chaque lancement/);
  // Dreamina ne facture pas en dollars : un montant converti serait inventé.
  expect(cartes[2]).toMatch(/37 crédits la seconde en 720p, soit 370 crédits pour une scène de 10 s/);
  expect(cartes[2]).not.toContain('$');
  expect(target.textContent).not.toMatch(/Magi 2|Enterprise/);
});

// « 0,05 $ pour un essai » se lisait comme le prix d’un essai entier : c’est celui d’une seconde.
test('chaque définition dit son prix à la seconde et celui d’une scène de 10 s', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'wan' });
  const moteur = carte(target, 'Payant à la seconde').textContent;
  for (const [definition, prix] of Object.entries(tarifsSeconde.wan)) {
    const texte = carte(target, definition === '720p' ? 'Pour publier' : 'Pour les essais').textContent;
    expect(texte).toContain(`${prixDollars(prix)} la seconde`);
    expect(texte).toContain(`${prixDollars(prix * 10)} pour une scène de 10 s`);
    expect(moteur).toContain(`${prixDollars(prix)} la seconde`);
  }
  expect(moteur).toContain(`${prixDollars(tarifsSeconde.wan['720p'] * 10)} pour une scène de 10 s`);
  expect(target.textContent).not.toMatch(/\$US pour un essai/);
});

// L’apprendre après les réglages de Grok, c’est l’apprendre trop tard pour choisir Happy Wan.
test('la carte de Grok dit avant le choix que Grok peut garder les textes et les images', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'wan' });
  expect(carte(target, 'Sans frais en plus').textContent).toMatch(
    /Grok peut garder tes textes et tes images, et s’en servir pour s’entraîner/,
  );
});

// La clé ne s’affiche plus jamais une fois enregistrée : « Voir ma clé » promettait le contraire.
test('le bouton de la clé Higgsfield ne promet pas de la montrer', async () => {
  const target = await ouvrir(SettingsMedia, { moteurVideo: 'wan' });
  const noms = [...target.querySelectorAll('button')].map((b) => b.textContent.trim());
  expect(noms).toContain('Gérer ma clé Higgsfield');
  expect(noms.join('|')).not.toMatch(/Voir ma clé/);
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
  const publier = carte(target, 'Pour publier');
  expect(publier.textContent).toMatch(/720p[\s\S]*Recommandé\s*Pour publier/);
  expect(publier.getAttribute('aria-pressed')).toBe('true');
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

// Sans ce bouton, il fallait chercher soi-même le dossier dans le Finder. S’il a disparu, l’écran dit quoi faire.
test('« Ouvrir le dossier » ouvre la destination en cours et dit quoi faire s’il a disparu', async () => {
  const ouvrirDossier = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('studio', { ...window.studio, dossier: { ...window.studio?.dossier, ouvrir: ouvrirDossier } });
  const target = await ouvrir(SettingsFiles);
  const bouton = [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Ouvrir le dossier');
  bouton.click();
  await vi.waitFor(() => expect(ouvrirDossier).toHaveBeenCalledWith());
  expect(target.querySelector('[role=alert]')).toBeNull();
  ouvrirDossier.mockRejectedValue(new Error('Dossier inaccessible'));
  bouton.click();
  await vi.waitFor(() => expect(target.querySelector('[role=alert]')?.textContent).toContain('Changer de dossier'));
  vi.unstubAllGlobals();
});

// Le menu disait « Téléchargements », la page « Téléchargements/Studio » : deux dossiers pour qui cherche ses films.
test.each([
  ['Téléchargements/Mes fruits', null],
  ['Vidéos', { id: 'x', name: 'Vidéos' }],
])('le menu et la page écrivent le même dossier, « %s »', async (attendu, outDir) => {
  production.outDir = outDir;
  const children = createRawSnippet(() => ({ render: () => '<p></p>' }));
  const target = await ouvrir(SettingsPage, { folder: 'Mes fruits' }, { view: 'folder', onselect: vi.fn(), children });
  expect(target.querySelector('#choix-folder').textContent).toBe(attendu);
  expect(target.querySelector('dd').textContent).toBe(attendu);
});

test('changer de dossier : les anciens films restent où ils sont et se regardent toujours dans ClipClap', async () => {
  const target = await ouvrir(SettingsFiles);
  const promesse = 'les anciens films restent où ils sont et se regardent toujours dans ClipClap';
  expect(target.textContent).toContain(promesse);
  production.outDir = { id: 'x', name: 'Vidéos' };
  await tick();
  expect(target.textContent).toContain(promesse);
  expect(target.textContent).not.toContain('plus depuis ClipClap');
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
