<script lang="ts">
import { etiquetteLangue, type Ligne } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { ampleur } from '@/lib/radarLecture';
import { hint } from '../ui';

// D'où vient la vidéo et ce qu'elle demande à refaire, sur une ligne commune à toutes les cartes.
let { ligne }: { ligne: Pick<Ligne, 'auteur' | 'duree' | 'legende'> } = $props();
const taille = $derived(ampleur(ligne));
</script>

<p class="{hint} tabular-nums">{etiquetteLangue(radar.profiles[ligne.auteur])} · @{ligne.auteur}{taille ? ` · ${taille}` : ''}</p>
