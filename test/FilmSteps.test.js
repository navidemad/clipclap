import { mount, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmSteps from '../src/components/FilmSteps.svelte';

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
        step.querySelector('button').click();
        expect(onreview).toHaveBeenLastCalledWith(i);
      } else {
        expect(step.querySelector('button, a, svg')).toBeNull();
      }
    }
    expect(onreview).toHaveBeenCalledTimes(current);
  } finally {
    await unmount(component);
  }
});
