import { expect, test } from 'vitest';
import { jobOrder } from '../src/lib/jobOrder';

const ordre = (jobs, ready = {}) => jobOrder(jobs, ready).queue.map((j) => j.out);

// Le créateur suit son film dans la file : une scène au décor nouveau ne double pas celles qui la précèdent.
test('les images suivent l’ordre du film et la miniature vient en dernier', () => {
  const jobs = [
    { out: '1', refs: [] },
    { out: '2', refs: ['1'] },
    { out: '3', refs: [] },
    { out: 'mini', refs: [] },
  ];
  expect(ordre(jobs)).toEqual(['1', '2', '3', 'mini']);
  expect(ordre(jobs, { 1: true })).toEqual(['2', '3', 'mini']);
});

test('une image attend toujours celle dont elle reprend le décor, et un cycle ne bloque pas le reste', () => {
  const jobs = [
    { out: '1', refs: ['3'] },
    { out: '2', refs: [] },
    { out: '3', refs: [] },
    { out: 'cycle', refs: ['cycle'] },
    { out: 'mini', refs: [] },
  ];
  expect(ordre(jobs)).toEqual(['2', '3', '1', 'mini']);
  expect([...jobOrder(jobs, {}).pending.keys()]).toEqual(['cycle']);
});
