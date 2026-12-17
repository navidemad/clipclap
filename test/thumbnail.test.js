import { expect, test } from 'vitest';
import { badgeText, coverFilename, nextCover, validCover } from '../src/lib/thumbnail';

const cover = { title: 'La clé', episode: '3', part: '12', style: 'ice', badge: 'short' };
test('avancer dans la série préserve son identité et recommence les parties à chaque épisode', () => {
  expect(nextCover(cover, 'part')).toEqual({ ...cover, part: '13' });
  expect(badgeText(nextCover(cover, 'part'))).toBe('ÉP. 3 · P.13');
  expect(nextCover(cover, 'episode')).toEqual({ ...cover, episode: '4', part: '1' });
  expect(badgeText({ title: 'Avant', part: '4' })).toBe('PARTIE 4');
  expect(badgeText({ title: 'Avant', part: '' })).toBe('');
  expect(badgeText({ title: 'Avant', part: '', badge: 'full' })).toBe('ÉPISODE COMPLET');
});
test('les anciennes miniatures restent valides, une archive ne peut pas imposer un style ou un numéro incohérent', () => {
  expect(validCover({ title: 'Avant', part: '' })).toBe(true);
  for (const bad of [{ style: 'constructor' }, { badge: 'full' }, { episode: '0' }, { part: '-1' }, { part: '3.2' }])
    expect(validCover({ ...cover, ...bad })).toBe(false);
});
test('le numéro reste dans le nom du PNG même si le titre est long ou contient un chemin', () => {
  const name = coverFilename({ ...cover, title: 'a/b:'.repeat(80) });
  expect(name).not.toMatch(/[/:]/);
  expect(name.endsWith('ÉP. 3 P.12.png')).toBe(true);
});

test('une nouvelle partie réutilise le dessin de la série et une réponse invalide ne peut pas modifier le titre', async () => {
  const { parseOverlay } = await import('../src/lib/overlay');
  const { default: example } = await import('./fixtures/calque.json');
  const title = 'La clé perdue';
  const overlay = parseOverlay(JSON.stringify(example), title);
  expect(nextCover({ ...cover, title, overlay }, 'part').overlay).toEqual(example);
  for (const invalid of [
    { angle: 200 },
    { lines: [example.lines[0]] },
    {
      shapes: [
        {
          fill: 'url(https://example.org)',
          points: [
            [0, 0],
            [0, 2],
            [2, 1],
          ],
        },
      ],
    },
    { badge: null },
  ]) {
    expect(() => parseOverlay(JSON.stringify({ ...example, ...invalid }), title)).toThrow(/Calque/);
  }
  expect(() => parseOverlay('<svg></svg>', title)).toThrow(/Calque/);
});

test('restaurer un film conserve le calque sans devoir le redemander à ChatGPT', async () => {
  const { packFilm, unpackFilm } = await import('../src/lib/backup');
  const { default: overlay } = await import('./fixtures/calque.json');
  const files = new Map();
  files.thumbnail = { ...cover, title: 'La clé perdue', overlay, refs: [], moment: '' };
  const saved = await unpackFilm(packFilm({ html: 'film', files }));
  expect(saved.files.thumbnail.overlay).toEqual(overlay);
});
