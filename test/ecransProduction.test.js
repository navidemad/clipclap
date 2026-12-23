import { createRawSnippet, mount, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import BilanFilm from '../src/components/BilanFilm.svelte';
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
  production.couperBlancs = true;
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
    production.couperBlancs = false;
    production.state.clipSeconds = undefined;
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
