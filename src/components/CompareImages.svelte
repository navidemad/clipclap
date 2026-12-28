<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ImagePlus from '@lucide/svelte/icons/image-plus';
import Replace from '@lucide/svelte/icons/replace';
import { onDestroy, onMount } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import FileButton from './ui/FileButton.svelte';

// Comparer une variante de l’image de départ dans une grande fenêtre, avec les planches à côté (« Comparer une variante ») :
// les visages et les tenues se jugent en grand. Monter le composant ouvre la fenêtre, la fermer garde l’image actuelle.
let { job, onclose }: { job: Job; onclose: () => void } = $props();
let dialog = $state<HTMLDialogElement>();
let alternative = $state<File>();
let preview = $state('');
let error = $state('');
const references = $derived(job.refs.filter((key) => production.urls[key]));
let original = $state('');
let width = $state(0);
let height = $state(0);
const suite = $derived(production.suites(job));
const busy = $derived(production.running ? 'Attends la fin de la production.' : undefined);
function dimensions(w: number, h: number) {
  return `${w} × ${h} px · ${Math.abs(w / h - 9 / 16) < 0.01 ? 'Format vertical 9:16' : 'Vérifie le cadrage vertical'}`;
}
function clear() {
  if (preview) URL.revokeObjectURL(preview);
  alternative = undefined;
  preview = '';
  width = height = 0;
  error = '';
}
onMount(() => dialog?.showModal());
onDestroy(clear);
function choose(file: File | undefined) {
  if (!file) return;
  clear();
  if (!file.type.startsWith('image/')) {
    error = 'Choisis une image.';
    return;
  }
  alternative = file;
  preview = URL.createObjectURL(file);
}
function use() {
  if (!alternative || !width || busy) return;
  production.replaceMedia(job.out, alternative);
  dialog?.close();
}
const image = 'aspect-[9/16] h-[58vh] max-w-none rounded-md bg-sunk object-contain';
</script>

{#snippet choisir(texte: string)}<FileButton size="sm" accept="image/png,image/jpeg,image/webp,image/avif" onpick={choose}><ImagePlus size={16} aria-hidden="true" />{texte}</FileButton>{/snippet}

<Dialog heading="Comparer une variante · image de départ" width="image" bind:element={dialog} {onclose} aria-labelledby="compareTitle">
  <div class="grid gap-bloc {references.length ? 'w-[80vw]' : ''}">
    <p class="text-sm text-fg-muted">Pose une autre image à côté, puis garde la meilleure. Rien ne change tant que tu n’as pas choisi.</p>
    <div class="flex items-start gap-sections">
      <!-- Côte à côte, comme les prises : l’image actuelle à gauche, la variante à droite. -->
      <div class="flex shrink-0 gap-bloc">
        <figure class="grid content-start gap-1">
          <figcaption class="text-sm font-semibold">Image actuelle</figcaption>
          <img src={production.urls[job.out]} alt="Scène actuelle" class={image}
            onload={e=>{const img=e.currentTarget as HTMLImageElement;original=dimensions(img.naturalWidth,img.naturalHeight)}}/>
          <p class="min-h-5 text-xs text-fg-muted">{original}</p>
        </figure>
        <div class="grid content-start gap-1">
          <p class="text-sm font-semibold">Variante</p>
          {#if preview}
            {#key preview}
              <img src={preview} alt="Variante à comparer" class={image}
                onload={e=>{const img=e.currentTarget as HTMLImageElement;width=img.naturalWidth;height=img.naturalHeight}}
                onerror={()=>{clear();error='Image illisible. Choisis un autre fichier.'}}/>
            {/key}
            <p class="min-h-5 text-xs text-fg-muted">{width ? dimensions(width,height) : ''}</p>
          {:else}
            <div class="grid aspect-[9/16] h-[58vh] place-content-center justify-items-center gap-bloc rounded-md border-2 border-dashed border-border-strong bg-sunk p-cartes text-center text-sm text-fg-muted" role="group" aria-label="Zone de dépôt de la variante"
              ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); e.stopPropagation(); choose(e.dataTransfer?.files[0]); }}>
              <ImagePlus size={32} strokeWidth={1.25} aria-hidden="true" />
              <p>Dépose une image de la même scène, ou choisis-la sur ton ordinateur.</p>
              {@render choisir('Choisir une image')}
            </div>
          {/if}
        </div>
      </div>
      {#if references.length}
        <section aria-labelledby="comparePlanches" class="grid min-w-0 flex-1 gap-1">
          <h3 id="comparePlanches" class="text-sm"><b class="font-semibold">{references.length > 1 ? 'Planches des personnages' : 'Planche du personnage'}</b><span class="text-fg-muted">{' · mêmes visages, mêmes tenues ?'}</span></h3>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier au-delà de deux planches) -->
          <ul class="grid max-h-[62vh] grid-cols-2 content-start gap-bloc overflow-y-auto" tabindex="0" aria-label="Planches à comparer">
            {#each references as key (key)}
              <li class="grid content-start gap-1 text-xs"><img src={production.urls[key]} alt="" class="aspect-[9/16] max-h-[58vh] w-full rounded-md bg-sunk object-contain" />{production.refLabel(key)}</li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
    {#if error}<p role="alert" class="text-sm text-danger">{error}</p>{/if}
    <div class="flex items-end gap-cartes">
      <!-- Ce que le remplacement coûte se lit au moment de choisir, pas avant d’avoir une variante. -->
      {#if width}
        <div class="grid min-w-0 gap-1 text-sm">
          {#if suite}<SuitesRemplacement {suite} />{/if}
          <p>Si tu prends la variante, tu valideras à nouveau les images.</p>
        </div>
      {/if}
      <div class="ml-auto flex shrink-0 items-center gap-bloc">
        {#if preview}{@render choisir('Choisir une autre image')}{/if}
        <Button onclick={() => dialog?.close()}><Check size={16} aria-hidden="true" />Garder l’image actuelle</Button>
        {#if width}<Button variant="primary" disabled={!!busy} title={busy} onclick={use}><Replace size={16} aria-hidden="true" />Utiliser la variante</Button>{/if}
      </div>
    </div>
  </div>
</Dialog>
