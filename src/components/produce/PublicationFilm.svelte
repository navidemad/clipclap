<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import type { EtatMontage } from '@/lib/platform/montage';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import Deliverables from './Deliverables.svelte';
import MontagePanel from './MontagePanel.svelte';
import PublierTikTok from './PublierTikTok.svelte';

// Troisième onglet du montage, ouvert dès qu’un MP4 existe : le texte, la musique, l’envoi au téléphone et les fichiers.
// Le film se regarde dans Export.
let { rendu, outLabel, onexport, onminiature }: { rendu: EtatMontage; outLabel: string; onexport: () => void; onminiature: () => void } =
  $props();
const etape = stepOf('Publication sur TikTok');
</script>

<section class="grid min-w-0 grid-cols-1 gap-cartes" aria-label="Publication du film">
  <StepHead path={stepPath(etape)} title={stepTitles[etape]} sub="Prépare le texte et la musique, puis envoie le film vers ton téléphone. ClipClap ne publie rien à ta place.">
    <Button onclick={onexport}><Clapperboard size={16} aria-hidden="true" />Revoir le film</Button>
  </StepHead>
  <MontagePanel {rendu} d3 />
  <PublierTikTok {onminiature}><Deliverables filmReady={!!rendu.film} {outLabel} montage /></PublierTikTok>
</section>
