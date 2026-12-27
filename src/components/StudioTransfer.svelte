<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import { backupLabel } from '@/lib/delivery';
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
let percent = $state<number>();
let operation = $state.raw<AbortController>();
function stop() {
  operation?.abort();
  operation = undefined;
  progress = 'Arrêt en cours…';
}
let bilan = $state('');
let calcul = $state(false);
function taille(n: number) {
  const i = n >= 1e9 ? 3 : n >= 1e6 ? 2 : n >= 1e3 ? 1 : 0;
  return (n / 1000 ** i).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' ' + ['o', 'ko', 'Mo', 'Go'][i];
}
async function mesurer() {
  if (calcul) return;
  calcul = true;
  bilan = 'Calcul en cours…';
  try {
    const { total, horsProjets } = await window.studio.projets.espace();
    bilan = `Tes médias occupent ${taille(total)} sur cet ordinateur.`;
    if (horsProjets)
      bilan += ` Les ${taille(horsProjets)} hors de tes projets actuels peuvent encore servir aux copies de secours. Garde-les.`;
  } catch {
    bilan = 'Impossible de mesurer tes médias. Vérifie le disque et réessaie.';
  } finally {
    calcul = false;
  }
}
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
  const controller = new AbortController();
  operation = controller;
  const { signal } = controller;
  progress = file ? 'Vérification du fichier…' : 'Lecture des projets…';
  if (!dialog?.open) dialog?.showModal();
  try {
    if (file) {
      const verified = await unpackStudio(file, (p) => (percent = p), signal);
      signal.throwIfAborted();
      empty = await canRestore();
      signal.throwIfAborted();
      copy = verified;
      message = `Sauvegarde vérifiée ✓ ${inventory(copy)}`;
    } else {
      message = await exportStudio(
        (text, p) => {
          progress = text;
          percent = p;
        },
        signal,
        () => {
          // La coquille va placer le fichier définitif. Il n’est plus possible de l’annuler.
          operation = undefined;
          progress = 'Finalisation de la sauvegarde…';
        },
      );
    }
  } catch (e) {
    if (signal.aborted) {
      message = 'Opération arrêtée. Tes projets restent intacts.';
      return;
    }
    error =
      e instanceof Error && e.name === 'Error' ? e.message : 'Opération interrompue. Vérifie le fichier et l’espace libre, puis réessaie.';
  } finally {
    operation = undefined;
    percent = undefined;
    progress = '';
  }
}

async function restore() {
  if (!copy || !empty || progress) return;
  progress = 'Copie de tes projets et médias… Garde ClipClap ouvert.';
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
<section class="{card} grid gap-bloc" aria-labelledby="tStudioCopy">
  <h2 class="flex items-center gap-2 text-lg font-semibold" id="tStudioCopy"><Archive size={20} class="shrink-0 text-link" aria-hidden="true" />Sauvegarde complète</h2>
  <p class="text-sm text-fg-muted">Pour changer d’ordinateur, garde tes films, brouillons, médias et réglages dans un fichier privé. Tu peux le vérifier ici. La restauration complète demande que ClipClap soit encore vide, sans projets ni réglages.</p>
  <p class="text-sm text-fg-muted">Pour reprendre un seul film ici, utilise « {backupLabel} » dans « Fichiers du film », puis importe le fichier obtenu.</p>
  <div class="flex flex-wrap gap-controle">
    <Button onclick={() => start()}>Tout sauvegarder</Button>
    <Button onclick={() => picker.click()}>Vérifier ou restaurer une sauvegarde</Button>
    {#if window.studio?.projets}
      <Button onclick={mesurer} disabled={calcul}>Mesurer l’espace des médias</Button>
    {/if}
    <input hidden type="file" accept={`${BACKUP_ACCEPT},.studio`} bind:this={picker} onchange={() => {
      const file = picker.files?.[0];
      picker.value = '';
      if (file) void start(file);
    }} />
  </div>
  {#if bilan}<p role="status" class="text-sm">{bilan}</p>{/if}
  <p class={hint}>Ce fichier n’est pas chiffré. Garde-le en lieu sûr et conserve à part tes fichiers de montage déjà exportés.</p>
</section>
<Dialog heading={error ? copy ? 'Restauration interrompue' : reading ? 'Sauvegarde illisible' : 'Sauvegarde interrompue' : 'Sauvegarde complète'} locked={progress || undefined} width="archive" bind:element={dialog} aria-labelledby="tTransfer"
  oncancel={(e) => { if (progress) e.preventDefault(); if (operation) stop(); }} onclose={() => copy = undefined}>
  <div class="grid gap-4">
    {#if fileName}<p class="text-sm font-semibold [overflow-wrap:anywhere]">{fileName}</p>{/if}
    <p role="status" class={progress || message ? "text-sm [overflow-wrap:anywhere]" : "sr-only"}>{progress || message}</p>
    {#if percent !== undefined}<progress class="w-full accent-accent" aria-label="Avancement" value={percent} max="100">{percent} %</progress>{/if}
    {#if operation}
      <div class={dialogActions}><Button variant="danger" onclick={stop}>Arrêter</Button></div>
    {/if}
    {#if error}<Notice tone="danger"><p>{error}</p></Notice>{/if}
    {#if error && reading && !copy}
      <p class="text-sm">Essaie une autre copie du fichier. Si tu n’en as pas, refais la sauvegarde sur l’ordinateur d’origine.</p>
      <details class="text-sm text-fg-muted">
        <summary class="cursor-pointer text-link">Quels fichiers puis-je ouvrir ?</summary>
        <p>Sauvegarde complète · <b>.clipclap</b> ou <b>.studio-local</b><br />Un seul film · <b>.studio</b></p>
      </details>
    {/if}
    {#if !progress}
      {#if copy && !error}
        {#if empty}
          <p class="text-sm text-fg-muted">Restaure uniquement ta propre sauvegarde. ClipClap va copier les projets, les médias et les réglages, puis se rouvrir.</p>
          {#if copy.folder}
            <p class="text-sm text-fg-muted">Tu devras choisir à nouveau le dossier « {copy.folder} » dans Réglages.</p>
          {/if}
        {:else}
          <p class="text-sm text-fg-muted">Tes projets et tes réglages restent intacts. Pour tout restaurer, ouvre cette sauvegarde dans une autre session de cet ordinateur ou sur un autre ordinateur où ClipClap n’a jamais servi.</p>
          <p class="text-sm text-fg-muted">Pour ajouter un film ici, ouvre « Projets », choisis « Nouveau projet », puis « Importer un film ou un scénario IA » avec le fichier du film.</p>
        {/if}
      {/if}
      {#if (reading && !copy) || (copy && empty)}
      <div class={dialogActions}>
        {#if reading && !copy}
          <Button variant="primary" onclick={() => picker.click()}>Choisir un autre fichier</Button>
        {/if}
        {#if copy && empty}
          <Button variant="primary" onclick={restore}>Tout restaurer</Button>
        {/if}
      </div>
      {/if}
    {/if}
  </div>
</Dialog>
