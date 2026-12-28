// @vitest-environment node
import { expect, test } from 'vitest';
import { lireRetouche } from '../src/lib/correction';
import { abreger, passagesChanges } from '../src/lib/differences';

test('le résumé en français est séparé du texte à envoyer, quelle que soit sa mise en forme', () => {
  const texte = 'IMAGES:\n@Image1 = opening frame.';
  for (const tete of [
    'CHANGEMENTS : Le marteau est posé.',
    '« CHANGEMENTS : » Le marteau est posé.',
    '**CHANGEMENTS :** Le marteau est posé.',
  ])
    expect(lireRetouche(`${tete}\n\n\`\`\`\n${texte}\n\`\`\``)).toEqual({ changements: 'Le marteau est posé.', texte });
  // Sans résumé, la comparaison suffit : le texte ne doit pas perdre sa première ligne.
  expect(lireRetouche(texte)).toEqual({ changements: '', texte });
});

test('seuls les passages différents sont montrés, au mot près', () => {
  const avant = 'IMAGES:\nune ligne\nIl lève le marteau très haut.\nfin';
  const apres = 'IMAGES:\nune ligne\nIl pose le marteau très haut.\nfin\nune ligne de plus';
  const [change, ajout, ...reste] = passagesChanges(avant, apres);
  expect(reste).toEqual([]);
  expect(change.avant.filter((m) => m.change).map((m) => m.texte)).toEqual(['lève']);
  expect(change.apres.filter((m) => m.change).map((m) => m.texte)).toEqual(['pose']);
  // Rien n’est perdu : mis bout à bout, les morceaux redonnent la ligne.
  expect(change.apres.map((m) => m.texte).join('')).toBe('Il pose le marteau très haut.');
  expect(ajout.avant).toEqual([]);
  expect(ajout.apres).toEqual([{ texte: 'une ligne de plus', change: true }]);
  expect(passagesChanges(avant, avant)).toEqual([]);
});

test('un long passage identique se résume, les mots changés jamais', () => {
  const long = Array.from({ length: 60 }, (_, i) => `m${i}`).join(' ');
  const [{ apres }] = passagesChanges(`${long} nail ${long}`, `${long} glue ${long}`);
  const court = abreger(apres)
    .map((m) => m.texte)
    .join('');
  expect(court).toBe(`… ${long.split(' ').slice(-10).join(' ')} glue ${long.split(' ').slice(0, 10).join(' ')} …`);
});
