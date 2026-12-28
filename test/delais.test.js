import { afterEach, expect, test, vi } from 'vitest';
import { DEF, loadSettings, saveSettings, settings, tarifsSeconde } from '../src/lib/settings.svelte';
import { read } from './load';

afterEach(() => {
  Object.assign(settings, DEF);
  vi.unstubAllGlobals();
});

// Ces réglages n’ont plus d’écran. Un ancien « non » resterait actif sans que personne puisse le retrouver.
test('les réglages retirés disparaissent au chargement et à la prochaine sauvegarde, sans toucher aux autres', async () => {
  const retires = { botRefs: false, continuity: false, botTemplate: 'Plan {scene} : {prompt}', botTimeout: 2, imgTimeout: 1 };
  const gardes = { folder: 'Mes fruits', moteurVideo: 'wan', definitionWan: '480p', profile: 'quality' };
  const ecrire = vi.fn();
  vi.stubGlobal('fetch', async () => new Response('consigne'));
  vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: { ...retires, ...gardes } }), ecrire } });
  await loadSettings();
  await saveSettings('run');
  const [{ settings: ecrits }] = ecrire.mock.lastCall;
  expect(ecrits).toMatchObject(gardes);
  for (const cle of Object.keys(retires)) {
    expect(settings).not.toHaveProperty(cle);
    expect(ecrits).not.toHaveProperty(cle);
  }
});

// Deux prix différents pour le même moteur feraient douter du montant à payer.
test('les tarifs des cartes sont ceux du guide', () => {
  const guide = read('SETUP.md');
  const prix = (n) => n.toFixed(2).replace('.', ',') + ' $';
  expect(guide).toContain(`${prix(tarifsSeconde.wan['720p'])} par seconde en 720p, ${prix(tarifsSeconde.wan['480p'])} en 480p`);
  const { seedance } = tarifsSeconde;
  expect(guide).toContain(`${seedance['720p']} crédits par seconde en 720p, ${seedance['480p']} crédits en 480p`);
});

// Magi 2 et Happy Wan partagent la clé Higgsfield. Revenir à Grok, le moteur par défaut, demanderait un abonnement de plus.
test('un réglage Magi 2 passe à Happy Wan, un moteur inconnu revient au défaut', async () => {
  vi.stubGlobal('fetch', async () => new Response('miniature'));
  for (const [lu, attendu] of [
    ['magi', 'wan'],
    ['inconnu', DEF.moteurVideo],
  ]) {
    vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: { moteurVideo: lu } }) } });
    await loadSettings();
    expect(settings.moteurVideo).toBe(attendu);
  }
});

test('la définition des essais survit au redémarrage, et une valeur inconnue revient au 720p', async () => {
  vi.stubGlobal('fetch', async () => new Response('miniature'));
  // Le 1080p, deux fois plus cher, n’est pas proposé : le lire ne doit pas doubler la facture.
  for (const [lue, attendue] of [
    ['480p', '480p'],
    ['1080p', '720p'],
    [undefined, '720p'],
  ]) {
    vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: { definitionWan: lue } }) } });
    await loadSettings();
    expect(settings.definitionWan).toBe(attendue);
  }
});
