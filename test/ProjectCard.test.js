import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Bandeau from '../src/components/Bandeau.svelte';
import ProjectCard from '../src/components/ProjectCard.svelte';

let app;
let target;
const montrer = (composant, props) => {
  target = document.createElement('div');
  app = mount(composant, { target, props });
  return target;
};
afterEach(async () => {
  await unmount(app);
});

const carte = (props = {}, projet = {}) =>
  montrer(ProjectCard, {
    project: { key: 'pkg:f1', title: 'La Robe Volée', origin: 'Vidéo', status: 'Film prêt', at: 0, ...projet },
    status: 'Film prêt',
    preview: '/media/affiche',
    brouillon: true,
    onopen: vi.fn(),
    onaction: vi.fn(),
    ...props,
  });
const actions = () => [...target.querySelectorAll('button:not([data-project])')];

// Renommer et Supprimer n’étaient que du texte : le créateur ne voyait pas que ce sont des boutons.
test.each([
  ['un film seul', {}, {}],
  ['un film publié', {}, { publie: 1 }],
  ['un épisode', { episode: 2 }, {}],
])('chaque action de la carte d’%s a la bordure d’un bouton', (_cas, props, projet) => {
  carte(props, projet);
  expect(actions().length).toBeGreaterThan(3);
  // L’action principale a son fond plein : elle se voit sans bordure.
  for (const b of actions().filter((b) => !/\bbg-drama\b/.test(b.className)))
    expect(b.classList.contains('border'), b.textContent).toBe(true);
  // Supprimer reste reconnaissable parmi des boutons de même forme.
  expect(actions().find((b) => b.textContent.trim() === 'Supprimer').className).toMatch(/\btext-danger\b/);
});

// Cliquer sur l’image ouvrait le film, mais rien ne le disait : on ne voyait que renommer et supprimer.
test.each([
  ['Film prêt', 'Regarder le film'],
  ['Montage préparé', 'Continuer'],
  ['Production · 1 vidéo sur 3', 'Continuer'],
])('un projet « %s » propose d’abord « %s », seule action principale, comme l’image', (status, nom) => {
  const onopen = vi.fn();
  carte({ status, onopen });
  const principales = actions().filter((b) => /\bbg-drama\b/.test(b.className));
  expect(principales.map((b) => b.textContent.trim())).toEqual([nom]);
  principales[0].click();
  target.querySelector('[data-project]').click();
  expect(onopen).toHaveBeenCalledTimes(2);
});

// Quinze dégradés côte à côte ne désignent plus rien : seuls les films qui attendent un geste gardent le leur.
test.each([
  ['publié', 'Film prêt', { publie: 1 }, 'Regarder le film'],
  ['en production', 'En production', {}, 'Continuer'],
])('un film %s garde son bouton, sans le dégradé', (_cas, status, projet, nom) => {
  carte({ status }, projet);
  expect(actions()[0].textContent.trim()).toBe(nom);
  expect(actions().filter((b) => /\bbg-drama\b/.test(b.className))).toEqual([]);
});

test('la carte ne propose plus de variante : une suite ou un nouveau projet couvrent ce besoin', () => {
  carte();
  const noms = actions().map((b) => b.textContent.trim());
  expect(noms).toContain('Créer l’épisode suivant');
  expect(noms.join('|')).not.toMatch(/variante/i);
});

// À côté d’une petite image, le titre et l’état se lisaient mal : l’image prend la largeur, le reste vient dessous.
test.each([
  ['avec son image', '/media/affiche'],
  ['sans image', null],
])('un projet %s garde un cadre de même taille, au-dessus de son titre et de ses boutons', (_cas, preview) => {
  carte({ preview });
  const [cadre, texte] = target.querySelector('[data-project]').children;
  expect(cadre.className).toMatch(/\bw-full\b/);
  expect(cadre.className).toMatch(/aspect-\[3\/4\]/);
  expect(!!cadre.querySelector('img')).toBe(!!preview);
  expect(!!cadre.querySelector('svg')).toBe(!preview);
  expect(texte.textContent).toContain('La Robe Volée');
  expect(texte.compareDocumentPosition(actions()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

// Le 3:4 coupe un quart de l’image : l’affiche garde ses marges autour du titre, la planche le nom écrit tout en haut.
test('le cadrage garde le titre d’une affiche et le nom d’une planche', async () => {
  carte({}, { mini: true });
  expect(target.querySelector('img').className).toContain('object-[50%_36%]');
  await unmount(app);
  carte({}, { sheets: ['char:LINA'] });
  expect(target.querySelector('img').className).toContain('object-top');
});

// « Dossier » sans bordure passait pour une étiquette : le bouton dit ce qu’il fait et se voit.
test('le bandeau d’un film montre « Accéder au dossier » comme un bouton', () => {
  const ondossier = vi.fn();
  montrer(Bandeau, { title: 'La Robe Volée', film: true, loading: false, onreview: vi.fn(), ondossier });
  const bouton = [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Accéder au dossier');
  expect(bouton.classList.contains('border')).toBe(true);
  // À la voix, on dit ce qu’on lit : le nom accessible commence par le libellé visible.
  expect(bouton.getAttribute('aria-label')).toMatch(/^Accéder au dossier/);
  bouton.click();
  expect(ondossier).toHaveBeenCalledOnce();
});

// Sauvegarder demandait d’atteindre la publication ou de descendre sous la frise : le geste sert à toutes les étapes.
test('le bandeau d’un film sauvegarde le projet, et dit pourquoi il attend pendant une production', async () => {
  const onsauver = vi.fn();
  const bandeau = { title: 'La Robe Volée', film: true, loading: false, onreview: vi.fn(), onsauver };
  const bouton = () => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Sauvegarder le projet');
  montrer(Bandeau, bandeau);
  bouton().click();
  expect(onsauver).toHaveBeenCalledOnce();
  await unmount(app);
  montrer(Bandeau, { ...bandeau, occupe: true });
  expect(bouton().disabled).toBe(true);
  expect(bouton().title).toContain('Attends la fin de la production');
});
