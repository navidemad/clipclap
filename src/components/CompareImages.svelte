<script lang="ts">
import { onDestroy, onMount } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import { fieldInline } from './ui';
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
let ref = $derived(references[0] ?? '');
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
const image = 'h-[30vh] w-full rounded-md bg-sunk object-contain';
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Échap garde l’image actuelle) -->
<section bind:this={panel} aria-labelledby="compareTitle" class="grid gap-3" onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onclose(); } }}>
  <h3 id="compareTitle" tabindex="-1" class="text-base font-semibold">Comparer une variante · image de départ</h3>
  <p class="text-sm text-fg-muted">Vérifie le visage, la tenue et le décor. La comparaison reste sur ton ordinateur.</p>
  <!-- Côte à côte, comme les prises : l’image actuelle à gauche, la variante à droite. -->
  <div class="grid grid-cols-2 gap-2">
    <figure class="grid min-w-0 content-start gap-1">
      <figcaption class="text-sm font-semibold">Image actuelle</figcaption>
      <img src={production.urls[job.out]} alt="Scène actuelle" class={image}
        onload={e=>{const img=e.currentTarget as HTMLImageElement;original=dimensions(img.naturalWidth,img.naturalHeight)}}/>
      <p class="text-xs text-fg-muted">{original}</p>
    </figure>
    <div class="grid min-w-0 content-start gap-1">
      {#if preview}
        <p class="text-sm font-semibold">Variante</p>
        {#key preview}
          <img src={preview} alt="Variante à comparer" class={image}
            onload={e=>{const img=e.currentTarget as HTMLImageElement;width=img.naturalWidth;height=img.naturalHeight}}
            onerror={()=>{clear();error='Image illisible. Choisis un autre fichier.'}}/>
        {/key}
        {#if width}<p class="text-xs text-fg-muted">{dimensions(width,height)}</p>{/if}
      {:else}
        <p class="text-sm font-semibold">Variante</p>
        <p class="grid h-[30vh] place-content-center rounded-md border border-dashed border-border-strong p-3 text-center text-xs text-fg-muted">Choisis une autre image du même plan, créée avec le même texte et les mêmes références.</p>
      {/if}
    </div>
  </div>
  <FileButton accept="image/png,image/jpeg,image/webp,image/avif" onpick={choose}>{preview?'Choisir une autre variante':'Choisir une variante'}</FileButton>
  {#if error}<p role="alert" class="text-sm text-danger">{error}</p>{/if}
  {#if ref}
    <div class="grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-center gap-bloc">
      <img src={production.urls[ref]} alt="Référence choisie" class="aspect-[9/16] w-full rounded-md bg-sunk object-contain"/>
      <label class="grid gap-1 text-sm">Référence
        <select class="{fieldInline} min-w-0" bind:value={ref}>
          {#each references as key (key)}<option value={key}>{production.refLabel(key)}</option>{/each}
        </select>
      </label>
    </div>
  {/if}
  {#if suite}<div class="grid gap-1 text-sm"><SuitesRemplacement {suite} /></div>{/if}
  <p class="text-sm">Après un remplacement, tu valides à nouveau les images.</p>
  <div class="flex flex-wrap items-center gap-bloc">
    <Button onclick={onclose}>Garder l’image actuelle</Button>
    {#if width}<Button variant="primary" class="ml-auto" disabled={!!busy} title={busy} onclick={use}>Utiliser la variante</Button>{/if}
  </div>
</section>
