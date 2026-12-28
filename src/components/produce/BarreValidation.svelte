<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { onDestroy } from 'svelte';
import { production } from '@/lib/production.svelte';
import { lesImages } from '@/lib/visuels';
import Button from '../ui/Button.svelte';

// La décision de l’étape Images, collée au-dessus de la file de production : on regarde, puis on valide sans remonter.
// Dans « Par scène », la revue s’ouvre d’abord : on ne valide pas des images qu’on n’a pas sous les yeux.
let { galerie }: { galerie: boolean } = $props();
const action = $derived(`Valider ${lesImages(production.jobs.filter((j) => j.kind === 'image')) || 'les références'}`);
let hauteur = $state(0);
// Un bouton au focus s’arrête au-dessus de cette barre, comme au-dessus de la frise du montage (`FriseTemps`).
$effect(() => document.documentElement.style.setProperty('--frise', `${hauteur}px`));
onDestroy(() => document.documentElement.style.removeProperty('--frise'));
</script>

<!-- Sous un contenu court, l’espace libre passe avant la barre : elle reste en bas de la fenêtre. -->
<div class="grow"></div>
<section aria-label="Valider les images" bind:offsetHeight={hauteur}
  class="sticky bottom-(--file) z-10 -mx-page -mb-cartes flex items-center justify-end gap-cartes border-t border-border-strong bg-app px-page py-3">
  <p class="text-sm text-fg-muted">{production.running ? 'Attends la fin de la production pour valider.' : 'Tout te plaît ? Valider ne lance aucune vidéo.'}</p>
  {#if galerie}
    <Button id="nextStep" variant="primary" disabled={production.running} onclick={() => production.approveImages()}><Check size={16} aria-hidden="true" />{action}</Button>
  {:else}
    <Button id="nextStep" variant="primary" aria-haspopup="dialog" disabled={production.running} onclick={() => document.querySelector<HTMLDialogElement>('#imageReview')?.showModal()}><Check size={16} aria-hidden="true" />Valider les images</Button>
  {/if}
</section>
