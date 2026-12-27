// @vitest-environment node
import { expect, test } from 'vitest';
import { momentsAlerte } from '../src/lib/alerteScene';
import { avisSauts, durationWarning } from '../src/lib/quality';
import { texteAlerte } from '../src/lib/visual';

// Le créateur ne savait pas quoi faire d’une alerte : chaque moment cité devient un bouton qui y lance la vidéo.
// Les phrases viennent de leurs vrais auteurs : en changer une sans l’autre ferait disparaître les boutons.
test('chaque moment cité par une alerte peut se revoir', () => {
  expect(momentsAlerte([avisSauts([1.6, 4.4])])).toEqual([1.6, 4.4]);
  expect(momentsAlerte([avisSauts([5])])).toEqual([5]);
  expect(momentsAlerte([texteAlerte({ t: 2, detail: 'Deux badges, 3 s plus tard.' }), avisSauts([1.6, 2])])).toEqual([1.6, 2]);
});
test('une durée ou un silence ne passe pas pour un moment à revoir', () => {
  expect(momentsAlerte([durationWarning(4, 6), 'Écran noir pendant au moins 1 s.'])).toEqual([]);
});
