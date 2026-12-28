import { createRawSnippet, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import MontageView from '../src/components/MontageView.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

// Des réglages ouverts à côté des problèmes détournaient de la décision à prendre : l’écran n’en montre qu’un à la fois.
let app, target, trouves;
const probleme = (n) => ({ cle: `video:${n}`, nature: 'video', n, titre: '', constats: ['Durée.'], correction: '', sure: true });
beforeEach(() => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.state = { jobs: {} };
  production.ready = {};
  production.urls = {};
  for (const { n } of production.pkg.scenes) {
    production.ready[`video:${n}`] = true;
    production.urls[`video:${n}`] = `/media/${n}`;
  }
  trouves = new SvelteMap();
});
afterEach(async () => {
  await unmount(app);
  target.remove();
  production.ready = {};
  production.urls = {};
});
async function ouvrir(props = {}) {
  target = document.createElement('div');
  document.body.append(target);
  const base = {
    onexport: vi.fn(),
    shots: [],
    selected: 1,
    verifier: createRawSnippet(() => ({ render: () => '<p>À vérifier</p>' })),
    verification: { propositions: () => [...trouves.values()] },
  };
  // Un étalement figerait un accesseur : la scène doit pouvoir changer en cours de test.
  app = mount(MontageView, { target, props: Object.defineProperties(base, Object.getOwnPropertyDescriptors(props)) });
  await tick();
}
const signaler = async (n) => {
  trouves.set(n, probleme(n));
  await tick();
};
const sousTitres = () => target.querySelector('#tSousTitres, #detail');
async function volet(ouvert) {
  const details = target.querySelector('#detail details');
  details.open = ouvert;
  details.dispatchEvent(new Event('toggle'));
  await tick();
}

test('un problème à trancher prend la place des sous-titres, qui reviennent une fois tout réglé', async () => {
  await ouvrir();
  // Pendant que la vérification tourne sans rien trouver, l’écran ne change pas.
  expect(sousTitres()).toBeTruthy();
  await signaler(1);
  expect(sousTitres()).toBeNull();
  expect(target.textContent).toContain('À vérifier');
  // Les problèmes n’empêchent ni d’exporter ni de régler les sous-titres.
  expect(target.querySelector('#nextStep').textContent).toContain('Passer à l’export');
  target.querySelector('#montrerSousTitres').click();
  await tick();
  expect(sousTitres()).toBeTruthy();
  [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Masquer').click();
  await tick();
  expect(sousTitres()).toBeNull();
  trouves.clear();
  await tick();
  expect(sousTitres()).toBeTruthy();
});

test('un problème trouvé pendant un réglage ne fait pas perdre la saisie', async () => {
  await ouvrir();
  await volet(true);
  const champ = target.querySelector('[name=start0]');
  champ.value = '1.25';
  await signaler(2);
  expect(target.querySelector('[name=start0]')).toBe(champ);
  expect(champ.value).toBe('1.25');
});

test('un volet refermé avant la découverte ne compte plus comme un réglage en cours', async () => {
  await ouvrir();
  await volet(true);
  await volet(false);
  await signaler(2);
  expect(sousTitres()).toBeNull();
});

test('une scène venue de l’export sans carte à elle montre ses sous-titres : ce sont eux qui demandent un regard', async () => {
  trouves.set(1, probleme(1));
  await ouvrir({ selected: 2, aRevoir: 2 });
  expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
  await unmount(app);
  target.remove();
  // La vérification reprend parfois en arrivant : ce qu’elle trouve ensuite n’efface pas la scène demandée.
  trouves.clear();
  await ouvrir({ selected: 2, aRevoir: 2 });
  await signaler(1);
  expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
  trouves.set(1, probleme(1));
  await unmount(app);
  target.remove();
  await ouvrir({ selected: 1, aRevoir: 1 });
  expect(sousTitres()).toBeNull();
});

test('changer de scène ferme le volet : le réglage de la scène quittée ne retient plus les sous-titres', async () => {
  const choix = new SvelteMap([['n', 1]]);
  await ouvrir({
    get selected() {
      return choix.get('n');
    },
  });
  await volet(true);
  choix.set('n', 2);
  await tick();
  await signaler(3);
  expect(sousTitres()).toBeNull();
});
