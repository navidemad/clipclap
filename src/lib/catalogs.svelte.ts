import { acp, type Catalog, liaisonIndisponible } from './acp';
import { choice, selectedWriter, steps, strictAgent, type Writer } from './settings.svelte';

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
  get(writer: Writer, model = '') {
    const base = this.items[writer];
    return !model || base?.catalog?.model === model ? base : this.items[`${writer}:${model}`];
  }
  clear() {
    this.controller.abort();
    this.controller = new AbortController();
    this.items = {};
  }
  load() {
    for (const [step] of steps) this.ensure(selectedWriter(step), choice(step).model);
  }
  private ensure(writer: Writer, model: string) {
    if (!this.get(writer)) return void this.fetch(writer, '');
    const base = this.get(writer);
    if (!base?.catalog || !model || this.get(writer, model)) return;
    if (base.catalog.models.some((m) => m.value === model)) void this.fetch(writer, model);
  }
  private async fetch(writer: Writer, model: string) {
    const key = model ? `${writer}:${model}` : writer;
    this.items[key] = { loading: true };
    const entry = this.items[key];
    const signal = this.controller.signal;
    try {
      const { catalog } = await acp(strictAgent(writer), { check: true, writing: { model } }, { timeout: 60000, signal });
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
