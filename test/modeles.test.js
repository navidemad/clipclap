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
  select('model', model, ['default', 'sonnet', 'opus', 'claude-opus-5']),
  select('thought_level', effort, model === 'opus' ? ['low', 'high'] : ['default', 'low', 'medium']),
  select('mode', 'read-only', ['read-only', 'write']),
];
const account = { label: 'privé', _meta: { claudeCode: { plan: 'team' } } };
const apply = (writing, change, pools = [], preview = false) =>
  configureWriting('claude', config('default', 'default'), writing, account, { pools }, change, preview);

test('basculer de modèle change les niveaux de réflexion avant tout envoi', async () => {
  const change = vi
    .fn()
    .mockResolvedValueOnce({ configOptions: config('opus', 'low') })
    .mockResolvedValueOnce({ configOptions: config('opus', 'high') });
  const result = await apply({ model: 'opus', effort: 'high' }, change);
  expect(change.mock.calls).toEqual([
    ['model', 'opus'],
    ['effort', 'high'],
  ]);
  expect(result).toMatchObject({ plan: 'Claude Team', model: 'opus', efforts: ['low', 'high'] });
  expect(JSON.stringify(result)).not.toMatch(/privé|write|default/);
});
test('un choix manuel perdu ou ignoré est bloqué au lieu de changer de coût', async () => {
  const change = vi.fn(async () => ({ configOptions: config('opus', 'low') }));
  await expect(apply({ model: 'hors-forfait' }, change)).rejects.toThrow(/Actualise/);
  expect(change).not.toHaveBeenCalled();
  await expect(apply({ model: 'opus', effort: 'medium' }, change)).rejects.toThrow(/Actualise/);
  await expect(apply({ model: 'opus', effort: 'high' }, change)).rejects.toThrow(/Actualise/);
  await expect(apply({ model: 'sonnet' }, change)).rejects.toThrow(/Actualise/);
});
test('le profil ajuste la réflexion vers le bas sans dépasser la cible et conserve Sonnet', async () => {
  const change = vi
    .fn()
    .mockResolvedValueOnce({ configOptions: config('sonnet', 'default') })
    .mockResolvedValueOnce({ configOptions: config('sonnet', 'medium') });
  await apply({ target: 'high' }, change);
  expect(change.mock.calls).toEqual([
    ['model', 'sonnet'],
    ['effort', 'medium'],
  ]);
});
test('la limite hebdomadaire propre à une famille retire aussi ses versions antérieures', async () => {
  const pools = [{ poolId: 'seven_day_opus', state: 'available', meters: [{ usedPercent: 100 }] }];
  const change = vi.fn(async () => ({ configOptions: config('sonnet', 'low') }));
  const result = await apply({}, change, pools, true);
  expect(result.models.map((m) => m.value)).toEqual(['sonnet']);
  await expect(apply({ model: 'claude-opus-5' }, change, pools)).rejects.toThrow(/Actualise/);
});
test('le profil économique refuse une réflexion obligatoirement élevée', async () => {
  const options = [select('model', 'a', ['a']), select('thought_level', 'high', ['high', 'max'])];
  await expect(configureWriting('codex', options, { target: 'low' }, {}, { pools: [] }, vi.fn())).rejects.toThrow(/Actualise/);
});
