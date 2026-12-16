<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { discardLabel } from '@/lib/refs';
import { dialogActions } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { job, onrelease }: { job: Job; onrelease?: () => void } = $props();
const id = $props.id();
let dialog = $state<HTMLDialogElement>();
export function open() {
  dialog?.showModal();
}
async function confirm() {
  dialog?.close();
  await production.keepPrevious(job.id);
  if (!production.awaitingResult(job)) onrelease?.();
}
</script>

<Dialog width="short" bind:element={dialog} aria-labelledby={id} aria-describedby="{id}-detail">
  <div class="grid gap-4">
    <h2 {id} class="font-display text-lg font-bold">{discardLabel(job.kind)} ?</h2>
    <div id="{id}-detail" class="grid gap-2 text-sm">
      <strong>{job.label}</strong>
      <p>ClipClap ne cherchera plus ce résultat, même s’il arrive plus tard. Cette action est définitive.</p>
      <p>{production.ready[job.out] ? 'Tu gardes le fichier précédent.' : 'Cette tâche reviendra à « À faire ».'}</p>
      <p>Tu devras relancer la production toi-même. Chaque nouvelle demande comptera pour une génération de plus.</p>
    </div>
    <footer class={dialogActions}>
      <Button onclick={()=>dialog?.close()}>Annuler</Button>
      <Button variant="danger" onclick={confirm}>Confirmer l’abandon</Button>
    </footer>
  </div>
</Dialog>
