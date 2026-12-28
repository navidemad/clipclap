<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import { libelleRetour, stepOf, stepPath } from '@/lib/filmSteps';
import { type Job, production } from '@/lib/production.svelte';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import BarreEtape from './BarreEtape.svelte';
import SheetList from './SheetList.svelte';

// Regarder les planches prêtes, puis passer aux images, ou y revenir pendant que la production continue ailleurs.
// Avant qu’elles soient prêtes, `ProduceView` les guide.
let {
  chars,
  late,
  suivante,
  onview,
  onretour,
}: {
  chars: Job[];
  late: boolean;
  /** Aucune image n’est commencée : la barre du bas ouvre l’étape suivante. */
  suivante: boolean;
  onview: (src: string, video: boolean) => void;
  onretour: () => void;
} = $props();
// Une promesse seulement si le bouton « Prises » existe sous une planche.
const prises = $derived(chars.some((j) => production.takesFor(j.out).length));
// Cet écran ne s’ouvre que pendant l’étape Images : c’est là que l’on retourne.
const retour = $derived(libelleRetour(stepOf('Images'), production.imagesReady && !production.state.imagesApproved));
</script>

<StepHead path={stepPath(stepOf('Planches'))} title={chars.length ? 'Tes planches sont prêtes' : 'Tes personnages'}
  sub={chars.length ? (prises ? 'Refais une planche ou reprends une ancienne prise.' : 'Refais une planche si elle ne te plaît pas.') : undefined}>
  {#if !suivante}<Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>{/if}
</StepHead>
{#if production.operationError}
  <Notice tone="danger">{production.operationError}
    {#snippet aside()}<Button size="sm" onclick={() => (production.operationError = '')}>Fermer</Button>{/snippet}
  </Notice>
{/if}
<SheetList {chars} reuse={false} {late} {onview} />
{#if !chars.length}<p>Ce film réutilise des références sans planche à créer.</p>{/if}
{#if suivante}
  <BarreEtape nom="Passer aux images" texte="Tes planches te plaisent ? Rien n’est généré tant que tu ne le demandes pas.">
    <!-- Une planche à récupérer porte déjà l’action principale, dans la file. -->
    <Button id="nextStep" variant={late ? 'secondary' : 'primary'} onclick={onretour}>Passer aux images<ArrowRight size={16} aria-hidden="true" /></Button>
  </BarreEtape>
{/if}
