<script lang="ts">
import { type Cover, validCover } from '@/lib/thumbnail';
import { watchOverlay } from '@/lib/thumbnailRender';

// Une version de la miniature : l’image seule quand ChatGPT a dessiné le titre, ou l’image sous un titre posé par ClipClap.
let {
  fond,
  titre,
  alt = '',
  grand = false,
  onerreur,
}: { fond?: string; titre?: Cover; alt?: string; grand?: boolean; onerreur?: (texte: string) => void } = $props();
let calque = $state('');
const lisible = $derived(!!titre && validCover(titre));
$effect(() => {
  if (!titre || !lisible) return;
  return watchOverlay(
    $state.snapshot(titre) as Cover,
    (url, echec) => {
      calque = url;
      onerreur?.(echec);
    },
    grand ? 1 : 0.25,
  );
});
</script>

<span class="relative block size-full overflow-hidden bg-sunk">
  <img src={fond || '/affiche.svg'} {alt} class="size-full object-cover" />
  {#if lisible && calque}<img src={calque} alt={grand ? titre?.title : ''} class="absolute inset-0 size-full object-cover" />{/if}
</span>
