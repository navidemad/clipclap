import { expect, test, vi } from 'vitest';
import * as checks from '../src/lib/quality';
import { avisSauts, durationWarning, sauts, sautsImprevus, visualWarnings } from '../src/lib/quality';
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
test('une coupe inventée par l’IA est signalée à son instant, un mouvement rapide ou un éclair ne l’est pas', () => {
  // Grok change parfois de plan au milieu d’une prise : un accessoire apparaît ou disparaît sans que le scénario le prévoie.
  const prise = (n, autres) => Array.from({ length: n }, (_, i) => autres[i] ?? 2);
  const instants = prise(48, {}).map((_, i) => i / 24);
  const reperer = (autres) => sauts(prise(48, autres), instants);
  expect(reperer({ 24: 45 })).toEqual([1]);
  // Une coupe au milieu d’un travelling dépasse encore nettement les images voisines.
  expect(reperer({ 21: 15, 22: 16, 23: 17, 24: 54, 25: 16, 26: 15 })).toEqual([1]);
  // Panoramique filé : l’écart est fort sur plusieurs images de suite.
  expect(reperer({ 22: 18, 23: 24, 24: 27, 25: 25, 26: 19 })).toEqual([]);
  // Éclair : l’image change puis revient aussitôt.
  expect(reperer({ 24: 60, 25: 60 })).toEqual([]);
  // Reprise d’un geste après une pose : seul, mais trop faible pour un changement de plan.
  expect(reperer({ 24: 12 })).toEqual([]);
  expect(avisSauts([])).toBeUndefined();
  expect(avisSauts([2.96, 4.17])).toContain('vers 3,0 s et 4,2 s.');
});
test('un changement de plan demandé par la consigne vidéo n’est pas une alerte, une coupe en trop en reste une', () => {
  // « Le garage de Tino » : les vidéos Happy Wan suivaient leur découpage, et chacune était signalée comme à vérifier.
  const film = [
    [
      [1.58, 4.54],
      [1.5, 4.5],
    ],
    [
      [2.29, 4.92, 7.33, 9.38, 10.92, 13.25],
      [2.2, 4.9, 7.3, 9.3, 10.9, 13.2],
    ],
    [[3.83], [1.5, 3.8]], // Un plan demandé que la vidéo n’a pas fait n’est pas une coupe en trop.
  ];
  for (const [vus, prevues] of film) expect(sautsImprevus(vus, prevues)).toEqual([]);
  // Loin de tout plan prévu, l’IA a coupé sans qu’on le demande.
  expect(sautsImprevus([1.58, 3, 4.54], [1.5, 4.5])).toEqual([3]);
  // Un plan prévu n’excuse qu’une coupe : la plus proche. Un plan inséré juste à côté reste à voir.
  expect(sautsImprevus([4.2, 4.54], [4.5])).toEqual([4.2]);
  // Sans découpage connu (Grok, fichier importé), rien n’est excusé.
  expect(sautsImprevus([5], [])).toEqual([5]);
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
