<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import Button from '../ui/Button.svelte';

let { job, onselect }: { job: Job; onselect: (n: number) => void } = $props();
let dialog = $state<GenerationDialog>();
function lancer() {
  if (!job.n || production.running || production.ready[job.out] || production.awaitingResult(job) || !production.jobs.includes(job)) return;
  onselect(job.n);
  void production.runOne(job.id);
}
</script>

<Button size="sm" aria-haspopup="dialog" onclick={()=>dialog?.open()}>Tester la scène {job.n} · 1 vidéo {production.service(job)}</Button>
<GenerationDialog bind:this={dialog} label={job.label} video pending={false} ready={false} onconfirm={lancer}/>
