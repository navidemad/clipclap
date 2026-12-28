import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ConfirmationMagi from '../src/components/ConfirmationMagi.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

let app;
let target;
const ancien = window.studio.higgsfield;
beforeEach(() => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.buildJobs();
  production.ready = {};
  vi.spyOn(production, 'verifierAvantPrix').mockResolvedValue([]);
  window.studio.higgsfield = { estimer: vi.fn(async () => ({ usd: 0.6 })) };
});
afterEach(async () => {
  await unmount(app);
  production.aConfirmer = undefined;
  production.ready = {};
  production.state = { jobs: {} };
  window.studio.higgsfield = ancien;
  vi.restoreAllMocks();
});
async function demander(nombre) {
  const lancer = vi.fn();
  const taches = production.jobs.filter((j) => j.kind === 'video').slice(0, nombre);
  vi.spyOn(production, 'maxVideos').mockReturnValue(nombre);
  production.aConfirmer = { titre: 'Essai', moteur: 'wan', definition: '720p', taches, lancer };
  target = document.createElement('div');
  app = mount(ConfirmationMagi, { target });
  await vi.waitFor(() => expect(target.textContent).toMatch(/Payer|Redemander le prix/));
  await tick();
  return { lancer, taches };
}
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(texte));
/** Ce que le créateur voit : le texte réservé aux lecteurs d’écran ne compte pas. */
const visible = () =>
  [...target.querySelectorAll('p')]
    .filter((p) => !p.classList.contains('sr-only'))
    .map((p) => p.textContent)
    .join('\n');

test('pour une vidéo, le montant n’est écrit que dans le bouton et reste celui d’Higgsfield', async () => {
  const { lancer, taches } = await demander(1);
  expect(visible()).toMatch(/1 vidéo Happy Wan · \d+ s · 720p/);
  expect(visible()).not.toMatch(/\$US|débitera|promotion/);
  // Ce qui quitte l’ordinateur se dit toujours avant de payer (docs/SECURITY.md).
  expect(visible()).toContain('partent chez Higgsfield');
  expect(bouton('Payer').textContent).toMatch(/Payer 0,60\s\$US et générer/);
  bouton('Payer').click();
  expect(lancer).toHaveBeenCalledExactlyOnceWith({ moteur: 'wan', definition: '720p', usd: { [taches[0].id]: 0.6 } });
});

test('pour une vidéo, les avertissements qui changent la décision restent visibles', async () => {
  const video = production.jobs.find((j) => j.kind === 'video');
  production.ready[video.out] = true;
  production.state.jobs[video.id] = { st: 'err', pendingResult: true, request: { id: 'demande' } };
  await demander(1);
  expect(visible()).toContain('Elle peut déjà être facturée');
  expect(visible()).toContain('La vidéo actuelle reste dans les prises');
});

test('sans prix, une vidéo ne peut pas être payée', async () => {
  window.studio.higgsfield.estimer.mockResolvedValue({ code: 'reseau', message: 'Higgsfield ne répond pas.' });
  const { lancer } = await demander(1);
  expect(target.querySelector('[role=alert]').textContent).toContain('Higgsfield ne répond pas.');
  expect(bouton('Payer')).toBeUndefined();
  expect(lancer).not.toHaveBeenCalled();
});

// Remarque d’un créateur : le bouton dit déjà le montant, le reste du texte cachait la seule ligne utile.
test('un lot n’écrit le montant que dans le bouton, et garde ce qui protège dans une aide repliée', async () => {
  const { lancer } = await demander(3);
  expect(visible()).not.toMatch(/\$US|débitera|promotion/);
  expect(visible()).toContain('Pour relire les consignes avant de payer');
  expect(bouton('Payer').textContent).toMatch(/Payer 1,80\s\$US et générer/);
  const aide = target.querySelector('details');
  expect(aide.open).toBe(false);
  expect(aide.textContent).toContain('n’est pas facturée');
  // Ce qui quitte l’ordinateur se dit toujours avant de payer (docs/SECURITY.md).
  expect(aide.textContent).toContain('partent chez Higgsfield');
  expect(visible()).toMatch(/Le plus long.*une seule autre vidéo/);
  const choix = target.querySelector('[aria-label="Vidéos à la fois"]').querySelectorAll('button');
  choix[1].click();
  await tick();
  expect(visible()).toMatch(/Plus rapide.*deux autres vidéos.*payées/);
  choix[2].click();
  await tick();
  expect(visible()).toMatch(/trois autres vidéos.*payées/);
  bouton('Payer').click();
  expect(lancer.mock.calls[0][0].simultanees).toBe(3);
});

