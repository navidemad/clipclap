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

function planName(agent, account) {
  if (agent === 'claude') {
    const plan = account?._meta?.claudeCode?.plan;
    return /^(pro|max|team|enterprise|free)$/i.test(plan) ? `Claude ${plan[0].toUpperCase()}${plan.slice(1)}` : 'Claude';
  }
  return /^ChatGPT (Free|Go|Plus|Pro|Prolite|Business|Team|Enterprise|Edu)$/i.test(account?.label) ? account.label : 'ChatGPT';
}

// Claude peut annoncer une limite hebdomadaire distincte pour une famille de modèles.
function available(model, quota) {
  const tokens = model.toLowerCase().split(/[^a-z0-9]+/);
  return quota.pools.every((pool) => {
    if (!pool.poolId.startsWith('seven_day_') || !tokens.includes(pool.poolId.slice('seven_day_'.length))) return true;
    return (
      pool.state === 'available' &&
      pool.meters?.length &&
      pool.meters.every((m) => Number.isFinite(m.usedPercent) && m.usedPercent >= 0 && m.usedPercent < 100 && m.status !== 'exceeded')
    );
  });
}

export async function configureWriting(agent, config, writing, account, quota, setOption, preview) {
  const models = choices(option(config, 'model'))
    .filter((o) => o.value !== 'default' && available(o.value, quota))
    .map(({ value, name }) => ({ value, name: name?.slice(0, 100) || value }));
  const initial = option(config, 'model')?.currentValue;
  // Chez Claude, « default » peut désigner un autre modèle que le dernier Opus.
  const model = writing.model || (agent === 'claude' ? 'opus' : initial);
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
  return { plan: planName(agent, account), models, model: allowed ? model : '', efforts };
}
