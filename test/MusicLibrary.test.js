import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));

import MusicLibrary from '../src/components/MusicLibrary.svelte';
import { acp } from '../src/lib/acp';
import { bibliotheque, catalogue } from '../src/lib/musiques';
import { musiques } from '../src/lib/musiques.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

let app, target, garde;
beforeEach(() => {
  garde = {};
  vi.spyOn(window.studio.stockage, 'lire').mockImplementation(async () => structuredClone(garde));
  vi.spyOn(window.studio.stockage, 'ecrire').mockImplementation(async (o) => void Object.assign(garde, JSON.parse(JSON.stringify(o))));
  acp.mockReset();
  musiques.liste = bibliotheque();
  musiques.erreur = undefined;
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.pkg.meta = ['Musique : Drame, scène 2 — l’aveu brise l’amitié.'];
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
});
async function ouvrir(props = {}) {
  target = document.createElement('div');
  app = mount(MusicLibrary, { target, props });
  await vi.waitFor(() => expect(window.studio.stockage.lire).toHaveBeenCalled());
  await tick();
}
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
const reponse = (raisons) => ({ data: JSON.stringify(raisons.map((raison, i) => ({ index: i + 3, scene: 1, raison }))) });

test('une musique est proposée avec la raison du scénario, deux autres dessous, sans rien demander à une IA', async () => {
  await ouvrir();
  const principale = target.querySelector('[role=group]');
  expect(principale.textContent).toContain('L’aveu brise l’amitié.');
  // Choisir sans tout écouter : chaque titre proposé dit son style.
  expect(principale.textContent).toContain('Pop russe, lente et mélancolique');
  expect(target.querySelector('[aria-label="Autres musiques proposées"] li').textContent).toContain('Ballade au piano');
  expect(target.querySelectorAll('[aria-label="Autres musiques proposées"] li')).toHaveLength(2);
  expect(acp).not.toHaveBeenCalled();
});

test('les idées de ChatGPT ne partent qu’au clic, remplacent la proposition et survivent à la fermeture de l’écran', async () => {
  let repondre;
  acp.mockReturnValue(new Promise((ok) => (repondre = ok)));
  await ouvrir();
  bouton('Demander 3 idées à ChatGPT').click();
  await tick();
  expect(bouton('Arrêter')).toBeTruthy();
  // Quitter le montage pendant la réponse ne la perd pas : elle compte déjà dans l’abonnement.
  await unmount(app);
  repondre(reponse(['Elle porte la vengeance.', 'Plus douce.', 'Plus rapide.']));
  await vi.waitFor(() => expect(garde.musiques?.idees[production.pkg.id]).toHaveLength(3));
  await ouvrir();
  const principale = target.querySelector('[role=group]');
  expect(principale.textContent).toContain('Proposée par ChatGPT');
  expect(principale.textContent).toContain(catalogue[3].titre);
  expect(principale.textContent).toContain('Elle porte la vengeance.');
  bouton('Choisir cette musique').click();
  await vi.waitFor(() => expect(garde.musiques.films[production.pkg.id]).toBe(catalogue[3].id));
  await tick();
  expect(target.querySelector('[role=group]').textContent).toContain('Choisie pour ce film');
});

test('une réponse hors du catalogue est refusée, avec de quoi continuer sans ChatGPT', async () => {
  acp.mockResolvedValue({ data: '[{"index":999,"scene":1,"raison":"Titre inventé"}]' });
  await ouvrir();
  bouton('Demander 3 idées à ChatGPT').click();
  await vi.waitFor(() => expect(target.querySelector('[role=alert]')?.textContent).toContain('choisis dans le catalogue'));
  expect(target.textContent).not.toContain('Titre inventé');
  expect(garde.musiques).toBeUndefined();
});

test('un son importé choisi rappelle de vérifier qu’il est disponible', async () => {
  const film = production.pkg.id;
  garde = { musiques: { imports: [{ id: '12', titre: 'Son original', artiste: 'Jean' }], films: { [film]: 'tt:12' } } };
  await ouvrir();
  await vi.waitFor(() => expect(target.querySelector('[role=group]')?.textContent).toContain('Son original — Jean'));
  expect(target.querySelector('[role=group]').textContent).toContain('Vérifie qu’il est disponible');
});
