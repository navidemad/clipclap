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
const apply = (writing, change) => configureWriting(config('rapide', 'default'), writing, account, change);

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
  await expect(configureWriting(options, { target: 'low' }, {}, vi.fn())).rejects.toThrow(/Actualise/);
});
