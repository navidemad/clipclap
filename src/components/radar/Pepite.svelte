<script lang="ts">
import Gem from '@lucide/svelte/icons/gem';
import { radar } from '@/lib/radarEtat.svelte';

// Une vidéo qui dépasse nettement l'habitude de sa chaîne : l'icône et le mot portent le sens (DESIGN.md, « Pépite du Radar »).
let { video, toujours = false }: { video: string; toujours?: boolean } = $props();
const pepite = $derived(radar.pepites.find((p) => p.ligne.video === video));
</script>

{#if toujours || pepite}
  <span class="inline-flex w-fit items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-success" title={pepite?.preuves.map((p) => p.texte).join('\n')}><Gem size={12} aria-hidden="true" />Pépite</span>
{/if}
