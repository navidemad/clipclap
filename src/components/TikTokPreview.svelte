<script lang="ts">
/* Aperçu TikTok : le film scène après scène dans un écran de téléphone, avec les sous-titres du montage.
   Une scène sans vidéo montre son image de départ pendant sa durée, une scène sans rien son storyboard : on juge le
   rythme avant la fin. La miniature se juge dans son studio, où elle se règle aussi. */

import { production } from '@/lib/production.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// onscene : quitter l'aperçu pour travailler sur la scène qu'on regarde
let { open = $bindable(false), onthumbnail, onscene }: { open: boolean; onthumbnail: () => void; onscene?: (n: number) => void } = $props();
let dlg = $state<HTMLDialogElement>();
let safe = $state(false);
let selected = $state<number>();
$effect(() => {
  if (open && dlg && !dlg.open) dlg?.showModal();
  if (!open && dlg?.open) dlg?.close();
});
function quitter(action?: () => void) {
  open = false;
  action?.();
}
</script>

<Dialog heading="Aperçu TikTok" width="gallery" bind:element={dlg} onclose={() => quitter()} aria-labelledby="tTik">
  <div class="grid grid-cols-1 gap-cartes">
    {#if !production.pkg}
      <p class="text-fg-muted">Importe ou génère d'abord un scénario.</p>
    {:else}
      <Button size="sm" class="justify-self-start" onclick={() => quitter(onthumbnail)}>Voir la miniature</Button>
      {#if open}<FilmPlayer bind:safe bind:selected onscene={onscene ? (n) => quitter(() => onscene?.(n)) : undefined} />{/if}
    {/if}
  </div>
</Dialog>
