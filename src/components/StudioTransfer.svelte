<script lang="ts">
import { BACKUP_ACCEPT, type StudioCopy, unpackStudio } from '@/lib/studioArchive';
import { canRestore, exportStudio, inventory, restoreStudio } from '@/lib/studioTransfer';
import { card, dialogActions, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import Notice from './ui/Notice.svelte';

let { onfilm }: { onfilm: (file: File) => void } = $props();
let dialog = $state<HTMLDialogElement>();
let picker: HTMLInputElement;
let copy = $state.raw<StudioCopy>();
let reading = $state(false);
let fileName = $state('');
let empty = $state(false);
let progress = $state('');
let message = $state('');
let error = $state('');
export async function start(file?: File) {
  if (progress) return;
  if (file && /\.studio$/i.test(file.name)) {
    dialog?.close();
    onfilm(file);
    return;
  }
  reading = !!file;
  fileName = file?.name ?? '';
  empty = false;
  copy = undefined;
  error = message = '';
  progress = 'Lecture en cours…';
  if (!dialog?.open) dialog?.showModal();
  try {
    if (file) {
      copy = await unpackStudio(file, (p) => (progress = `Vérification du fichier… ${p} %`));
      empty = await canRestore();
      message = `Sauvegarde vérifiée ✓ ${inventory(copy)}`;
    } else {
      message = await exportStudio((text) => (progress = text));
    }
  } catch (e) {
    error =
      e instanceof Error && e.name === 'Error' ? e.message : 'Opération interrompue. Vérifie le fichier et l’espace libre, puis réessaie.';
  } finally {
    progress = '';
  }
}

async function restore() {
  if (!copy || !empty || progress) return;
  progress = 'Copie de tes projets et médias… Garde le Studio ouvert.';
  error = '';
  try {
    await restoreStudio(copy);
    progress = '';
    location.reload();
  } catch (e) {
    progress = '';
    error =
      e instanceof Error && e.name === 'Error'
        ? e.message
        : 'Copie interrompue. Rien n’a été remplacé. Vérifie l’espace libre et réessaie.';
  }
}
</script>

<svelte:window onbeforeunload={(e) => { if (progress) e.preventDefault(); }} />
<section class="{card} grid gap-3" aria-labelledby="tStudioCopy">
  <h2 class="text-lg font-semibold" id="tStudioCopy">Sauvegarde complète</h2>
  <p class="text-sm text-fg-muted">Garde tes films, brouillons, médias et réglages dans un seul fichier privé.</p>
  <div class="flex flex-wrap gap-3">
    <Button onclick={() => start()}>Sauvegarder tout le studio</Button>
    <Button onclick={() => picker.click()}>Vérifier ou restaurer une sauvegarde</Button>
    <input hidden type="file" accept={`${BACKUP_ACCEPT},.studio`} bind:this={picker} onchange={() => {
      const file = picker.files?.[0];
      picker.value = '';
      if (file) void start(file);
    }} />
  </div>
  <p class={hint}>Ce fichier n’est pas chiffré. Garde-le en lieu sûr et conserve à part tes fichiers de montage déjà exportés.</p>
</section>
<Dialog width="archive" bind:element={dialog} aria-labelledby="tTransfer"
  oncancel={(e) => { if (progress) e.preventDefault(); }} onclose={() => copy = undefined}>
  <div class="grid gap-4">
    <h2 id="tTransfer" class="font-display text-lg font-bold">{error ? copy ? 'Restauration interrompue' : reading ? 'Sauvegarde illisible' : 'Sauvegarde interrompue' : 'Sauvegarde complète'}</h2>
    {#if fileName}<p class="text-sm font-semibold [overflow-wrap:anywhere]">{fileName}</p>{/if}
    {#if progress || message}<p role="status" class="text-sm [overflow-wrap:anywhere]">{progress || message}</p>{/if}
    {#if error}<Notice tone="danger"><p>{error}</p></Notice>{/if}
    {#if error && reading && !copy}
      <p class="text-sm">Choisis un autre fichier. Le Studio reconnaît les sauvegardes complètes <b>.clipclap</b> et les films <b>.studio</b>.</p>
    {/if}
    {#if !progress}
      {#if copy && !error}
        {#if empty}
          <p class="text-sm text-fg-muted">Restaure uniquement ta propre sauvegarde. Le studio va copier les projets, les médias et les réglages, puis se rouvrir.</p>
          {#if copy.folder}
            <p class="text-sm text-fg-muted">Tu devras choisir à nouveau le dossier « {copy.folder} » dans Réglages.</p>
          {/if}
        {:else}
          <p class="text-sm text-fg-muted">Ce studio contient déjà des données. Pour les conserver, la restauration est réservée à une installation vide. Ouvre cette sauvegarde dans le Studio sur un autre ordinateur sans projets ni réglages. Pour ajouter un seul film ici, choisis son fichier .studio.</p>
        {/if}
      {/if}
      <footer class={dialogActions}>
        <Button onclick={() => dialog?.close()}>Fermer</Button>
        {#if reading && (!copy || !empty)}
          <Button variant="primary" onclick={() => picker.click()}>Choisir un autre fichier</Button>
        {/if}
        {#if copy && empty}
          <Button variant="primary" onclick={restore}>Restaurer tout le studio</Button>
        {/if}
      </footer>
    {/if}
  </div>
</Dialog>
