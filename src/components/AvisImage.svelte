<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { type Job, production } from '@/lib/production.svelte';
import { type Avis, ETIQUETTES } from '@/lib/relecture';
import GenerationDialog from './GenerationDialog.svelte';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// Avis de la relecture sur une image. La correction est déjà écrite : un clic, puis la confirmation de la génération.
let {
  job,
  demo,
  carte = false,
}: {
  job: Job;
  demo?: Avis /** Sous une planche : l’étiquette est déjà sur l’image (`EtatVisuel`) et le bouton prend toute la largeur. */;
  carte?: boolean;
} = $props();
const avis = $derived(demo ?? production.avisDe(job));
// Une relecture trouve toujours quelque chose à redire : ne pas pousser à refaire sans fin.
const dejaRefaite = $derived(avis?.verdict === 'refaire' && production.takesFor(job.out).length > 0);
const bloque = $derived(production.running ? 'Attends la fin de la production.' : production.blockedJob(job) || undefined);
let confirmation = $state<GenerationDialog>();
</script>

{#if avis}
  <div class="grid gap-1 text-sm">
    <!-- Pendant une nouvelle génération, l’image montre « ChatGPT génère » : l’étiquette revient ici pour que l’explication garde son sens. -->
    {#if !carte || production.etat(job) !== 'ready'}<StatusBadge {...ETIQUETTES[avis.verdict]} />{/if}
    <p class="[overflow-wrap:anywhere]">{avis.raison}</p>
    {#if dejaRefaite}<p class="text-xs text-fg-muted">Tu l’as déjà refaite. Si elle te plaît, garde-la.</p>{/if}
    {#if avis.correction}
      <details class="text-xs">
        <summary class="cursor-pointer text-link">Voir la correction proposée</summary>
        <p class="mt-1 text-fg-muted [overflow-wrap:anywhere]">{avis.correction}</p>
      </details>
      <Button size="sm" class="justify-self-start" fullWidth={carte} align={carte ? 'start' : 'center'} disabled={!!bloque} title={bloque} aria-label="Corriger et refaire · {job.label}" onclick={() => confirmation?.open()}>{#if carte}<Sparkles size={16} class="shrink-0" aria-hidden="true" />{/if}Corriger et refaire</Button>
      {#key job}
        <GenerationDialog bind:this={confirmation} label={job.label} video={false} pending={false} ready suite={production.suites(job)}
          onconfirm={() => production.refaireSelonAvis(job)} />
      {/key}
    {/if}
  </div>
{/if}
