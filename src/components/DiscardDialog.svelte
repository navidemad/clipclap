<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { discardLabel } from '@/lib/refs';
import { estPayant, fournisseur } from '@/lib/tabs';
import { dialogActions } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { job, onrelease }: { job: Job; onrelease?: () => void } = $props();
const id = $props.id();
const site = $derived(production.site(job));
let dialog = $state<HTMLDialogElement>();
export function open() {
  dialog?.showModal();
}
async function confirm() {
  const release = onrelease;
  dialog?.close();
  await production.keepPrevious(job.id);
  if (!production.awaitingResult(job)) release?.();
}
</script>

<Dialog heading="{discardLabel(job.kind)} ?" width="short" bind:element={dialog} aria-labelledby={id} aria-describedby="{id}-detail">
  <div class="grid gap-4">
    <div id="{id}-detail" class="grid gap-2 text-sm">
      <strong>{job.label}</strong>
      <p>ClipClap ne cherchera plus ce résultat, même s’il arrive plus tard. Cette action est définitive.</p>
      <p>{production.ready[job.out] ? 'Tu gardes le fichier précédent.' : 'Cette tâche reviendra à « À faire ».'}</p>
      <p>{estPayant(site) ? `${fournisseur(site)} a peut-être déjà facturé cette vidéo.` : `La demande a peut-être déjà compté dans ton quota ${production.service(job)}.`} Si le résultat apparaît plus tard, télécharge-le et ajoute le fichier à la main sans relancer la génération.</p>
      <p>Tu devras relancer la production toi-même. Chaque nouvelle demande comptera pour une génération de plus.</p>
    </div>
    <div class={dialogActions}>
      <Button onclick={()=>dialog?.close()}>Annuler</Button>
      <Button variant="danger" onclick={confirm}>Confirmer l’abandon</Button>
    </div>
  </div>
</Dialog>
