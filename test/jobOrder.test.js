import { expect, test } from 'vitest';
import { imagesIndependantes, jobOrder, prioriserImages } from '../src/lib/jobOrder';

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

test('le lot double débloque la chaîne la plus longue en premier et départage les égalités dans l’ordre du film', () => {
  const jobs = [[], [], [], [3], [4], [3], [6], [], [7]].map((refs, i) => ({ out: String(i + 1), refs: refs.map(String) }));
  jobs.push({ out: 'mini', refs: [] });
  const priorite = (ready) => prioriserImages(jobOrder(jobs, ready).queue).map((j) => j.out);
  expect(priorite({})).toEqual(['3', '6', '4', '7', '1', '2', '5', '8', '9', 'mini']);
  expect(priorite({ 3: true, 6: true, 7: true })).toEqual(['4', '1', '2', '5', '8', '9', 'mini']);
});

test('proposer deux images pour deux planches qui convergent, jamais pour une chaîne ou un cycle', () => {
  const a = { out: 'a', refs: [] },
    b = { out: 'b', refs: [] },
    c = { out: 'c', refs: ['a', 'b'] };
  expect(imagesIndependantes([c, a, b])).toBe(true);
  expect(imagesIndependantes([c, b])).toBe(false);
  expect(imagesIndependantes([a, b, { out: 'c', refs: ['c'] }])).toBe(false);
});

test('avec Claude, les premières scènes alimentent la rédaction avant de poursuivre les chaînes longues', () => {
  const jobs = [[], [], [], [3], [4], [3], [6], [], [7]].map((refs, i) => ({ out: `scene:${i + 1}`, refs: refs.map((n) => `scene:${n}`) }));
  jobs.push({ out: 'mini', refs: [] });
  expect(prioriserImages(jobs, true).map((j) => j.out)).toEqual([3, 1, 2, 6, 4, 7, 5, 8, 9].map((n) => `scene:${n}`).concat('mini'));
});
