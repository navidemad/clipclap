<script lang="ts">
import { production } from '@/lib/production.svelte';
import { validCover } from '@/lib/thumbnail';
import { watchOverlay } from '@/lib/thumbnailRender';

// Avant la miniature, un exemple : le titre du film posé sur sa première image. Aucune génération.
const fond = $derived(production.jobs.find((j) => j.group === 'scene' && j.kind === 'image' && production.urls[j.out]));
// Le dessin du titre prend une demi-seconde : `dejaDessine` reprend celui de la vignette dans le grand aperçu.
let { titre = $bindable(''), dejaDessine = false }: { titre?: string; dejaDessine?: boolean } = $props();
$effect(() => {
  if (dejaDessine) return;
  const reglages = production.thumbnail;
  if (!reglages || !validCover(reglages)) return;
  return watchOverlay($state.snapshot(reglages), (url) => (titre = url));
});
</script>

<span class="relative block size-full">
  <img src={fond ? production.urls[fond.out] : '/affiche.svg'} alt="" class="size-full object-cover opacity-60" />
  {#if titre}<img src={titre} alt="" class="absolute inset-0 size-full object-cover" />{/if}
</span>
