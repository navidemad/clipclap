<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { libelleRetour, stepOf, stepPath } from '@/lib/filmSteps';
import { type Job, production } from '@/lib/production.svelte';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import SheetList from './SheetList.svelte';

// Relire les planches pendant que la production continue ailleurs. Avant qu’elles soient prêtes, `ProduceView` les guide.
let {
  chars,
  late,
  onview,
  onretour,
}: { chars: Job[]; late: boolean; onview: (src: string, video: boolean) => void; onretour: () => void } = $props();
// Une promesse seulement si le bouton « Prises » existe sous une planche.
const prises = $derived(chars.some((j) => production.takesFor(j.out).length));
// Cet écran ne s’ouvre que pendant l’étape Images : c’est là que l’on retourne.
const retour = $derived(libelleRetour(stepOf('Images'), production.imagesReady && !production.state.imagesApproved));
</script>

<StepHead path={stepPath(stepOf('Planches'))} title={chars.length ? 'Tes planches sont prêtes' : 'Tes personnages'}
  sub={chars.length ? (prises ? 'Refais une planche ou reprends une ancienne prise.' : 'Refais une planche si elle ne te plaît pas.') : undefined}>
  <Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>
</StepHead>
<SheetList {chars} reuse={false} {late} {onview} />
{#if !chars.length}<p>Ce film réutilise des références sans planche à créer.</p>{/if}
