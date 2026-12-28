<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { stepOf, stepPath } from '@/lib/filmSteps';
import type { Job } from '@/lib/production.svelte';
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
</script>

<StepHead path={stepPath(stepOf('Planches'))} title={chars.length ? 'Tes planches sont prêtes' : 'Tes personnages'}
  sub={chars.length ? 'Refais une planche ou reprends une ancienne prise.' : undefined}>
  <Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />Reprendre la production</Button>
</StepHead>
<SheetList {chars} reuse={false} {late} {onview} />
{#if !chars.length}<p>Ce film réutilise des références sans planche à créer.</p>{/if}
