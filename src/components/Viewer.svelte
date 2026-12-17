<script lang="ts">
import Dialog from './ui/Dialog.svelte';

let { src = $bindable<string | null>(null), video = false }: { src: string | null; video?: boolean } = $props();
let ended = $state(false);
let dlg = $state<HTMLDialogElement>();
$effect(() => {
  if (src && !dlg?.open) dlg?.showModal();
  if (!src && dlg?.open) dlg?.close();
});
</script>

<Dialog heading="Aperçu {video?'de la vidéo':'de l’image'}" width="media"
  bind:element={dlg}
  onclose={() => {src = null; ended=false}}
  aria-labelledby="viewerTitle"
>
  <div class="grid gap-4">
    {#if src}
      {#if video}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video {src} controls autoplay onended={()=>ended=true} onplay={()=>ended=false} class="mx-auto max-h-[75vh] rounded-md"></video>
        <p role="status" class="text-center text-sm text-fg-muted">{ended?"Fin de la vidéo":""}</p>
      {:else}
        <img {src} alt="Aperçu" class="mx-auto max-h-[75vh] rounded-md" />
      {/if}
    {/if}
  </div>
</Dialog>
