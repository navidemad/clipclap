import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmReview from '../src/components/FilmReview.svelte';
import TakeHistory from '../src/components/TakeHistory.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('le scénario distingue les mots prononcés des indications et ne devine pas une voix ambiguë', async () => {
  const film = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  film.chars.push({ ...film.chars[1], name: 'Léa' });
  const target = document.createElement('div');
  const app = mount(FilmReview, { target, props: { film, source: false, onclose: vi.fn() } });
  try {
    const [first, second] = target.querySelectorAll('article');
    expect(first.querySelector('p').textContent).toBe('Maëlle · Ma robe ?! Qui a fait ça ?');
    expect(first.querySelector('details').open).toBe(false);
    expect(first.querySelector('details').textContent).toContain('question choquée');
    expect(second.querySelector('p').textContent).toBe("Je n'ai rien vu.");
    expect(target.textContent).not.toContain('RÉPLIQUE 1');
  } finally {
    await unmount(app);
  }
});

test('la confirmation concerne uniquement la prise affichée, jamais la suivante', async () => {
  const takes = [1, 2].map(() => `take:${crypto.randomUUID()}:scene:1`);
  production.state = { jobs: {}, takes };
  vi.spyOn(production, 'takeFile').mockResolvedValue(new Blob(['image']));
  const remove = vi.spyOn(production, 'deleteTake').mockResolvedValue(true);
  const target = document.createElement('div');
  const app = mount(TakeHistory, { target, props: { job: { out: 'scene:1', n: 1, kind: 'image' }, onclose: vi.fn() } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  const label = 'Supprimer la prise affichée';
  try {
    await vi.waitFor(() => expect(target.querySelectorAll('[aria-pressed] img')).toHaveLength(2));
    button(label).click();
    await tick();
    button('Annuler').click();
    await tick();
    button(label).click();
    await tick();
    target.querySelector('[aria-pressed=false]').click();
    await tick();
    expect(button('Oui, supprimer')).toBeUndefined();
    expect(remove).not.toHaveBeenCalled();
    button(label).click();
    await tick();
    button('Oui, supprimer').click();
    await tick();
    expect(remove).toHaveBeenCalledExactlyOnceWith(takes[1]);
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.state = { jobs: {} };
  }
});
