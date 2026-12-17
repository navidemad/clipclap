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

test('un silence explicite seul dispense du contrôle de parole, une contradiction reste visible', () => {
  const checkPrompt = (vid) => dialogueCheck({ n: 2, dur: 10, vid }).issues;
  expect(checkPrompt('RÉALISATION : ÉMOTION MUETTE\nPlan fixe.')).toEqual([]);
  expect(checkPrompt('RÉALISATION : ACTION PARLÉE')).not.toEqual([]);
  expect(checkPrompt('RÉALISATION : ÉMOTION MUETTE\nRÉPLIQUE 1 — LINA : "Je reste."').join()).toContain('muette');
  expect(checkPrompt('RÉALISATION : ACTION PARLÉE\nRÉPLIQUE 1 — LINA : "Je reste."')).toEqual([]);
});

test('un débit posé laisse respirer dix mots en six secondes sans réclamer dix-huit mots', () => {
  const vid = 'Interprétation : débit posé\nRÉPLIQUE 1 — LINA : "Je suis revenue pour toi et tu le sais déjà."';
  expect(dialogueCheck({ n: 1, dur: 6, vid }).issues).toEqual([]);
});
test('les gestes et les silences réduisent le temps disponible, avec un débit par réplique', () => {
  const check = (tempo) =>
    dialogueCheck({
      n: 1,
      dur: 6,
      vid:
        'RYTHME : ' +
        tempo +
        ' | geste 1 s | silence 0,5 s\nRÉPLIQUE 1 — A : "Je te crois maintenant."\nRÉPLIQUE 2 — B : "Tu ne devais pas venir ici."',
    }).issues;
  expect(check('posé, vif')).toEqual([]);
  expect(check('posé, posé').join()).toContain('coupure');
  expect(check('naturel').join()).toBe('');
  expect(check('vif, posé, vif').join()).toContain('rythme');
});
test('le silence reste hors du texte et du temps de parole du verdict', async () => {
  const { parse, fixture } = await import('./load');
  const s = parse.parsePackage(parse.mdToHtml(fixture('realisation'))).scenes.at(-1);
  expect(dialogueCheck(s)).toMatchObject({ count: 2, issues: [] });
  expect(dialogueCheck({ ...s, dur: 5 }).issues.join()).toContain('coupure');
});
