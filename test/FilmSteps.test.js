import { flushSync, mount, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmSteps from '../src/components/FilmSteps.svelte';
import { createHead, phaseDone, phaseOf, productionStage, stages, stepCounts, stepOf, stepPath } from '../src/lib/filmSteps';

test.each([0, 1, 2, 3, 4, 5, 6, 7, 8])('à l’étape %i, seules les étapes terminées permettent de revenir en arrière', async (current) => {
  const target = document.createElement('div');
  const onreview = vi.fn();
  const component = mount(FilmSteps, { target, props: { current, onreview } });
  try {
    const steps = target.querySelectorAll('li');
    expect(steps).toHaveLength(9);
    expect(target.querySelectorAll('[aria-current=step]')).toHaveLength(1);
    expect(steps[current].getAttribute('aria-current')).toBe('step');
    for (const [i, step] of steps.entries()) {
      if (i < current) {
        expect(step.querySelector('svg')).toBeTruthy();
        step.querySelector('button:not([data-phase])').click();
        expect(onreview).toHaveBeenLastCalledWith(i);
      } else {
        expect(step.querySelector('button:not([data-phase]), a, svg')).toBeNull();
      }
    }
    expect(onreview).toHaveBeenCalledTimes(current);
  } finally {
    await unmount(component);
  }
});

// Dans une fenêtre large, le bandeau tient sur une ligne : une phase repliée doit rester atteignable,
// sinon revoir la source depuis la production deviendrait impossible.
test('une phase repliée se déplie d’un clic et dit combien d’étapes sont terminées', async () => {
  const target = document.createElement('div');
  const component = mount(FilmSteps, { target, props: { current: 5, onreview: () => {} } });
  try {
    const folded = () => [...target.querySelectorAll('[data-phase]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
    expect(folded()).toEqual(['Voir les étapes :Préparer 4/4', 'Voir les étapes :Finir 0/2']);
    target.querySelector('[data-phase]').click();
    flushSync();
    expect(folded()).toEqual(['Voir les étapes :Produire · 6 Images 1/3', 'Voir les étapes :Finir 0/2']);
  } finally {
    await unmount(component);
  }
});

// Le compteur dit où en est la production sans ouvrir l’étape. Un total inventé pour une étape
// sans fichier (film qui réutilise ses planches) annoncerait un travail qui n’existe pas.
test('les compteurs suivent les fichiers prêts et ignorent une étape sans fichier à créer', () => {
  const jobs = [
    { group: 'scene', kind: 'image', out: 'scene:1' },
    { group: 'scene', kind: 'image', out: 'scene:2' },
    { group: 'scene', kind: 'video', out: 'video:1' },
    { group: 'mini', kind: 'image', out: 'mini' },
  ];
  expect(stepCounts(jobs, { 'scene:1': true, mini: true })).toEqual({ [stepOf('Images')]: '1/2', [stepOf('Vidéos')]: '0/1' });
});

// La validation des images est un affichage de l’étape Images, pas une étape : le film n’atteint
// les vidéos qu’une fois les images validées, sans traverser une étape vide entre les deux.
test('les images prêtes mais non validées gardent le film à l’étape Images', () => {
  expect(stages).not.toContain('Validation');
  expect(productionStage(false, true, true, false)).toBe(stepOf('Images'));
  expect(productionStage(false, true, false, false)).toBe(stepOf('Images'));
  expect(productionStage(false, true, true, true)).toBe(stepOf('Vidéos'));
  expect(stepOf('Vidéos')).toBe(stepOf('Images') + 1);
});

test('une phase compte les étapes qui précèdent la dernière atteinte', () => {
  expect([0, 1, 2].map((p) => phaseDone(p, 5))).toEqual([4, 1, 0]);
  expect(phaseOf(3)).toBe(0);
  expect(phaseOf(4)).toBe(1);
  expect(phaseOf(8)).toBe(2);
});

// L’en-tête d’étape est la première chose lue en ouvrant un brouillon. Une consigne qui ne suit pas
// l’état réel (demander une validation pendant que l’IA écrit, par exemple) enverrait cliquer dans le vide.
test('l’en-tête de Créer suit ce que le brouillon attend, pas seulement le numéro de l’étape', () => {
  const s = { video: true, chat: false, writing: false, concepts: false, resume: false, writer: 'ChatGPT' };
  expect(createHead(0, s).title).toBe('Vérifie la source');
  expect(createHead(0, { ...s, video: false }).title).toBe('Prépare la source');
  expect(createHead(1, s).title).toBe('Choisis tes personnages');
  expect(createHead(2, { ...s, writing: true }).title).toBe('ChatGPT prépare l’adaptation');
  expect(createHead(2, { ...s, chat: true, concepts: true }).title).toBe('Choisis un concept');
  expect(createHead(2, { ...s, chat: true }).title).toBe('Relis l’adaptation');
  expect(createHead(3, { ...s, chat: true, writing: true }).title).toBe('ChatGPT écrit le scénario');
  expect(createHead(3, { ...s, chat: true, resume: true }).title).toBe('Reprends l’import du scénario');
  expect(stepPath(5)).toBe('Produire · Images');
});

// Parti d’une idée, il n’y a ni vidéo ni transcription : une consigne qui parle d’adapter une source
// enverrait le créateur chercher un fichier qu’il n’a pas.
test('parti d’une idée, l’en-tête parle de l’histoire et jamais de la source', () => {
  const s = { video: false, chat: false, writing: false, concepts: false, resume: false, writer: 'ChatGPT', idea: true };
  expect(createHead(0, s)).toEqual({
    title: 'Décris ton idée',
    sub: 'Une phrase suffit. Choisis comment la développer, puis demande une histoire.',
  });
  expect(createHead(1, s).sub).toContain('demande une histoire');
  expect(createHead(2, { ...s, writing: true }).title).toBe('ChatGPT prépare ton histoire');
  expect(createHead(2, { ...s, chat: true }).title).toBe('Relis ton histoire');
  for (const step of [0, 1, 2]) expect(JSON.stringify(createHead(step, s))).not.toMatch(/source|adaptation|transcription/);
});
