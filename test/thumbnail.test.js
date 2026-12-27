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

test('retoucher un style ou recevoir un nouveau lot ne fait jamais disparaître le dessin déjà choisi', async () => {
  const { rendus, renduChoisi } = await import('../src/lib/thumbnail');
  const { default: overlay } = await import('./fixtures/calque.json');
  const choisi = { ...cover, title: 'La clé perdue', overlay };
  const autre = { nom: 'Pop', overlay: { ...overlay, angle: overlay.angle + 1 } };
  const liste = rendus(choisi, [autre]);
  // Trois styles, le dessin gardé, puis le nouveau : le choix se retrouve, et ne se confond pas avec l’arrivée.
  expect(liste).toHaveLength(5);
  expect(liste.find((r) => r.cle === renduChoisi(choisi, liste))?.cover.overlay).toEqual(overlay);
  // Le même dessin déjà présent dans le lot ne fait pas deux versions.
  expect(rendus(choisi, [{ nom: 'Pop', overlay }])).toHaveLength(4);
  expect(renduChoisi(cover, rendus(cover, []))).toBe('ice');
});

test('une idée d’affiche garde le texte du créateur et ne demande jamais deux couleurs dominantes', async () => {
  const { basculerPhrase, COULEURS_AFFICHE: couleurs } = await import('../src/lib/thumbnail');
  const [turquoise, bleu] = couleurs;
  const avec = basculerPhrase('Une clé géante.', turquoise.phrase, couleurs);
  expect(avec).toBe('Une clé géante. Couleur dominante : turquoise.');
  expect(basculerPhrase(avec, bleu.phrase, couleurs)).toBe('Une clé géante. Couleur dominante : bleu.');
  expect(basculerPhrase(avec, turquoise.phrase, couleurs)).toBe('Une clé géante.');
});

test('un brouillon abîmé du studio s’ouvre quand même, sans perdre ce qui se lit encore', async () => {
  const { lireAtelier } = await import('../src/lib/thumbnail');
  const { default: overlay } = await import('./fixtures/calque.json');
  for (const rien of [undefined, null, 'x', 3, { cover: 'x', calques: 'x', ambiance: 4 }])
    expect(lireAtelier(rien)).toEqual({ cover: undefined, ambiance: '', calques: [] });
  // Un titre vide est un travail en cours, pas une erreur.
  const lu = lireAtelier({
    cover: { ...cover, title: '' },
    ambiance: 'Pluie',
    calques: [{ nom: 'Pop', overlay }, { nom: 'Pop' }, null, { nom: 'X', overlay }],
  });
  expect(lu.cover?.part).toBe('12');
  expect(lu.ambiance).toBe('Pluie');
  expect(lu.calques).toEqual([{ nom: 'Pop', overlay }]);
  expect(lireAtelier({ cover: { ...cover, style: 'constructor' }, ambiance: 'Pluie' })).toMatchObject({
    cover: undefined,
    ambiance: 'Pluie',
  });
});

test('la grille du profil montre les autres films, jamais celui qu’on règle ni un film sans miniature', async () => {
  const { voisinsDuProfil } = await import('../src/lib/thumbnail');
  const films = [
    { key: 'pkg:a', mini: true, vignette: 'a.png' },
    { key: 'pkg:b', mini: true, vignette: 'b.png' },
    { key: 'pkg:c', mini: false, vignette: 'planche.png' },
    { key: 'pkg:d', mini: true },
  ];
  expect(voisinsDuProfil(films, 'a')).toEqual(['/media/b.png']);
});
