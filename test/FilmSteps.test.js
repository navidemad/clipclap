import { flushSync, mount, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmSteps from '../src/components/FilmSteps.svelte';
import { phaseDone, phaseOf, stepCounts, stepOf } from '../src/lib/filmSteps';

test.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])('à l’étape %i, seules les étapes terminées permettent de revenir en arrière', async (current) => {
  const target = document.createElement('div');
  const onreview = vi.fn();
  const component = mount(FilmSteps, { target, props: { current, onreview } });
  try {
    const steps = target.querySelectorAll('li');
    expect(steps).toHaveLength(10);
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
    expect(folded()).toEqual(['Voir les étapes :Produire · 6 Images 1/4', 'Voir les étapes :Finir 0/2']);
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

test('une phase compte les étapes qui précèdent la dernière atteinte', () => {
  expect([0, 1, 2].map((p) => phaseDone(p, 5))).toEqual([4, 1, 0]);
  expect(phaseOf(3)).toBe(0);
  expect(phaseOf(4)).toBe(1);
  expect(phaseOf(9)).toBe(2);
});
