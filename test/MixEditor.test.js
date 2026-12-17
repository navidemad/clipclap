import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import MixEditor from '../src/components/MixEditor.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('la taille se juge sur la réplique la plus longue, même après un changement de scénario', async () => {
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  const app = mount(MixEditor, { target });
  try {
    const subtitle = () => target.querySelector('figure [aria-live="polite"]').textContent.trim();
    expect(subtitle()).toBe("C'était toi. Depuis le début.");
    production.pkg.scenes[2].vid = '';
    await tick();
    expect(subtitle()).toBe('Ma robe ?! Qui a fait ça ?');
    production.pkg.scenes[0].vid = '';
    await tick();
    expect(subtitle()).toBe("Je n'ai rien vu.");
    production.pkg = undefined;
    await tick();
    expect(subtitle()).toMatch(/^Exemple/);
  } finally {
    await unmount(app);
  }
});
