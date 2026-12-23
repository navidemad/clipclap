<script lang="ts">
import History from '@lucide/svelte/icons/history';
import type { Ligne } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';

// Une vidéo sortie du relevé n'est plus mesurée : sans cette date, ses chiffres passeraient pour ceux d'aujourd'hui.
let { ligne, toujours = false }: { ligne: Pick<Ligne, 'video' | 'releve'>; toujours?: boolean } = $props();
const date = $derived(
  new Date(ligne.releve).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
);
</script>

{#if toujours || radar.estSortie.has(ligne.video)}
  <span class="inline-flex w-fit items-center gap-1 rounded-full border border-border-strong px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-fg-muted" title="Le Radar ne suit que les dernières vidéos de chaque chaîne. Les chiffres datent de ce relevé."><History size={12} aria-hidden="true" />Mesurée jusqu’au {date}</span>
{/if}
