<script lang="ts">
import Upload from '@lucide/svelte/icons/upload';
import Button from './ui/Button.svelte';

let { onfile, busy }: { onfile: (file: File) => void; busy?: string } = $props();
let picker: HTMLInputElement;
let over = $state(false);
function drop(event: DragEvent) {
  event.preventDefault();
  over = false;
  const file = event.dataTransfer?.files[0];
  if (!busy && file && /^video\//.test(file.type)) onfile(file);
}
</script>

<div role="group" aria-label="Importer une vidéo locale" class="grid min-h-40 place-content-center justify-items-center gap-3 rounded-card border-2 border-dashed bg-input px-3 py-5 text-center hover:border-accent/60 {over ? 'border-accent' : 'border-border-strong'}"
  ondragover={(e) => {
    e.preventDefault();
    over = !busy && Array.from(e.dataTransfer?.items ?? []).some(item => item.type.startsWith('video/'));
  }}
  ondragleave={() => over = false} ondrop={drop}>
  <p class="font-medium">Dépose ton MP4 ici</p>
  <input hidden type="file" accept="video/*" bind:this={picker} disabled={!!busy}
    onchange={() => {
      const file = picker.files?.[0];
      picker.value = '';
      if (file) onfile(file);
    }} />
  <Button variant="secondary" disabled={!!busy} title={busy} onclick={() => picker.click()}>
    <Upload size={16} aria-hidden="true" /> Choisir un MP4
  </Button>
</div>
