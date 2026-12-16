<script lang="ts">
import { onDestroy, tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import { btn, btnPri, btnSm, fieldInline } from './ui';

let { job }: { job: Job } = $props();
let dialog = $state<HTMLDialogElement>();
let open = $state(false);
let alternative = $state<File>();
let preview = $state('');
let error = $state('');
let ref = $state('');
let original = $state('');
let width = $state(0);
let height = $state(0);
const references = $derived(job.refs.filter((key) => production.urls[key]));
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
  const image = alternative;
  dialog?.close();
  production.replaceMedia(job.out, image);
}
</script>
<button type="button" class="{btn} {btnSm} justify-self-start" disabled={!!busy} title={busy} onclick={async()=>{ref=references[0]??'';open=true;await tick();dialog?.showModal()}}>Comparer une variante</button>
{#if open}
<dialog bind:this={dialog} onclose={()=>{clear();open=false}} aria-label="Comparer les images" class="m-auto w-full max-w-[1040px] rounded-2xl bg-raised p-6 text-fg shadow-2xl backdrop:bg-black/60">
 <div class="grid gap-4">
  <header class="grid gap-1">
    <h2 class="font-display text-lg font-bold">Comparer les images · scène {job.n}</h2>
    <p class="text-sm text-fg-muted">Vérifie le visage, la tenue et le décor. La comparaison reste sur ton ordinateur.</p>
  </header>
  <div class="grid gap-4 {ref?'grid-cols-3':'grid-cols-2'}">
    {#if ref}
      <div class="grid content-start gap-2">
        <label class="flex h-11 min-w-0 items-center gap-2 text-sm">Référence
          <select class="{fieldInline} min-w-0 flex-1" bind:value={ref}>
            {#each references as key (key)}
              <option value={key}>{production.refLabel(key)}</option>
            {/each}
          </select>
        </label>
        <img src={production.urls[ref]} alt="Référence choisie" class="h-[45vh] w-full rounded-md bg-sunk object-contain"/>
      </div>
    {/if}
    <div class="grid content-start gap-2">
      <h3 class="flex h-11 items-center text-sm font-semibold">Image actuelle</h3>
      <img src={production.urls[job.out]} alt="Scène actuelle" class="h-[45vh] w-full rounded-md bg-sunk object-contain"
        onload={e=>{const img=e.currentTarget as HTMLImageElement;original=dimensions(img.naturalWidth,img.naturalHeight)}}/>
      <p class="text-xs text-fg-muted">{original}</p>
    </div>
    <div class="grid content-start gap-2">
      <label class="{btn} cursor-pointer focus-within:outline-2">{preview?'Choisir une autre variante':'Choisir une variante'}
       <input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/avif" onchange={e=>{choose(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
      </label>
      {#if preview}
        {#key preview}
          <img src={preview} alt="Variante à comparer" class="h-[45vh] w-full rounded-md bg-sunk object-contain"
            onload={e=>{const img=e.currentTarget as HTMLImageElement;width=img.naturalWidth;height=img.naturalHeight}}
            onerror={()=>{clear();error='Image illisible. Choisis un autre fichier.'}}/>
        {/key}
        {#if width}
        <p class="text-xs text-fg-muted">{dimensions(width,height)}</p>
        {/if}
      {:else}
        <p class="grid h-[45vh] place-content-center rounded-md border border-dashed border-border-strong p-6 text-center text-sm text-fg-muted">Choisis une autre image du même plan, créée avec le même texte et les mêmes références.</p>
      {/if}
      {#if error}<p role="alert" class="text-sm text-danger">{error}</p>{/if}
    </div>
  </div>
  <p class="text-sm">Si tu remplaces l’image, il faudra revalider les images et refaire les plans qui en dépendent.</p>
  <footer class="flex justify-end gap-3">
    <button type="button" class={btn} onclick={()=>dialog?.close()}>Garder l’image actuelle</button>
    {#if width}<button type="button" class={btnPri} disabled={!!busy} title={busy} onclick={use}>Utiliser la variante</button>{/if}
  </footer>
 </div>
</dialog>
{/if}
