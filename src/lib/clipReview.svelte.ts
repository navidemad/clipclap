import { Dialogues } from './dialogues.svelte';
import { repliques } from './parse';
import { production } from './production.svelte';
import { Quality } from './quality.svelte';

export function clipReview() {
  const quality = new Quality();
  const dialogues = new Dialogues();
  const clips = $derived(
    (production.pkg?.scenes ?? []).map((s) => ({
      n: s.n,
      title: s.title,
      expected: s.dur,
      line: repliques(s.vid).join(' '),
      url: production.ready[`video:${s.n}`] ? production.urls[`video:${s.n}`] : undefined,
    })),
  );
  $effect(() => quality.watch(clips));
  $effect(() => dialogues.watch(clips));
  const reviewed = $derived(
    clips.map((c) => {
      const report = c.url ? quality.reports[c.url] : undefined;
      const dialogue = c.url ? dialogues.results[c.url] : undefined;
      return {
        ...c,
        dialogue,
        report: report && dialogue?.warning ? { ...report, warnings: [...report.warnings, dialogue.warning] } : report,
      };
    }),
  );
  return {
    dialogues,
    get clips() {
      return reviewed;
    },
  };
}
