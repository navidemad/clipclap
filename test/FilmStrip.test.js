import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import FilmStrip from '../src/components/FilmStrip.svelte';

test('même avec 40 scènes, Tab rejoint la scène choisie puis sort du film, les flèches changent la sélection', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const shots = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, dur: 6, img: 'ready', vid: 'todo' }));
  const app = mount(FilmStrip, { target, props: { shots, selected: 25 } });
  try {
    await tick();
    const frise = target.querySelector('[aria-label="Scènes"]');
    const stops = () => [...frise.querySelectorAll('button,[tabindex]')].filter((el) => el.tabIndex === 0);
    const buttons = frise.querySelectorAll('button');
    expect(stops()).toEqual([buttons[24]]);
    buttons[24].focus();
    buttons[24].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await tick();
    expect(stops()).toEqual([buttons[25]]);
    expect(document.activeElement).toBe(buttons[25]);
    expect(buttons[25].getAttribute('aria-pressed')).toBe('true');
  } finally {
    await unmount(app);
    target.remove();
  }
});
