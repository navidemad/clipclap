import { expect, test } from 'vitest';
import { lecteurImages } from '../desktop/src/moteur/rendu.ts';

test('une ligne coupée entre deux blocs de FFmpeg ne fait pas sauter la progression', () => {
  const parts = [];
  const lire = lecteurImages(200, (p) => parts.push(p));
  // « frame=150 » arrive en deux morceaux : lu trop tôt, il vaudrait 1 image et la barre mentirait.
  for (const bloc of ['frame=50\nfps=30.0\nstream_0_0_q=28.0\nfra', 'me=1', '50\nprogress=continue\n', 'frame=  210\r\nprogress=end\n'])
    lire(bloc);
  // Une source un peu plus longue qu'annoncé ne dépasse jamais la fin de son étape.
  expect(parts).toEqual([0.25, 0.75, 1]);
});

test('une vidéo sans durée annoncée ne fait pas avancer la barre au hasard', () => {
  for (const total of [Number.NaN, 0]) lecteurImages(total, () => expect.unreachable())('frame=50\n');
});
