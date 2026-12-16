import { expect, test, vi } from 'vitest';
import * as checks from '../src/lib/quality';
import { durationWarning, visualWarnings } from '../src/lib/quality';
import { Quality } from '../src/lib/quality.svelte';

const pixel = (v) => new Uint8ClampedArray([v, v, v, 255]);
test('tolérer les arrondis vidéo tout en signalant une prise tronquée ou trop longue', () => {
  expect(durationWarning(6.04, 6)).toBeUndefined();
  expect(durationWarning(4, 6)).toContain('4 s au lieu de 6 s');
  expect(durationWarning(8, 6)).toBeTruthy();
});
test('un fondu bref et un mouvement lent ne sont ni un écran noir prolongé ni une image figée', () => {
  expect(visualWarnings([0, 0, 40, 41, 42, 43, 44, 45, 46, 47, 48].map(pixel), 5)).toEqual([]);
  expect(visualWarnings([45, 0, 0, 0, 50].map(pixel), 2)).toEqual([expect.stringContaining('noir')]);
  expect(visualWarnings(Array(7).fill(pixel(90)), 3)).toEqual([expect.stringContaining('immobile')]);
});
test('une prise remplacée pendant le contrôle ne récupère pas les alertes du premier décodage', async () => {
  const old = Promise.withResolvers();
  const scan = vi.spyOn(checks, 'inspectClip').mockReturnValueOnce(old.promise).mockResolvedValue({ warnings: [] });
  try {
    const quality = new Quality();
    const stop = quality.watch([{ url: 'avant' }]);
    await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce());
    stop();
    quality.watch([{ url: 'après' }]);
    old.resolve({ warnings: ['Ancienne alerte'] });
    await vi.waitFor(() => expect(quality.reports).toEqual({ après: { warnings: [] } }));
    expect(scan.mock.calls[0][1].aborted).toBe(true);
  } finally {
    scan.mockRestore();
  }
});

test('un bilan sans alerte est provisoire tant que les vidéos reçues ne sont pas toutes analysées', () => {
  const clips = [{ url: 'a' }, { url: 'b' }, { url: 'c' }, {}];
  expect(checks.qualitySummary(clips)).toEqual({ pending: 3, flagged: 0, total: 3 });
  clips[0].report = { warnings: ['Durée', 'Silence'] };
  expect(checks.qualitySummary(clips)).toEqual({ pending: 2, flagged: 1, total: 3 });
  clips[1].report = clips[2].report = { warnings: [] };
  expect(checks.qualitySummary(clips)).toEqual({ pending: 0, flagged: 1, total: 3 });
});
