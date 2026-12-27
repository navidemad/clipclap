<script lang="ts">
import { radar } from '@/lib/radarEtat.svelte';
import { pastille } from '../ui';

// Une vidéo reçue depuis ta visite précédente : le mot porte le sens, la couleur ne fait que le souligner.
let { video, toujours = false }: { video: string; toujours?: boolean } = $props();
</script>

{#if toujours || radar.nouvelles.has(video)}
  <span class="{pastille} bg-info-soft text-info"><span aria-hidden="true">+</span>Nouvelle</span>
{/if}
