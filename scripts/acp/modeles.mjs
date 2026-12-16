// Ne jamais relayer les métadonnées de compte, les descriptions ou les autres
// options ACP (outils, permissions, vitesse…). Les choix valent pour une session.
export class ChoixIndisponible extends Error {
  constructor() {
    super('Modèle ou niveau de réflexion indisponible. Actualise les modèles dans Réglages.');
  }
}

function option(config, category) {
  return config?.find((o) => o.category === category && o.type === 'select');
}
function choices(option) {
  return (option?.options ?? [])
    .flatMap((o) => o.options ?? [o])
    .filter((o) => typeof o.value === 'string' && o.value && o.value.length <= 160);
}

function planName(account) {
  return /^ChatGPT (Free|Go|Plus|Pro|Prolite|Business|Team|Enterprise|Edu)$/i.test(account?.label) ? account.label : 'ChatGPT';
}

export async function configureWriting(config, writing, account, setOption, preview) {
  const models = choices(option(config, 'model'))
    .filter((o) => o.value !== 'default')
    .map(({ value, name }) => ({ value, name: name?.slice(0, 100) || value }));
  const initial = option(config, 'model')?.currentValue;
  const model = writing.model || initial;
  async function select(category, value) {
    const field = option(config, category);
    if (!choices(field).some((o) => o.value === value)) throw new ChoixIndisponible();
    if (field.currentValue !== value) {
      try {
        config = (await setOption(field.id, value)).configOptions;
      } catch {
        throw new ChoixIndisponible();
      }
      if (option(config, category)?.currentValue !== value) throw new ChoixIndisponible();
    }
  }
  const allowed = models.some((o) => o.value === model);
  if (!allowed && (!preview || writing.model)) throw new ChoixIndisponible();
  if (allowed) await select('model', model);

  // La liste des niveaux peut changer complètement après la sélection du modèle.
  const efforts = allowed
    ? choices(option(config, 'thought_level'))
        .map((o) => o.value)
        .filter((v) => v !== 'default')
    : [];
  const levels = ['none', 'minimal', 'low', 'medium', 'high'];
  const target = levels
    .slice(0, levels.indexOf(writing.target) + 1)
    .reverse()
    .find((v) => efforts.includes(v));
  const effort = writing.effort || target;
  if (!effort && writing.target && efforts.length) throw new ChoixIndisponible();
  if (effort) {
    if (!efforts.includes(effort)) throw new ChoixIndisponible();
    await select('thought_level', effort);
    if (option(config, 'model')?.currentValue !== model) throw new ChoixIndisponible();
  }
  return { plan: planName(account), models, model: allowed ? model : '', efforts };
}
