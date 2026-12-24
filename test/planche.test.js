import { expect, test } from 'vitest';
import { planche } from '../scripts/plaquette/planche.mjs';

const vue = {
  id: 'P02',
  titre: 'Détail </script><script>test()',
  source: 'ProduceView.svelte',
  capture: { fichier: 'P02.png' },
};

const fenetre = { width: 1800, height: 1098 };

test('la plaquette transportée seule conserve l’image et traite le titre comme du texte', () => {
  const html = planche({ vues: [vue], version: '1', revision: 'abc', fenetre }, (nom) => `image-${nom}`);
  expect(html).not.toContain('<script>test()');
  const json = html.match(/id="donnees">(.+?)<\/script>/)[1];
  expect(JSON.parse(json).vues[0]).toMatchObject({ id: vue.id, titre: vue.titre, image: 'image-P02.png' });
});

test('une nouvelle famille sans rubrique ne peut pas disparaître silencieusement de la planche', () => {
  expect(() => planche({ fenetre, vues: [{ ...vue, id: 'Z01' }] }, () => '')).toThrow(/Z01/);
});
