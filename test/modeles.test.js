// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { configureWriting } from '../scripts/acp/modeles.mjs';

const select = (category, currentValue, values) => ({
  category,
  type: 'select',
  id: category === 'model' ? 'model' : 'effort',
  currentValue,
  options: values.map((value) => ({ value, name: value, description: 'privé' })),
});
const config = (model, effort) => [
  select('model', model, ['default', 'rapide', 'complet']),
  select('thought_level', effort, model === 'complet' ? ['low', 'high'] : ['default', 'low', 'medium']),
  select('mode', 'read-only', ['read-only', 'write']),
];
const account = { label: 'ChatGPT Team' };
const apply = (writing, change) => configureWriting('codex', config('rapide', 'default'), writing, account, { pools: [] }, change);

test('basculer de modèle change les niveaux de réflexion avant tout envoi', async () => {
  const change = vi
    .fn()
    .mockResolvedValueOnce({ configOptions: config('complet', 'low') })
    .mockResolvedValueOnce({ configOptions: config('complet', 'high') });
  const result = await apply({ model: 'complet', effort: 'high' }, change);
  expect(change.mock.calls).toEqual([
    ['model', 'complet'],
    ['effort', 'high'],
  ]);
  expect(result).toMatchObject({ plan: 'ChatGPT Team', model: 'complet', efforts: ['low', 'high'] });
  expect(JSON.stringify(result)).not.toMatch(/privé|write|default/);
});
test('un choix manuel perdu ou ignoré est bloqué au lieu de changer de coût', async () => {
  const change = vi.fn(async () => ({ configOptions: config('complet', 'low') }));
  await expect(apply({ model: 'hors-forfait' }, change)).rejects.toThrow(/Actualise/);
  expect(change).not.toHaveBeenCalled();
  await expect(apply({ model: 'complet', effort: 'medium' }, change)).rejects.toThrow(/Actualise/);
  await expect(apply({ model: 'complet', effort: 'high' }, change)).rejects.toThrow(/Actualise/);
  await expect(apply({ model: 'complet' }, async () => ({ configOptions: config('rapide', 'low') }))).rejects.toThrow(/Actualise/);
});
test('le profil ajuste la réflexion vers le bas sans dépasser la cible et conserve le modèle Codex de la session', async () => {
  const change = vi.fn(async () => ({ configOptions: config('rapide', 'medium') }));
  await apply({ target: 'high' }, change);
  expect(change.mock.calls).toEqual([['effort', 'medium']]);
});
test('le profil économique refuse une réflexion obligatoirement élevée', async () => {
  const options = [select('model', 'a', ['a']), select('thought_level', 'high', ['high', 'max'])];
  await expect(configureWriting('codex', options, { target: 'low' }, {}, { pools: [] }, vi.fn())).rejects.toThrow(/Actualise/);
});

const claude = (writing, change, pools = [], preview = false) => {
  const options = [
    select('model', 'default', ['default', 'opus', 'claude-opus-5-5', 'sonnet']),
    select('thought_level', 'default', ['default', 'low', 'medium', 'high']),
  ];
  const compte = { label: 'privé', _meta: { claudeCode: { plan: 'team' } } };
  return configureWriting('claude', options, writing, compte, { pools }, change, preview);
};
const choisir = () => {
  const etat = { model: 'default', effort: 'default' };
  return vi.fn(async (id, value) => {
    etat[id] = value;
    return {
      configOptions: [
        select('model', etat.model, ['default', 'opus', 'claude-opus-5-5', 'sonnet']),
        select('thought_level', etat.effort, ['default', 'low', 'medium', 'high']),
      ],
    };
  });
};
test('en automatique, Claude écrit avec le dernier Opus et non avec le modèle par défaut du compte', async () => {
  const change = choisir();
  const result = await claude({ target: 'medium' }, change);
  expect(change.mock.calls).toEqual([
    ['model', 'opus'],
    ['effort', 'medium'],
  ]);
  expect(result).toMatchObject({ plan: 'Claude Team', model: 'opus' });
  expect(JSON.stringify(result)).not.toMatch(/privé/);
});
test('une limite hebdomadaire atteinte sur Opus bloque l’envoi au lieu de changer de modèle en silence', async () => {
  const pools = [{ poolId: 'seven_day_opus', state: 'available', meters: [{ usedPercent: 100 }] }];
  await expect(claude({ target: 'medium' }, choisir(), pools)).rejects.toThrow(/Actualise/);
  const { models } = await claude({}, choisir(), pools, true);
  expect(models.map((m) => m.value)).toEqual(['sonnet']);
});
