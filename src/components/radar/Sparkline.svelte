<script lang="ts">
import { courbe, nombre, type Point } from '@/lib/radar';

// Les vues au fil des relevés, sans axe : la forme dit si la vidéo décolle, la phrase dit les chiffres.
let { points, largeur = 96, hauteur = 28 }: { points: Point[]; largeur?: number; hauteur?: number } = $props();
const trace = $derived(courbe(points, largeur, hauteur));
const resume = $derived(
  points.length >= 2 ? `Vues : de ${nombre(points[0][1])} à ${nombre(points[points.length - 1][1])} sur ${points.length} relevés` : '',
);
</script>

{#if trace}
  <svg width={largeur} height={hauteur} viewBox="0 0 {largeur} {hauteur}" role="img" aria-label={resume} class="text-link">
    <polyline points={trace} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
  </svg>
{:else}
  <span class="text-xs text-fg-muted">Un seul relevé</span>
{/if}
