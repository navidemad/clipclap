/* L'état affiché de chaque projet, partagé par le panneau Projets et les films du rail. */
import { draft } from './draft.svelte';
import { production, projects } from './production.svelte';
import { writerName } from './settings.svelte';

class Lignes {
  /** Numéro des projets de même titre, le plus ancien d'abord */
  numbers = $derived.by(() => {
    const counts = new Map<string, number>();
    const result = new Map<string, number>();
    for (const p of projects.list) counts.set(p.title, (counts.get(p.title) ?? 0) + 1);
    for (const p of projects.list) {
      const n = counts.get(p.title) ?? 0;
      if (n > 1) result.set(p.key, n);
      counts.set(p.title, n - 1);
    }
    return result;
  });
  private brouillon = $derived.by(() => {
    if (draft.asr) return 'Transcription…';
    return draft.live ? `${writerName(draft.live.writer)} ${draft.live.text ? 'écrit' : 'prépare'}…` : '';
  });
  private film = $derived(production.currentStatus());
  // Le travail du moteur d'abord, puis le film chargé ou le brouillon en cours. `avancement` garde les vidéos prêtes
  // pendant la production, quand `status` ne dit plus que « En production ».
  rows = $derived(
    projects.list.map((p) => {
      const loaded = p.key === `pkg:${production.pkg?.id}`;
      const avancement = loaded ? this.film : this.brouillon && p.key === `draft:${draft.d.id}` ? this.brouillon : p.status;
      return { p, loaded, avancement, status: production.statutTravail(p.key) ?? avancement };
    }),
  );
}
export const lignes = new Lignes();
