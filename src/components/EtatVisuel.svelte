<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { ETIQUETTES } from '@/lib/relecture';
import { STATES, stateWord } from '@/lib/states';
import StatusBadge from './ui/StatusBadge.svelte';

// Où en est un visuel : prêt, en cours chez son service, en attente avec son rang dans le lot, ou à régler.
let {
  job,
  avecAvis = false,
}: {
  job: Job;
  /** Une fois le visuel prêt, l’avis de la relecture prend la place de « Prête » : une seule étiquette, jamais deux qui se contredisent. */
  avecAvis?: boolean;
} = $props();
const key = $derived(production.etat(job));
const position = $derived(production.lot?.ids.indexOf(job.id) ?? -1);
const avis = $derived(avecAvis && key === 'ready' ? production.avisDe(job) : undefined);
</script>

{#if avis}
  <StatusBadge {...ETIQUETTES[avis.verdict]} />
{:else}
  <StatusBadge status={STATES[key].status}
    label={key === 'run' ? `${production.service(job)} génère` : key === 'todo' && position >= 0 ? `En attente · ${position + 1}` : stateWord(key)} />
{/if}
