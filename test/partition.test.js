import { expect, test } from 'vitest';
import { audioFormat } from '../src/lib/mix';
import { ambiances, composer, partition } from '../src/lib/partition';
import { fixture, parse } from './load';

const scenes = parse.parsePackage(parse.mdToHtml(fixture('realisation'))).scenes;
test('la reprise suit le début réel du saut et peut être déplacée au verdict', async () => {
  const plan = partition([{ ...scenes[0], dur: 4.25 }, ...scenes.slice(1)]);
  expect(plan).toEqual({ cible: 2, sommet: 4.25, duree: 20.25 });
  expect(partition(scenes, 3).sommet).toBe(16);
  const buffer = await composer(plan, ambiances[0]).arrayBuffer();
  expect(audioFormat(new Uint8Array(buffer, 0, 12))).toBe('wav');
  const pcm = new Int16Array(buffer, 44);
  const hz = new DataView(buffer).getUint32(24, true);
  expect(pcm.length).toBe(Math.round(hz * 20.25));
  function pic(t) {
    return pcm.slice(Math.round(t * hz), Math.round((t + 0.1) * hz)).reduce((max, n) => Math.max(max, Math.abs(n)), 0);
  }
  expect(pic(2)).toBeGreaterThan(1000);
  expect(pic(4.1)).toBe(0);
  expect(pic(4.25)).toBeGreaterThan(1000);
  expect(pcm.at(-1)).toBe(0);
});
test('les trois ambiances changent le son même sur un seul plan, sans générer de piste hors limites', async () => {
  const plan = partition(scenes.slice(0, 1));
  const sons = await Promise.all(ambiances.map(async (style) => new Int16Array(await composer(plan, style).arrayBuffer(), 44)));
  expect(new Set(sons.map((pcm) => pcm.slice(0, 500).join())).size).toBe(3);
  for (const dur of [NaN, 0, -1, 301]) expect(partition([{ ...scenes[0], dur }])).toBeUndefined();
  expect(partition([])).toBeUndefined();
});
