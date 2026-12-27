<script lang="ts">
import { etiquetteLangue, type Ligne } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { ampleur } from '@/lib/radarLecture';
import { scenesLongues } from '@/lib/settings.svelte';
import { hint } from '../ui';

// D'où vient la vidéo et ce qu'elle demande à refaire, sur une ligne commune à toutes les cartes.
let { ligne }: { ligne: Pick<Ligne, 'video' | 'auteur' | 'duree'> } = $props();
// Une chaîne retirée du suivi peut ne plus avoir de langue connue : la ligne ne commence pas par un point.
const texte = $derived(
  [etiquetteLangue(radar.profiles[ligne.auteur]), `@${ligne.auteur}`, ampleur(ligne, radar.lectures[ligne.video], scenesLongues())]
    .filter(Boolean)
    .join(' · '),
);
</script>

<p class="{hint} tabular-nums">{texte}</p>
