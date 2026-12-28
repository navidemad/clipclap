<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { cardState, STATES, stateWord } from '@/lib/states';
import StatusBadge from './ui/StatusBadge.svelte';

// Où en est un visuel : prêt, en cours chez son service, en attente avec son rang dans le lot, ou à régler.
let { job }: { job: Job } = $props();
const s = $derived(production.st(job));
const key = $derived(cardState(!!production.ready[job.out], production.suivi(job) ? 'run' : s.st, s.pendingResult, s.collectionFailed));
const position = $derived(production.lot?.ids.indexOf(job.id) ?? -1);
</script>

<StatusBadge status={STATES[key].status}
  label={key === 'run' ? `${production.service(job)} génère` : key === 'todo' && position >= 0 ? `En attente · ${position + 1}` : stateWord(key)} />
