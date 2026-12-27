import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import StoryboardDialog from '../src/components/StoryboardDialog.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

// Le son est l’affaire de l’IA : le créateur vérifie ce qui partira, il ne remplit rien.
test('le storyboard donne l’ambiance, les bruitages et le silence à lire, sans réglage', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('realisation')));
  production.pkg.scenes[0].vid = `SON : patinoire vide | lame sur la glace | avant la chute\n${production.pkg.scenes[0].vid}`;
  production.buildJobs();
  const target = document.createElement('div');
  const app = mount(StoryboardDialog, { target });
  try {
    const lecture = target.querySelector('[aria-label="Son de la scène 1"]');
    expect([...lecture.querySelectorAll('dd')].map((d) => d.textContent)).toEqual([
      'patinoire vide',
      'lame sur la glace',
      'avant la chute',
    ]);
    // Qui parle, puis ce qu’il dit : la même forme que dans Histoire.
    expect(target.querySelector('blockquote').textContent).toMatch(/«.+»/s);
    // Une ligne « aucun » n’apprend rien au créateur.
    production.pkg.scenes[0].vid = production.pkg.scenes[0].vid.replace('avant la chute', 'aucun');
    production.pkg = { ...production.pkg, scenes: production.pkg.scenes.map((s) => ({ ...s })) };
    await tick();
    expect(target.querySelector('[aria-label="Son de la scène 1"]').textContent).not.toContain('Silence');
    expect(target.querySelector('form, input:not([type=range]), textarea')).toBeNull();
    expect(target.textContent).not.toContain('Régler le son');
  } finally {
    await unmount(app);
  }
});
