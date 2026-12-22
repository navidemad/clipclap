import { acp, type Catalog, liaisonIndisponible } from './acp';
import { choice, steps, storyWriter } from './settings.svelte';

type Entry = { catalog?: Catalog; error?: string; loading: boolean };
export const effortNames: Record<string, string> = {
  none: 'Aucune',
  minimal: 'Minimale',
  low: 'Faible',
  medium: 'Moyenne',
  high: 'Élevée',
  xhigh: 'Très élevée',
  max: 'Maximale',
  ultra: 'Ultra',
  persistent: 'Persistante',
};

// Cache limité à l’écran. Un seul contrôle pour trois étapes qui partagent le même modèle.
export class Catalogs {
  private items = $state<Record<string, Entry>>({});
  private controller = new AbortController();
  get loading() {
    return Object.values(this.items).some((item) => item.loading);
  }
  get(model = '') {
    const base = this.items[''];
    return !model || base?.catalog?.model === model ? base : this.items[model];
  }
  clear() {
    this.controller.abort();
    this.controller = new AbortController();
    this.items = {};
  }
  load() {
    for (const [step] of steps) this.ensure(choice(step).model);
  }
  private ensure(model: string) {
    if (!this.get()) return void this.fetch('');
    const base = this.get();
    if (!base?.catalog || !model || this.get(model)) return;
    if (base.catalog.models.some((m) => m.value === model)) void this.fetch(model);
  }
  private async fetch(model: string) {
    this.items[model] = { loading: true };
    const entry = this.items[model];
    const signal = this.controller.signal;
    try {
      const { catalog } = await acp(
        storyWriter() === 'claude' ? 'claude' : 'codex-write',
        { check: true, writing: { model } },
        { timeout: 60000, signal },
      );
      if (!catalog?.models?.length) throw new Error('Aucun modèle disponible. Vérifie ton abonnement puis actualise les modèles.');
      entry.catalog = catalog;
    } catch (e) {
      const message = (e as Error).message;
      entry.error =
        message === liaisonIndisponible
          ? 'Liaison locale indisponible. Réessaie. Si la liste reste indisponible, redémarre le Studio.'
          : message;
    } finally {
      entry.loading = false;
      if (!signal.aborted && !model && entry.catalog) this.load();
    }
  }
}
