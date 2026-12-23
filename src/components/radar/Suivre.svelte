<script lang="ts">
import Star from '@lucide/svelte/icons/star';
import type { Ligne } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import Button from '../ui/Button.svelte';

// Garder une vidéo sous les yeux d'un relevé à l'autre, sur cet ordinateur seulement. L'état passe par aria-pressed.
// `seule` : l'étoile sans le mot, là où la place manque.
let { ligne, seule = false }: { ligne: Pick<Ligne, 'video' | 'auteur'>; seule?: boolean } = $props();
const suivie = $derived(radar.suivies.has(ligne.video));
</script>

<Button size="sm" variant="ghost" aria-pressed={suivie} aria-label="Suivre, @{ligne.auteur}" title={suivie ? 'Clique pour ne plus la suivre' : 'Suivre : retrouve-la dans « Suivies »'} onclick={() => radar.suivre(ligne.video)}>
  <Star size={16} aria-hidden="true" fill={suivie ? 'currentColor' : 'none'} />{seule ? '' : 'Suivre'}
</Button>
