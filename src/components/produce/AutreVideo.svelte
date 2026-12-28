<script lang="ts">
import FileVideo from '@lucide/svelte/icons/file-video';
import { type Job, production } from '@/lib/production.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import FileButton from '../ui/FileButton.svelte';

// Au montage, une vidéo signalée se remplace sans rien payer : par une prise déjà reçue ou par un fichier.
let { job }: { job: Job } = $props();
const id = $props.id();
let dialog = $state<HTMLDialogElement>();
let ouvert = $state(false);
let erreur = $state('');
let occupe = $state(false);
const prises = $derived(production.takesFor(job.out).length);
const attente = $derived(production.running ? 'Attends la fin de la production.' : occupe ? 'Enregistrement en cours' : undefined);
export function open() {
  erreur = '';
  ouvert = true;
  dialog?.showModal();
}
async function ajouter(fichier: File) {
  erreur = '';
  if (!fichier.type.startsWith('video/')) {
    erreur = 'Choisis un fichier vidéo.';
    return;
  }
  occupe = true;
  const fait = await production.replaceMedia(job.out, fichier).catch(() => undefined);
  occupe = false;
  if (fait) dialog?.close();
  else erreur = 'Vidéo non ajoutée. Vérifie le fichier et l’espace libre, puis réessaie.';
}
</script>

<Dialog heading="Utiliser une autre vidéo · Scène {job.n}" width="review" bind:element={dialog} aria-labelledby={id} onclose={() => (ouvert = false)}>
  <div class="grid gap-bloc text-sm">
    <p>C’est gratuit, et la vidéo actuelle reste dans les prises. Il faudra recréer le MP4.</p>
    {#if !prises}<p class="text-fg-muted">Tu n’as pas d’autre prise pour cette scène. Tu peux ajouter une vidéo faite ailleurs.</p>
    {:else if ouvert}<TakeHistory {job} onclose={() => dialog?.close()} />{/if}
    <FileButton class="justify-self-start" accept="video/*" disabled={!!attente} title={attente} onpick={ajouter}><FileVideo size={16} aria-hidden="true" />Choisir un fichier</FileButton>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
  </div>
</Dialog>
