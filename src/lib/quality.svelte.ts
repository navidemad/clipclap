import { untrack } from 'svelte';
import { type Clip, inspectClip, type Report } from './quality';

// Une URL locale par prise. Un remplacement ou un changement de film rend
// immédiatement le rapport précédent invisible, même en cours de décodage.
export class Quality {
  reports = $state.raw<Record<string, Report>>({});
  watch(clips: Clip[]) {
    const controller = new AbortController();
    const previous = untrack(() => this.reports);
    const keep: Record<string, Report> = {};
    for (const { url } of clips) if (url && previous[url]) keep[url] = previous[url];
    this.reports = keep;
    void this.scan(clips, controller.signal);
    return () => controller.abort();
  }
  private async scan(clips: Clip[], signal: AbortSignal) {
    await Promise.resolve();
    for (const clip of clips) {
      const url = clip.url;
      if (signal.aborted) return;
      if (!url || this.reports[url]) continue;
      const timeout = AbortSignal.timeout(30000);
      const result = await inspectClip({ ...clip, url }, AbortSignal.any([signal, timeout])).catch(() => ({
        warnings: ['Contrôle incomplet. Regarde et écoute la scène.'],
      }));
      if (signal.aborted) return;
      this.reports = { ...this.reports, [url]: result };
    }
  }
}
