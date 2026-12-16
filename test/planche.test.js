import { expect, test } from 'vitest';
import { planche } from '../scripts/plaquette/planche.mjs';

const vue = {
  id: 'P02',
  titre: 'Détail </script><script>test()',
  source: 'ProduceView.svelte',
  captures: { 1180: { fichier: 'petit.png' }, 1440: { fichier: 'grand.png' } },
};

test('la plaquette transportée seule conserve les deux images et traite le titre comme du texte', () => {
  const html = planche({ vues: [vue], version: '1', revision: 'abc' }, (nom) => `image-${nom}`);
  expect(html).not.toContain('<script>test()');
  const json = html.match(/id="donnees">(.+?)<\/script>/)[1];
  expect(JSON.parse(json).vues[0]).toMatchObject({ id: vue.id, titre: vue.titre, 1180: 'image-petit.png', 1440: 'image-grand.png' });
});

test('une nouvelle famille sans rubrique ne peut pas disparaître silencieusement de la planche', () => {
  expect(() => planche({ vues: [{ ...vue, id: 'Z01' }] }, () => '')).toThrow(/Z01/);
});
