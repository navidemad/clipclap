<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { production } from '@/lib/production.svelte';
import { lesImages } from '@/lib/visuels';
import Button from '../ui/Button.svelte';
import BarreEtape from './BarreEtape.svelte';

// La décision de l’étape Images.
// Dans « Par scène », la revue s’ouvre d’abord : on ne valide pas des images qu’on n’a pas sous les yeux.
let { galerie }: { galerie: boolean } = $props();
const action = $derived(`Valider ${lesImages(production.jobs.filter((j) => j.kind === 'image')) || 'les références'}`);
</script>

<BarreEtape nom="Valider les images" texte={production.running ? 'Attends la fin de la production pour valider.' : 'Tout te plaît ? Valider ne lance aucune vidéo.'}>
  {#if galerie}
    <Button id="nextStep" variant="primary" disabled={production.running} onclick={() => production.approveImages()}><Check size={16} aria-hidden="true" />{action}</Button>
  {:else}
    <Button id="nextStep" variant="primary" aria-haspopup="dialog" disabled={production.running} onclick={() => document.querySelector<HTMLDialogElement>('#imageReview')?.showModal()}><Check size={16} aria-hidden="true" />Valider les images</Button>
  {/if}
</BarreEtape>
