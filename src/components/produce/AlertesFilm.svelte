<script lang="ts">
import type { ComponentProps } from 'svelte';
import { qualitySummary } from '@/lib/quality';
import QualityReview from '../QualityReview.svelte';
import { card } from '../ui';

// Étape Animation : on y vient générer les vidéos. Le contrôle qualité n’y paraît que si une vidéo reçue est signalée.
let revue: Omit<ComponentProps<typeof QualityReview>, 'lignes'> = $props();
// Valider la dernière alerte dans le dialogue ne doit pas le fermer : une fois paru, l’encart reste jusqu’à la sortie de l’étape.
let paru = $state(false);
$effect(() => {
  if (qualitySummary(revue.clips).flagged) paru = true;
});
</script>

{#if paru}
  <section class="{card} col-start-1 min-w-0" aria-label="Vidéos signalées"><QualityReview {...revue} /></section>
{/if}
