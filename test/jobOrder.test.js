import { expect, test } from 'vitest';
import { jobOrder } from '../src/lib/jobOrder';

test('la miniature déjà disponible pour le moteur précède la scène qui attend son décor', () => {
  const jobs = [
    { out: '1', refs: [] },
    { out: '2', refs: ['1'] },
    { out: 'mini', refs: [] },
    { out: 'cycle', refs: ['cycle'] },
  ];
  const { queue, pending } = jobOrder(jobs, {});
  expect(queue.map((j) => j.out)).toEqual(['1', 'mini', '2']);
  expect([...pending.keys()]).toEqual(['cycle']);
  expect(jobOrder(jobs, { 1: true }).queue.map((j) => j.out)).toEqual(['2', 'mini']);
});
