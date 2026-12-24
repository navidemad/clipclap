import { createRawSnippet, mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import BilanFilm from '../src/components/BilanFilm.svelte';
import Correction from '../src/components/Correction.svelte';
import FilmSummary from '../src/components/FilmSummary.svelte';
import MontageView from '../src/components/MontageView.svelte';
import SceneInspector from '../src/components/produce/SceneInspector.svelte';
import { production } from '../src/lib/production.svelte';
import { videoBatchLabel } from '../src/lib/refs';
import { fixture, parse } from './load';

let app;
function ouvrir(composant, props = {}) {
  const target = document.createElement('div');
  app = mount(composant, { target, props });
  return target;
}
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  production.running = false;
});
function film() {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.state.bilan = undefined;
  production.ready = {};
  production.urls = {};
  for (const { n } of production.pkg.scenes) {
    production.ready[`video:${n}`] = true;
    production.urls[`video:${n}`] = `/media/${n}`;
    production.voix[`/media/${n}`] = [{ start: 0.5, end: 2 }];
  }
}

test('le bilan du montage n’alerte que si une voix manque, pas quand le calage automatique a réussi', () => {
  film();
  const cale = ouvrir(FilmSummary);
  expect(cale.textContent).toContain('Sous-titres calés sur les voix');
  expect(cale.querySelector('.text-warning')).toBeNull();
});

test('une scène sans voix repérée est nommée, une écoute en cours n’est pas un défaut', async () => {
  film();
  delete production.voix['/media/2'];
  const ecoute = ouvrir(FilmSummary);
  expect(ecoute.textContent).toContain('écoute des voix en cours');
  expect(ecoute.querySelector('.text-warning')).toBeNull();
  await unmount(app);
  production.voix['/media/2'] = [];
  expect(ouvrir(FilmSummary).querySelector('.text-warning').textContent).toMatch(/la scène 2$/);
});

test('les temps se règlent sur toute la vidéo reçue, même quand le film en coupe les blancs', async () => {
  film();
  production.state.clipSeconds = { 'video:1': 6 };
  production.voix['/media/1'] = [{ start: 1.5, end: 4 }];
  try {
    const finish = createRawSnippet(() => ({ render: () => '<i></i>' }));
    const props = { finish, shots: [], selected: 1, onexport() {}, onpreview() {}, onview() {} };
    // Un maximum à 3 s refuserait un repère que le créateur entend à 4 s dans la prise.
    expect(ouvrir(MontageView, props).querySelector('[name=end0]').max).toBe('6');
    await unmount(app);
    const scene = production.timeline[0];
    expect(scene.dur).toBeLessThan(4);
    expect(ouvrir(SceneInspector, { scene, alerts: [], late: false, onview() {} }).querySelector('[name=end0]').max).toBe('6');
  } finally {
    production.state.clipSeconds = undefined;
  }
});

test('dans la fiche, refaire et corriger sont aussi accessibles pour l’image que pour la vidéo', async () => {
  film();
  production.ready = Object.fromEntries(production.jobs.map((j) => [j.out, true]));
  production.state.imagesApproved = true;
  production.state.magi = undefined;
  production.urls['scene:1'] = '/media/image';
  const fiche = ouvrir(SceneInspector, { scene: production.timeline[0], alerts: [], late: false, onview() {} });
  const visibles = [...fiche.querySelectorAll('button')].filter((b) => !b.closest('[role=menu], dialog')).map((b) => b.textContent.trim());
  expect(visibles.filter((t) => t === 'Refaire')).toHaveLength(2);
  expect(visibles.filter((t) => t === 'Corriger la consigne')).toHaveLength(2);
  expect(visibles).not.toContain('Télécharger');
  const menu = fiche.querySelector('[role=menu]').textContent;
  expect(menu).toContain('Télécharger');
  expect(menu).toContain('Comparer une variante');
  // Refaire une image consomme une génération : le bouton visible ouvre la confirmation, il n’envoie rien.
  const envoi = vi.spyOn(production, 'runOne').mockResolvedValue();
  const refaire = [...fiche.querySelectorAll('button[id^="action-img"]')][0];
  HTMLDialogElement.prototype.showModal ??= () => {};
  refaire.click();
  expect(envoi).not.toHaveBeenCalled();
  envoi.mockRestore();
});

// Corriger réécrit la consigne sans toucher à l’image : sans suite proposée, le créateur croyait l’image corrigée.
test('une consigne corrigée propose de refaire l’image, sans rien envoyer d’elle-même', async () => {
  film();
  production.ready = Object.fromEntries(production.jobs.map((j) => [j.out, true]));
  const job = production.jobs.find((j) => j.id === 'img:1');
  const conseil = vi.spyOn(production, 'conseiller').mockResolvedValue('Garde la clé dans sa main droite.');
  const appliquer = vi.spyOn(production, 'appliquerCorrection').mockResolvedValue(true);
  const onrefaire = vi.fn();
  HTMLDialogElement.prototype.showModal ??= () => {};
  const cible = ouvrir(Correction, { job, onrefaire });
  const clic = async (texte) => {
    await vi.waitFor(() => expect(cible.textContent).toContain(texte));
    [...cible.querySelectorAll('button')].find((b) => b.textContent.trim() === texte).click();
  };
  try {
    await clic('Corriger la consigne');
    await clic('Demander une correction');
    await clic('Enregistrer la consigne');
    await vi.waitFor(() => expect(cible.textContent).toContain('L’image actuelle ne change pas'));
    expect(onrefaire).not.toHaveBeenCalled();
    await clic('Refaire maintenant');
    expect(onrefaire).toHaveBeenCalledOnce();
  } finally {
    conseil.mockRestore();
    appliquer.mockRestore();
  }
});

test('le prix accepté s’affiche pendant la génération, avant que le film soit relu', () => {
  film();
  production.running = true;
  production.lots = { [production.pkg.id]: { ids: ['vid:1'], since: 0, usd: 0.3 } };
  expect(ouvrir(BilanFilm).textContent).toMatch(/Prix accepté pour l’envoi en cours\s*0,30/);
});

test('« dernière vidéo » suppose qu’il y en a eu d’autres', () => {
  expect(videoBatchLabel(1, 1)).toBe('Générer la vidéo');
  expect(videoBatchLabel(1, 3)).toBe('Générer la dernière vidéo');
  expect(videoBatchLabel(3, 3)).toBe('Générer les 3 vidéos');
  expect(videoBatchLabel(2, 3)).toBe('Générer les 2 vidéos restantes');
});
