<script lang="ts">
import { production } from '@/lib/production.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  src = $bindable<string | null>(null),
  video = false,
  imageKey,
}: { imageKey?: string; src: string | null; video?: boolean } = $props();
let ended = $state(false);
let duration = $state(0);
// Les planches se parcourent entre elles, les images du film et la miniature aussi.
const ouvert = $derived(production.producer(imageKey ?? ''));
const images = $derived(
  production.jobs.filter(
    (j) => j.kind === 'image' && (j.group === 'char') === (ouvert?.group === 'char') && production.ready[j.out] && production.urls[j.out],
  ),
);
// Le moteur déduplique les médias. Deux scènes peuvent avoir exactement la même URL.
let index = $derived(src && imageKey ? images.findIndex((j) => j.out === imageKey) : -1);
function move(delta: number) {
  const job = images[index + delta];
  if (job) index += delta;
}
let dlg = $state<HTMLDialogElement>();
$effect(() => {
  if (src && !dlg?.open) dlg?.showModal();
  if (!src && dlg?.open) dlg?.close();
});
</script>

<Dialog heading={(video ? ouvert?.label : images[index]?.label) ?? `Aperçu ${video ? 'de la vidéo' : 'de l’image'}`} width="media"
  bind:element={dlg}
  onclose={() => {src = null; ended=false}}
  aria-labelledby="viewerTitle"
>
  <div class="grid gap-4">
    {#if src}
      {#if video}
        <!-- La personne vient d’ouvrir cette vidéo pour la voir et l’entendre : elle démarre avec le son. -->
        <!-- svelte-ignore a11y_media_has_caption, a11y_autoplay -->
        <video {src} controls autoplay onended={e=>{duration=e.currentTarget.duration;ended=true}} onplay={()=>ended=false} class="mx-auto max-h-[75vh] rounded-md"></video>
        <p role="status" class="text-center text-sm text-fg-muted">{#if ended}Fin de la vidéo · {duration.toLocaleString('fr-FR',{maximumFractionDigits:2})} s{/if}</p>
      {:else}
        {#if index>=0 && images.length>1}<div class="flex flex-wrap items-center justify-center gap-2">
<Button size="sm" disabled={!index} onclick={()=>move(-1)}>Précédente</Button>
<span role="status">{index+1}/{images.length}</span>
<Button size="sm" disabled={index===images.length-1} onclick={()=>move(1)}>Suivante</Button></div>{/if}
        <img src={index>=0?production.urls[images[index].out]:src} alt={images[index]?.label??'Aperçu'} class="mx-auto max-h-[75vh] rounded-md" />
      {/if}
    {/if}
  </div>
</Dialog>
