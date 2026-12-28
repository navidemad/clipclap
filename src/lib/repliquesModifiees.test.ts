import { expect, test } from 'vitest';
import type { Turn } from './draft.svelte';
import { passageModifie, repliquesModifiees } from './repliquesModifiees';

const ancienne: Turn = {
  who: 'claude',
  text: 'Scène 1\nLe bateau.\n## Répliques\n**Scène 1**\nA : Je reste.\nB : Moi aussi.\n\n**Scène 2**\nMuette.',
};
const demande: Turn = { who: 'me', text: 'Change le départ' };
const nouvelle: Turn = { who: 'chatgpt', text: ancienne.text.replace('Je reste.', 'Je pars.').replaceAll('\n', '\r\n') };

test('un autre auteur peut corriger une scène en gardant la seconde voix et la scène muette intactes', () => {
  expect(repliquesModifiees([ancienne, demande, nouvelle])).toEqual([
    { n: 1, avant: 'A : Je reste.\nB : Moi aussi.', apres: 'A : Je pars.\nB : Moi aussi.' },
  ]);
  expect(repliquesModifiees([ancienne, demande, nouvelle, demande, nouvelle])).toEqual([]);
});

test('une réponse absente, tronquée ou ambiguë ne doit jamais provoquer une comparaison avec une version plus ancienne', () => {
  const versions = [
    { ...nouvelle, cut: true },
    { ...nouvelle, text: nouvelle.text.replace('Scène 2', 'Scène 1') },
    { ...nouvelle, text: nouvelle.text.replace('Scène 2', 'Scène 3') },
    { ...nouvelle, text: nouvelle.text.replace('Muette.', '') },
    { ...nouvelle, text: nouvelle.text + '\n## Répliques' },
    { ...nouvelle, text: nouvelle.text + '\n### Scène 3\nMuette.' },
    { ...nouvelle, text: 'Le port' },
  ];
  for (const version of versions) {
    expect(repliquesModifiees([ancienne, demande, version])).toEqual([]);
    expect(repliquesModifiees([ancienne, demande, version, demande, nouvelle])).toEqual([]);
  }
});

test('le surlignage respecte la négation, les répétitions et les retours à la ligne', () => {
  expect(passageModifie('Elles ne reviennent plus.', 'Elles reviennent plus.')).toEqual({
    avant: 'Elles ',
    changement: 'ne ',
    apres: 'reviennent plus.',
  });
  expect(passageModifie('A : toi puis moi\nB : moi', 'A : moi puis toi\nB : moi').changement).toBe('toi puis moi');
});
