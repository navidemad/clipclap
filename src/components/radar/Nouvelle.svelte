<script lang="ts">
import { radar } from '@/lib/radarEtat.svelte';

// Une vidéo reçue depuis ta visite précédente : le mot porte le sens, la couleur ne fait que le souligner.
let { video, toujours = false }: { video: string; toujours?: boolean } = $props();
</script>

{#if toujours || radar.nouvelles.has(video)}
  <span class="inline-flex w-fit items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-info"><span aria-hidden="true">+</span>Nouvelle</span>
{/if}
