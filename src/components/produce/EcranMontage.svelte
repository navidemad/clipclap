<script lang="ts">
import type { ComponentProps } from 'svelte';
import type { clipReview } from '@/lib/clipReview.svelte';
import { stepOf } from '@/lib/filmSteps';
import type { EtatMontage } from '@/lib/platform/montage';
import ConfirmationMagi from '../ConfirmationMagi.svelte';
import MontageView from '../MontageView.svelte';
import Verifications from '../Verifications.svelte';
import ExportFilm from './ExportFilm.svelte';
import PublicationFilm from './PublicationFilm.svelte';

// Les trois onglets partagent la scène choisie. Le contrôle continue quand on quitte le montage.
let {
  id,
  onglet,
  rendu,
  shots,
  review,
  selected = $bindable(),
  aRevoir,
  onstep,
  onscene,
  onretry,
  onrevoir,
  onminiature,
}: {
  id: string;
  onglet: number;
  rendu?: EtatMontage;
  shots: ComponentProps<typeof MontageView>['shots'];
  review: ReturnType<typeof clipReview>;
  selected: number;
  aRevoir?: number;
  onstep: (index: number) => void;
  onscene: (n: number) => void;
  onretry?: (n: number) => void;
  onrevoir: (n: number) => void;
  onminiature: () => void;
} = $props();

const montage = stepOf('Montage');
const publication = stepOf('Publication sur TikTok');
const onexport = () => onstep(stepOf('Export'));
</script>

{#if onglet === montage}
  <MontageView {onexport} {shots} bind:selected verification={review.verification} {aRevoir}>
    {#snippet verifier(onmoment)}
      {#key id}<Verifications {...review} {onretry} {onscene} {onmoment} onouvrir={(n) => (selected = n)} scene={aRevoir} affichee={selected} />{/key}
      <!-- Le montage n’a pas d’en-tête d’étape. Le prix d’une vidéo à refaire se confirme ici. -->
      <ConfirmationMagi />
    {/snippet}
  </MontageView>
{:else if onglet === publication && rendu?.film}
  {#key id}<PublicationFilm {rendu} clips={review.clips} verification={review.verification} onrevoir={onrevoir} {onexport} {onminiature} />{/key}
{:else}
  {#key id}
    <ExportFilm {rendu} clips={review.clips} verification={review.verification} bind:selected
      onmontage={()=>onstep(montage)} onscene={onrevoir} onpublier={()=>onstep(publication)} />
  {/key}
{/if}