test('un risque sur une seule scène retient le lot entier jusqu’à un accord distinct du paiement', async () => {
  const verifier = production.verifierAvantPrix.mockResolvedValue(['Scène 2 · image hors format']);
  const { lancer, taches } = await demander(3);
  expect(verifier).toHaveBeenCalledExactlyOnceWith(taches);
  expect(target.textContent).toContain('Scène 2 · image hors format');
  bouton('Payer').click();
  expect(lancer).not.toHaveBeenCalled();
  const accord = target.querySelector('input[type=checkbox]');
  accord.checked = true;
  accord.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  expect(lancer).not.toHaveBeenCalled();
  bouton('Payer').click();
  expect(lancer).toHaveBeenCalledOnce();
});

test('un fichier illisible empêche même le devis, un prix nul ne permet jamais de lancer', async () => {
  production.verifierAvantPrix.mockRejectedValueOnce(new Error('Image illisible.'));
  const { lancer } = await demander(1);
  expect(window.studio.higgsfield.estimer).not.toHaveBeenCalled();
  expect(target.textContent).toContain('Image illisible.');
  window.studio.higgsfield.estimer.mockResolvedValue({ usd: 0 });
  bouton('Redemander').click();
  await vi.waitFor(() => expect(target.textContent).toContain('Prix illisible'));
  expect(bouton('Payer')).toBeUndefined();
  expect(lancer).not.toHaveBeenCalled();
});

test('après retouche le devis précédent ne peut pas contourner le nouvel avertissement', async () => {
  const attente = Promise.withResolvers();
  window.studio.higgsfield.estimer.mockReturnValueOnce(attente.promise);
  const ouverture = demander(1);
  await vi.waitFor(() => expect(window.studio.higgsfield.estimer).toHaveBeenCalledOnce());
  production.verifierAvantPrix.mockResolvedValue(['Réplique changée']);
  production.state.magi = { 1: { texte: 'retouche', source: 'après' } };
  const { lancer } = await ouverture;
  attente.resolve({ usd: 42 });
  await tick();
  expect(bouton('Payer').textContent).toContain('0,60');
  expect(target.textContent).toContain('Réplique changée');
  expect(bouton('Payer').disabled).toBe(true);
  expect(lancer).not.toHaveBeenCalled();
});

// Chromium annonce la fermeture d’une fenêtre après coup, parfois bien après sur un ordinateur lent.
function retarderFermeture() {
  const dialog = target.querySelector('dialog');
  vi.spyOn(dialog, 'close').mockImplementation(() => dialog.removeAttribute('open'));
  return { dialog, annoncer: () => dialog.dispatchEvent(new Event('close')) };
}

// Vu sous Windows : la vidéo payée arrivait avant l’annonce, la fenêtre se rouvrait vide et bloquait tout l’écran.
test('une fois le prix accepté, un changement du film ne rouvre pas la fenêtre', async () => {
  const { lancer } = await demander(1);
  const { dialog, annoncer } = retarderFermeture();
  bouton('Payer').click();
  expect(lancer).toHaveBeenCalledOnce();
  production.state.magi = { 1: { texte: 'écrit entre-temps', source: 'après' } };
  await tick();
  expect(dialog.open).toBe(false);
  annoncer();
  await tick();
  expect(dialog.open).toBe(false);
  expect(production.aConfirmer).toBeUndefined();
});

test('annuler puis redemander aussitôt un prix garde la nouvelle demande', async () => {
  const { taches } = await demander(1);
  const { dialog, annoncer } = retarderFermeture();
  bouton('Annuler').click();
  const lancer = vi.fn();
  production.aConfirmer = { titre: 'Nouvel essai', moteur: 'wan', definition: '720p', taches, lancer };
  await tick();
  annoncer();
  await vi.waitFor(() => expect(bouton('Payer')?.disabled).toBe(false));
  expect(dialog.open).toBe(true);
  expect(target.textContent).toContain('Nouvel essai');
  bouton('Payer').click();
  expect(lancer).toHaveBeenCalledOnce();
});
