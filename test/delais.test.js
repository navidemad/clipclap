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
