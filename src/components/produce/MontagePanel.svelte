<script lang="ts">
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import DernierMP4 from './DernierMP4.svelte';

// Ce qui a interrompu le montage. La voie manuelle attend en bas de l’export (`MontageManuel`).
// `onview` : hors de l’export, la carte du dernier MP4 propose de le regarder. À l’export, il se lit déjà à gauche.
let { rendu, d3, onview }: { rendu?: EtatMontage; d3: boolean; onview?: (src: string, video: boolean) => void } = $props();
</script>

{#if rendu?.erreur}<Notice tone="danger">{rendu.erreur} Tu peux relancer le montage ou préparer les fichiers pour le faire à la main.</Notice>{/if}
{#if rendu?.film && onview}
  {const film = $derived(rendu.film)}
  <section aria-label="Dernier montage" class={card}>
    <DernierMP4 {film} projet={rendu.projet}>
      <Button onclick={() => onview('/films/' + film.jeton, true)}>Regarder le film</Button>
    </DernierMP4>
  </section>
{/if}
{#if production.montageError && d3}
  <Notice tone="danger" title="Préparation interrompue">
    <p>{production.montageError}</p>
    <p>Une fois le problème réglé, relance « Exporter les fichiers pour un montage manuel ».</p>
  </Notice>
{/if}
