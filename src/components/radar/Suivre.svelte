<script lang="ts">
import Star from '@lucide/svelte/icons/star';
import { radar } from '@/lib/radarEtat.svelte';
import Button from '../ui/Button.svelte';

// Garder une vidéo sous les yeux d'un relevé à l'autre, sur cet ordinateur seulement. L'état passe par aria-pressed.
let { video }: { video: string } = $props();
const suivie = $derived(radar.suivies.has(video));
</script>

<Button size="sm" variant="ghost" aria-pressed={suivie} title={suivie ? 'Clique pour ne plus la suivre' : 'Retrouve-la dans « Suivies »'} onclick={() => radar.suivre(video)}>
  <Star size={16} aria-hidden="true" fill={suivie ? 'currentColor' : 'none'} />Suivre
</Button>
