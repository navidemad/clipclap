import { untrack } from 'svelte';
import { repliques } from './parse';
import type { EtatMontage } from './platform/montage';
import { production } from './production.svelte';
import type { Reviewed } from './quality';
import { Quality } from './quality.svelte';
import { avisVideo, estGardee } from './relecture';
import { Verification } from './verification.svelte';
import { texteAlerte, visualTakes } from './visual';
import { VisualReview } from './visual.svelte';

export function clipReview(rendu: () => EtatMontage | undefined) {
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
  // Un prompt écrit pendant le contrôle ne le relance pas : les coupes se lisent sans être suivies.
  $effect(() => quality.watch(clips.map((c) => ({ ...c, coupes: untrack(() => production.coupesPrevues(c.n)) }))));
  // Une vidéo déjà écoutée ne se réécoute pas après un redémarrage.
  $effect(() => {
    const { avis } = production.state;
    const connus = clips.flatMap(({ n, url }) => {
      const connu = avis?.[`dialogue:${n}`];
      if (!url || !connu?.ecoute || connu.source !== url) return [];
      return [[url, { speech: $state.snapshot(connu.ecoute), accepted: estGardee(avis, `video:${n}`, url) }] as const];
    });
    dialogues.watch(clips, Object.fromEntries(connus));
  });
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
  // Un avis enregistré pendant le rendu ferait échouer le MP4 : le montage relit le film avant de livrer.
  const verification = new Verification(
    visual,
    () => reviewed,
    () => !!rendu()?.etape || !!production.progress.montage,
  );
  $effect(() => {
    if (verification.bloquee) untrack(() => verification.couper());
  });
  $effect(() => () => {
    verification.couper();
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
