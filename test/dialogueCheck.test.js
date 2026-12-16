import { expect, test } from 'vitest';
import { dialogueCheck } from '../src/lib/dialogueCheck';

function check(dur, ...sizes) {
  return dialogueCheck({
    n: 1,
    dur,
    vid: sizes.map((size, i) => `RÉPLIQUE ${i + 1} — PAUL : "J'ai (très vite) ${'vu '.repeat(size - 1)}!"`).join('\n'),
  });
}
test('ne pas confondre indications de jeu et paroles ni couper une contraction française', () => {
  expect(check(6, 15, 12)).toMatchObject({ count: 27, issues: [] });
  expect(check(6, 16, 12).issues.join()).toContain('coupure');
  expect(check(6, 21).issues.join()).toContain('Réplique 1');
  expect(check(10, 15, 14).issues.join()).toContain('Pause');
  expect(check(15, 20, 20, 20, 5).issues).toEqual([]);
  expect(check(15, 20, 20, 20, 6).issues.join()).toContain('coupure');
  expect(check(6).issues.join()).toContain('Aucune');
});
