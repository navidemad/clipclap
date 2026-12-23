import { afterEach, expect, test, vi } from 'vitest';
import { DEF, loadSettings, saveSettings, settings } from '../src/lib/settings.svelte';

afterEach(() => {
  Object.assign(settings, DEF);
  vi.unstubAllGlobals();
});

test.each([undefined, null, '', 0, -2, 2.5, Number.NaN, Infinity, 900000])(
  'un ancien délai invalide (%s) ne revient ni au chargement ni dans la prochaine sauvegarde',
  async (value) => {
    const invalid = { imgTimeout: value, botTimeout: value };
    const expected = { imgTimeout: 8, botTimeout: 15 };
    const ecrire = vi.fn();
    vi.stubGlobal('fetch', async () => new Response('consigne'));
    vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: invalid }), ecrire } });
    await loadSettings();
    expect(settings).toMatchObject(expected);
    Object.assign(settings, invalid);
    await saveSettings('run');
    expect(ecrire).toHaveBeenCalledWith({ settings: expect.objectContaining(expected) });
  },
);

test('les bornes propres à chaque média restent utilisables', async () => {
  const { delayMinutes } = await import('../src/lib/settings.svelte');
  expect([1, 30, 31].map((v) => delayMinutes('imgTimeout', v))).toEqual([1, 30, 8]);
  expect([1, 2, 60, 61].map((v) => delayMinutes('botTimeout', v))).toEqual([15, 2, 60, 15]);
});

test.each([
  ['Scène {scene} — durée {duree} s\n\n{prompt}', '{prompt}'],
  ['{prompt}', '{prompt}'],
  ['Format libre {prompt}', 'Format libre {prompt}'],
])('la mise à jour retire seulement les anciens ajouts automatiques de Grok (%s)', async (botTemplate, attendu) => {
  vi.stubGlobal('fetch', async () => new Response('miniature'));
  vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: { botTemplate } }) } });
  await loadSettings();
  expect(settings.botTemplate).toBe(attendu);
});

test('la définition des essais survit au redémarrage, et une valeur inconnue revient au 720p', async () => {
  vi.stubGlobal('fetch', async () => new Response('miniature'));
  // Le 1080p coûterait le double du 720p sans se voir dans le film.
  for (const [lue, attendue] of [
    ['480p', '480p'],
    ['1080p', '720p'],
    [undefined, '720p'],
  ]) {
    vi.stubGlobal('studio', { stockage: { lire: async () => ({ settings: { definitionWan: lue } }) } });
    await loadSettings();
    expect(settings.definitionWan).toBe(attendue);
  }
});
