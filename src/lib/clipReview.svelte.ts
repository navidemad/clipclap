import { untrack } from 'svelte';
import { repliques } from './parse';
import { production } from './production.svelte';
import { Quality } from './quality.svelte';
import { texteAlerte, visualTakes } from './visual';
import { VisualReview } from './visual.svelte';

export function clipReview() {
  const visual = new VisualReview();
  const takes = $derived(production.pkg ? visualTakes(production.pkg, production.urls, production.ready) : []);
  $effect(() => {
    const id = production.pkg?.id;
    const current = takes;
    untrack(() => visual.sync(id, current));
  });
  $effect(() => () => visual.stop());
  const quality = new Quality();
  const dialogues = production.dialogues;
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
  $effect(() => () => dialogues.stop());
  const reviewed = $derived(
    clips.map((c) => {
      const report = c.url ? quality.reports[c.url] : undefined;
      const dialogue = c.url ? dialogues.results[c.url] : undefined;
      const take = takes.find((t) => t.n === c.n);
      const findings = take && visual.results[take.key];
      const extra = [
        ...(findings ?? []).filter((a) => a.avis !== 'ecartee').map(texteAlerte),
        ...(dialogue?.warning ? [dialogue.warning] : []),
      ];
      return {
        ...c,
        findings,
        dialogue,
        report: report && extra.length ? { ...report, warnings: [...report.warnings, ...extra] } : report,
      };
    }),
  );
  return {
    dialogues,
    visual,
    get clips() {
      return reviewed;
    },
  };
}
