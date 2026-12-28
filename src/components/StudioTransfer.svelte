<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import Check from '@lucide/svelte/icons/check';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import FileUp from '@lucide/svelte/icons/file-up';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import Save from '@lucide/svelte/icons/save';
import Upload from '@lucide/svelte/icons/upload';
import { backupLabel } from '@/lib/delivery';
import { dossierFilms } from '@/lib/dossierFilms';
import { BACKUP_ACCEPT, type StudioCopy, unpackStudio } from '@/lib/studioArchive';
import { canRestore, exportStudio, inventory, restoreStudio } from '@/lib/studioTransfer';
import ListeCourte from './ListeCourte.svelte';
import { card, dialogActions, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import Notice from './ui/Notice.svelte';

let { onfilm, onimport }: { onfilm: (file: File) => void; onimport: () => void } = $props();
// Ce que prennent `snapshotStudio` et `preferences`, puis ce qu’ils laissent (studioTransfer.ts, studioArchive.ts).
const INCLUS = [
  'Tes films : scénarios, images, vidéos et prises',
  'Tes adaptations, avec leur vidéo de départ',
  'Tes réglages et tes musiques favorites',
];
const aPart = $derived([
  `Le dossier « ${dossierFilms()} », avec tes MP4 déjà exportés`,
  'Tes clés Higgsfield et TikTok, à recoller',
  'Ton fichier .radar, à importer de nouveau',
  'Tes comptes IA, à reconnecter',
]);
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
  <p class="text-sm text-fg-muted">Un seul fichier pour changer d’ordinateur. Tu peux le vérifier ici. La restauration complète demande que ClipClap soit encore vide, sans projets ni réglages.</p>
  <div class="grid grid-cols-2 gap-cartes rounded-control bg-input p-3">
    <ListeCourte titre="Inclus" Icone={Check} lignes={INCLUS} />
    <ListeCourte titre="À garder à part" Icone={HardDrive} lignes={aPart} />
  </div>
  <div class="flex flex-wrap gap-controle">
    <Button onclick={() => start()}><Save size={16} aria-hidden="true" />Tout sauvegarder</Button>
    <Button onclick={() => picker.click()}><FileUp size={16} aria-hidden="true" />Vérifier ou restaurer une sauvegarde</Button>
    <input hidden type="file" accept={`${BACKUP_ACCEPT},.studio`} bind:this={picker} onchange={() => {
      const file = picker.files?.[0];
      picker.value = '';
      if (file) void start(file);
    }} />
  </div>
  <p class={hint}>Ce fichier n’est pas chiffré. Garde-le en lieu sûr. Les relevés de Mon TikTok et les vidéos suivies du Radar n’y sont pas : leur suivi repart de zéro sur l’autre ordinateur.</p>
</section>
<section class="{card} grid gap-bloc" aria-labelledby="tImportFilm">
  <h2 class="flex items-center gap-2 text-lg font-semibold" id="tImportFilm"><Clapperboard size={20} class="shrink-0 text-link" aria-hidden="true" />Un seul film</h2>
  <p class="text-sm text-fg-muted">Pour retrouver sur cet ordinateur un projet que tu avais sauvegardé ailleurs, par exemple sur un Drive ou une clé USB. Choisis son fichier <b>.studio</b>, créé avec « {backupLabel} », ou colle un scénario déjà écrit par une IA. Tu vérifies son contenu avant de confirmer.</p>
  <Button class="justify-self-start" onclick={onimport}><Upload size={16} aria-hidden="true" />Importer un film ou un scénario IA</Button>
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
      <div class="grid gap-1 text-sm">
        <h3 class="font-semibold">Fichiers que tu peux ouvrir</h3>
        <p class="text-fg-muted">Sauvegarde complète · <b>.clipclap</b> ou <b>.studio-local</b><br />Un seul film · <b>.studio</b></p>
      </div>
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
          <p class="text-sm text-fg-muted">Pour ajouter un seul film, ferme cette fenêtre et clique sur « Importer un film ou un scénario IA ».</p>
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
