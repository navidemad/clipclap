<script lang="ts">
import { production } from '@/lib/production.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';

// Premier épisode d’une série : une affiche par idée du scénario, à départager (DESIGN.md, « Choix de la miniature »).
let { late, onview }: { late: boolean; onview: (src: string, video: boolean) => void } = $props();
const lot = $derived(production.propositions);
const pretes = $derived(lot.filter((j) => production.ready[j.out]).length);
const attente = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : lot.some((j) => production.awaitingResult(j))
      ? 'Récupère d’abord la proposition en attente.'
      : undefined,
);
</script>

<p class="text-sm text-fg-muted" role="status">
  {pretes ? `${pretes} proposition${pretes > 1 ? 's' : ''} prête${pretes > 1 ? 's' : ''} sur ${lot.length}.` : `ClipClap dessinera ${lot.length} affiches, une génération chacune.`}
  Les autres resteront dans les prises.
</p>
<!-- Titre, affiches et boutons tiennent ensemble dans la fenêtre agrandie : on compare sans défiler. -->
<div class="grid max-w-5xl grid-cols-3 items-start gap-cartes">
  {#each lot as job (job.id)}
    <section id="job-{job.id}" aria-labelledby="t-{job.id}" class="{card} grid content-start gap-3 [overflow-wrap:anywhere]">
      <h3 id="t-{job.id}" class="text-base font-semibold">Proposition {job.proposition}</h3>
      <Thumb {job} {onview} />
      {#if production.ready[job.out]}
        <Button disabled={!!attente} title={attente} aria-label="Choisir la proposition {job.proposition}" onclick={() => production.choisirMiniature(job.proposition ?? 1)}>Choisir celle-ci</Button>
      {/if}
      {#if job.thumbnail?.idee}<p class="text-sm text-fg-muted">{job.thumbnail.idee}</p>{/if}
      <JobActions {job} awaitingResult={late} />
    </section>
  {/each}
</div>
