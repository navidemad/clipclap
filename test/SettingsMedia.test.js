import { mount, tick, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import SettingsMedia from '../src/components/SettingsMedia.svelte';
import { settings } from '../src/lib/settings.svelte';

const avant = { ...settings };
let app;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  Object.assign(settings, avant);
});
async function ouvrir(moteur) {
  settings.moteurVideo = moteur;
  const target = document.createElement('div');
  app = mount(SettingsMedia, { target });
  await tick();
  return target;
}

// Happy Wan et Magi 2 reçoivent toujours les planches et leur propre prompt. Un réglage sans effet sur une vidéo payante
// laisserait croire qu’on peut changer ce qui part.
test.each([
  ['wan', 'Happy Wan'],
  ['magi', 'Magi 2'],
])('avec %s, aucun réglage propre à Grok, mais le raccord reste réglable', async (moteur, nom) => {
  const target = await ouvrir(moteur);
  expect(target.textContent).toContain(`Joindre une image de raccord à ${nom}`);
  expect(target.textContent).not.toMatch(/à Grok/);
  expect(target.querySelector('#grokMessage')).toBeNull();
});

test('revenir à Grok retrouve ses réglages tels que tu les avais laissés', async () => {
  settings.botRefs = false;
  settings.botTemplate = 'Plan {scene} : {prompt}';
  const target = await ouvrir('wan');
  [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Grok').click();
  await tick();
  expect(target.textContent).toContain('Joindre une image de raccord à Grok');
  expect(target.querySelector('#grokMessage').value).toBe('Plan {scene} : {prompt}');
  expect(settings.botRefs).toBe(false);
  expect(target.textContent).toContain('Joindre les planches des personnages à Grok');
});
