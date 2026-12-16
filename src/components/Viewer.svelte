<script lang="ts">
import Button from './ui/Button.svelte';

let { src = $bindable<string | null>(null), video = false }: { src: string | null; video?: boolean } = $props();
let dlg: HTMLDialogElement;
$effect(() => {
  if (src && !dlg.open) dlg.showModal();
  if (!src && dlg.open) dlg.close();
});
</script>

<dialog
  bind:this={dlg}
  onclose={() => (src = null)}
  aria-label="Aperçu"
  class="m-auto w-full max-w-[min(520px,calc(100%-32px))] rounded-2xl bg-raised p-0 text-fg shadow-2xl backdrop:bg-black/60"
>
  <div class="grid gap-4 p-5">
    {#if src}
      {#if video}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video {src} controls autoplay class="mx-auto max-h-[75vh] rounded-md"></video>
      {:else}
        <img {src} alt="Aperçu" class="mx-auto max-h-[75vh] rounded-md" />
      {/if}
    {/if}
    <Button onclick={() => (src = null)}>Fermer</Button>
  </div>
</dialog>
