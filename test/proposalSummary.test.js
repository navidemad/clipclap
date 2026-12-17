import { expect, test } from 'vitest';
import { proposalSummary } from '../src/lib/proposalSummary';
import { renderMd } from '../src/lib/text';

test('la relecture conserve la chute et laisse une proposition inconnue dépliée', () => {
  expect(proposalSummary('Décor seul')).toEqual([]);
  expect(proposalSummary('Durée : 18 s\n**Père :** « Oui »\nChute : il part')).toEqual([
    'Durée : 18 s',
    'Père : « Oui »',
    'Chute : il part',
  ]);
});
test('les cellules du tableau de contrôle ne peuvent pas injecter du HTML', () => {
  const html = renderMd('| Scène | Durée |\n|---|---|\n| <img> | 6 s |');
  expect(html).toContain('<th scope="col">Durée</th>');
  expect(html).toContain('<td>&lt;img&gt;</td>');
});
