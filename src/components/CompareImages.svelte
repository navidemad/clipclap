<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ImagePlus from '@lucide/svelte/icons/image-plus';
import { onDestroy, onMount } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import Button from './ui/Button.svelte';
import FileButton from './ui/FileButton.svelte';

// Comparer une variante de l’image de départ, dans l’inspecteur de la scène (DESIGN.md, « Comparer une variante ») :
// l’image actuelle reste en place tant que le créateur ne choisit pas la variante. Échap la garde.
let { job, onclose }: { job: Job; onclose: () => void } = $props();
let panel = $state<HTMLElement>();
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
onMount(() => panel?.querySelector<HTMLElement>('h3')?.focus());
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
  onclose();
}
const image = 'aspect-[9/16] w-full rounded-md bg-sunk object-contain';
</script>

{#snippet choisir(texte: string)}<FileButton size="sm" accept="image/png,image/jpeg,image/webp,image/avif" onpick={choose}>{texte}</FileButton>{/snippet}
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Échap garde l’image actuelle) -->
<section bind:this={panel} aria-labelledby="compareTitle" class="grid gap-3" onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onclose(); } }}>
  <h3 id="compareTitle" tabindex="-1" class="text-base font-semibold">Comparer une variante · image de départ</h3>
  <p class="text-sm text-fg-muted">Pose une autre image à côté, puis garde la meilleure. Rien ne change tant que tu n’as pas choisi.</p>
  <!-- Côte à côte, comme les prises : l’image actuelle à gauche, la variante à droite. -->
  <div class="grid grid-cols-2 gap-bloc">
    <figure class="grid min-w-0 content-start gap-1">
      <figcaption class="text-sm font-semibold">Image actuelle</figcaption>
      <img src={production.urls[job.out]} alt="Scène actuelle" class={image}
        onload={e=>{const img=e.currentTarget as HTMLImageElement;original=dimensions(img.naturalWidth,img.naturalHeight)}}/>
      <p class="text-xs text-fg-muted">{original}</p>
    </figure>
    <div class="grid min-w-0 content-start gap-1">
      <p class="text-sm font-semibold">Variante</p>
      {#if preview}
        {#key preview}
          <img src={preview} alt="Variante à comparer" class={image}
            onload={e=>{const img=e.currentTarget as HTMLImageElement;width=img.naturalWidth;height=img.naturalHeight}}
            onerror={()=>{clear();error='Image illisible. Choisis un autre fichier.'}}/>
        {/key}
        {#if width}<p class="text-xs text-fg-muted">{dimensions(width,height)}</p>{/if}
      {:else}
        <div class="grid aspect-[9/16] w-full place-content-center justify-items-center gap-bloc rounded-md border-2 border-dashed border-border-strong bg-sunk p-3 text-center text-xs text-fg-muted" role="group" aria-label="Zone de dépôt de la variante"
          ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); e.stopPropagation(); choose(e.dataTransfer?.files[0]); }}>
          <ImagePlus size={32} strokeWidth={1.25} aria-hidden="true" />
          <p>Dépose une image de la même scène, ou choisis-la sur ton ordinateur.</p>
          {@render choisir('Choisir une image')}
        </div>
      {/if}
    </div>
  </div>
  {#if preview}<div>{@render choisir('Choisir une autre image')}</div>{/if}
  {#if error}<p role="alert" class="text-sm text-danger">{error}</p>{/if}
  <!-- Ce que le remplacement coûte se lit au moment de choisir, pas avant d’avoir une variante. -->
  {#if width}
    {#if suite}<div class="grid gap-1 text-sm"><SuitesRemplacement {suite} /></div>{/if}
    <p class="text-sm">Si tu prends la variante, tu valideras à nouveau les images.</p>
  {/if}
  <div class="flex flex-wrap items-center gap-bloc">
    <Button onclick={onclose}><Check size={16} aria-hidden="true" />Garder l’image actuelle</Button>
    {#if width}<Button variant="primary" class="ml-auto" disabled={!!busy} title={busy} onclick={use}>Utiliser la variante</Button>{/if}
  </div>
  <!-- Les planches viennent après le choix : elles aident, sans repousser les deux boutons hors de l’écran. -->
  {#if references.length}
    <div class="grid gap-2">
      <p class="text-sm">Mêmes visages, mêmes tenues ? Compare avec {references.length > 1 ? 'les planches' : 'la planche'} :</p>
      <ul class="flex flex-wrap gap-bloc">
        {#each references as key (key)}
          <li class="grid w-(--colonne-vignette) content-start gap-1 text-xs"><img src={production.urls[key]} alt="" class="aspect-[9/16] w-full rounded-md bg-sunk object-contain" />{production.refLabel(key)}</li>
        {/each}
      </ul>
    </div>
  {/if}
</section>
