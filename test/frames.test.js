import { expect, test, vi } from 'vitest';
import { distinct, keyFrames } from '../src/lib/frames';

const frame = (shade) => ({ pixels: Uint8ClampedArray.of(shade, shade, shade, 255) });
test('préférer une réaction inédite au plan déjà envoyé ou au fondu noir', () => {
  const previous = frame(200),
    reaction = frame(90);
  expect(distinct([frame(200), frame(0), reaction], previous)).toBe(reaction);
  expect(distinct([frame(0), reaction])).toBe(reaction);
});
test('un plan fixe avec un peu de bruit conserve le moment central', () => {
  const mid = frame(123);
  expect(distinct([mid, frame(125), frame(121)], frame(123))).toBe(mid);
});

async function extraire(duree, estNoir = () => false) {
  let temps = 0;
  const video = {
    videoWidth: 432,
    videoHeight: 768,
    readyState: 2,
    get currentTime() {
      return temps;
    },
    set currentTime(t) {
      temps = t;
      queueMicrotask(() => this.onseeked());
    },
  };
  const creation = vi.spyOn(document, 'createElement').mockReturnValue({
    getContext: () => ({ drawImage() {}, getImageData: () => ({ data: frame(estNoir(temps) ? 0 : 123).pixels }) }),
    toDataURL: () => (estNoir(temps) ? 'noir' : 'visible'),
  });
  try {
    return await keyFrames(video, duree, 6, () => {});
  } finally {
    creation.mockRestore();
  }
}

test('une source longue montre son accroche, puis l’action et sa conséquence dans deux vues distinctes', async () => {
  const images = await extraire(100);
  expect(images).toHaveLength(6);
  const temps = images.map(({ t }) => t);
  expect(temps[0]).toBeGreaterThanOrEqual(1);
  expect(temps[0]).toBeLessThanOrEqual(2.5);
  expect(temps[1]).toBeLessThan(20);
  expect(temps[4]).toBeGreaterThanOrEqual(75);
  expect(temps[4]).toBeLessThan(90);
  expect(temps[5]).toBeGreaterThanOrEqual(90);
  expect(temps[5]).toBeLessThan(100);
  expect(temps).toEqual([...new Set(temps)].sort((a, b) => a - b));
});

test('un fondu noir laisse la chance aux autres vues de l’accroche, puis rétablit la répartition sur le film', async () => {
  const partiel = await extraire(60, (t) => t > 1.5 && t < 2);
  expect(partiel[0]).toMatchObject({ t: 1.3, data: 'visible' });
  const complet = await extraire(60, (t) => t < 3);
  expect(complet).toHaveLength(6);
  expect(complet[0]).toMatchObject({ t: 5, data: 'visible' });
});

test('un clip court conserve six vues uniformément réparties', async () => {
  expect((await extraire(18)).map(({ t }) => t)).toEqual([1.5, 4.5, 7.5, 10.5, 13.5, 16.5]);
});
