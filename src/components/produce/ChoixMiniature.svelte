<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import AvisImage from '../AvisImage.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';
import Relecture from './Relecture.svelte';

// Premier épisode d’une série : une affiche par idée du scénario, à départager (DESIGN.md, « Choix de la miniature »).
let { late, onview, onchoisie }: { late: boolean; onview: (src: string, video: boolean) => void; onchoisie?: () => void } = $props();
const lot = $derived(production.propositions);
const pretes = $derived(lot.filter((j) => production.ready[j.out]).length);
const attente = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : lot.some((j) => production.awaitingResult(j))
      ? 'Récupère d’abord la proposition en attente.'
      : undefined,
);
// Un conseil, pas un choix : les trois boutons restent égaux.
const conseil = $derived(production.miniatureConseillee);
async function choisir(rang = 1) {
  if (await production.choisirMiniature(rang)) onchoisie?.();
}
</script>

<p class="text-sm text-fg-muted" role="status">
  {pretes ? `${pretes} proposition${pretes > 1 ? 's' : ''} prête${pretes > 1 ? 's' : ''} sur ${lot.length}.` : `ClipClap dessinera ${lot.length} affiches, une génération chacune.`}
  Celle que tu choisis servira de modèle à toute la série. Les autres resteront dans ses versions.
</p>
<Relecture groupe="miniatures" />
<!-- Titre, affiches et boutons tiennent ensemble dans la fenêtre agrandie : on compare sans défiler. -->
<div class="grid grid-cols-3 items-start gap-cartes">
  {#each lot as job (job.id)}
    <section id="job-{job.id}" aria-labelledby="t-{job.id}" class="{card} grid content-start gap-3 [overflow-wrap:anywhere]">
      <!-- L’étiquette se pose sur la ligne du titre : elle arrive sans déplacer les boutons. -->
      <div class="flex min-h-6 items-center justify-between gap-2">
        <h3 id="t-{job.id}" class="text-base font-semibold">Proposition {job.proposition}</h3>
        {#if conseil?.preferee === job.out}<StatusBadge status="ready" label="Conseillée par {writerName(storyWriter())}" />{/if}
      </div>
      <Thumb {job} {onview} />
      {#if production.ready[job.out]}
        <Button disabled={!!attente} title={attente} aria-label="Choisir la proposition {job.proposition}" onclick={() => choisir(job.proposition)}><Check size={16} aria-hidden="true" />Choisir celle-ci</Button>
      {/if}
      {#if conseil?.preferee === job.out}<p class="text-sm"><b class="font-semibold">Pourquoi celle-ci :</b> {conseil.raison}</p>{/if}
      <AvisImage {job} />
      {#if job.thumbnail?.idee}<p class="text-sm text-fg-muted">{job.thumbnail.idee}</p>{/if}
      <!-- Une affiche prête range ses actions dans le menu : les trois cartes tiennent dans la fenêtre. -->
      <JobActions {job} awaitingResult={late} forme={production.ready[job.out] ? 'menu' : 'fiche'} />
    </section>
  {/each}
</div>
