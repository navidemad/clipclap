import { untrack } from 'svelte';
import { repliques } from './parse';
import { production } from './production.svelte';
import type { Reviewed } from './quality';
import { Quality } from './quality.svelte';
import { avisVideo, estGardee } from './relecture';
import { Verification } from './verification.svelte';
import { texteAlerte, visualTakes } from './visual';
import { VisualReview } from './visual.svelte';

export function clipReview() {
  const visual = new VisualReview((take, alertes) => production.noterAvis(`video:${take.n}`, avisVideo(take.url, alertes)));
  const takes = $derived(
    (production.pkg ? visualTakes(production.pkg, production.urls, production.ready) : []).map((t) => ({
      ...t,
      gardee: estGardee(production.state.avis, `video:${t.n}`, t.url),
    })),
  );
  $effect(() => {
    const id = production.pkg?.id;
    const current = takes;
    untrack(() => {
      const avis = $state.snapshot(production.state.avis) ?? {};
      const connus = current.flatMap(({ key, n, url }) => {
        const connu = avis[`video:${n}`];
        return connu?.source === url && connu.alertes ? [[key, connu.alertes] as const] : [];
      });
      visual.sync(id, current, Object.fromEntries(connus));
    });
  });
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
  const reviewed = $derived(
    clips.map((c): Reviewed => {
      const report = c.url ? quality.reports[c.url] : undefined;
      const dialogue = c.url ? dialogues.results[c.url] : undefined;
      const take = takes.find((t) => t.n === c.n);
      const findings = take && visual.results[take.key];
      if (!report) return { ...c, findings, dialogue };
      const alertes = [
        ...report.warnings,
        ...(findings ?? []).filter((a) => a.avis !== 'ecartee').map(texteAlerte),
        // Sans transcription, l’écoute a échoué : la vidéo n’est pas en cause.
        ...(dialogue?.warning && (dialogue.speech || dialogue.heard) ? [dialogue.warning] : []),
      ];
      if (take?.gardee) return { ...c, findings, dialogue, gardees: alertes, report: { ...report, warnings: [] } };
      return { ...c, findings, dialogue, report: { ...report, warnings: alertes } };
    }),
  );
  const verification = new Verification(visual, () => reviewed);
  $effect(() => () => {
    verification.arreter();
    visual.stop();
    dialogues.stop();
  });
  return {
    dialogues,
    visual,
    verification,
    get clips() {
      return reviewed;
    },
  };
}
