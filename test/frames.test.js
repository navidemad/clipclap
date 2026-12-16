import { expect, test } from 'vitest';
import { distinct } from '../src/lib/frames';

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
