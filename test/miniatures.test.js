import { mount, tick, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import ReglagesAffiche from '../src/components/miniatures/ReglagesAffiche.svelte';
import StudioLibre from '../src/components/miniatures/StudioLibre.svelte';
import { AtelierFilm } from '../src/lib/atelier.svelte';
import { production } from '../src/lib/production.svelte';
import { texteEcrit, thumbnailPrompt } from '../src/lib/thumbnail';
import { fixture, parse } from './load';

let app;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  production.pkg = null;
  production.jobs = [];
  production.ready = {};
});
function monter(composant, props = {}) {
  const target = document.createElement('div');
  app = mount(composant, { target, props });
  return target;
}
const reglages = { title: 'Le garage de Tino ', part: '1', badge: 'long', moment: '', refs: [] };

// L’affiche disait « Viré », le champ « Partie 1 » : les réglages passaient pour ceux de l’image affichée.
test('face à une affiche déjà dessinée, le panneau s’annonce comme la prochaine version et montre son texte', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  const atelier = new AtelierFilm('essai');
  atelier.lire(reglages);
  const target = monter(ReglagesAffiche, { atelier });
  // Rien n’est encore dessiné : il n’y a pas de version à distinguer.
  expect(target.textContent).not.toContain('Prochaine version');
  production.ready = { mini: true };
  await tick();
  expect(target.querySelector('h3').textContent).toBe('Prochaine version');
  expect(target.querySelector('header').textContent).toContain('ChatGPT écrira « Le garage de Tino » et « PARTIE 1 ».');
  atelier.cover.part = '';
  await tick();
  expect(target.querySelector('header').textContent).toContain('ChatGPT écrira « Le garage de Tino ».');
});

test('le texte annoncé est celui que ChatGPT reçoit, au caractère près', () => {
  const { titre, mention } = texteEcrit(reglages);
  const demande = thumbnailPrompt('Consigne', reglages);
  expect(demande).toContain(`Titre à écrire : ${titre}\nMention à écrire : ${mention}`);
  expect(texteEcrit({ title: 'Seul', part: '' }).mention).toBe('');
});

// L’habillage couvrait l’affiche et en rognait les bords : il ne sert qu’à juger un film dans un lecteur.
test('la miniature en grand se montre seule, sans téléphone ni habillage TikTok', () => {
  const target = monter(StudioLibre);
  const grande = target.querySelector('[aria-label="Miniature en grand"]');
  expect(grande.querySelector('img')).toBeTruthy();
  expect(grande.querySelector('figure')).toBeNull();
  expect(grande.textContent.trim()).toBe('');
  expect(target.textContent).not.toContain('zones couvertes par TikTok');
});

// « Le secret du lycée » passait pour un titre déjà écrit, et le choix de l’image était loin.
test('le studio libre commence par l’image et le titre, au même endroit, et l’exemple se lit comme un exemple', () => {
  const target = monter(StudioLibre);
  const panneau = target.querySelector('form [aria-label="Réglages"]');
  expect(panneau.querySelector('input[type=file]')).toBeTruthy();
  expect(target.querySelectorAll('input[type=file]')).toHaveLength(1);
  const titre = [...panneau.querySelectorAll('label')].find((l) => l.textContent.includes('Titre sur l’image')).querySelector('input');
  expect(titre.placeholder).toBe('Ex. Le secret du lycée');
  expect(titre.value).toBe('');
});
