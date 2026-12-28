<script lang="ts">
import Play from '@lucide/svelte/icons/play';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import DernierMP4 from './DernierMP4.svelte';

// Ce qui a interrompu le montage, ou la copie des fichiers du film.
// `onview` : hors de l’export, la carte du dernier MP4 propose de le regarder. À l’export, il se lit déjà à gauche.
let { rendu, d3, onview }: { rendu?: EtatMontage; d3: boolean; onview?: (src: string, video: boolean) => void } = $props();
</script>

{#if rendu?.erreur}<Notice tone="danger">{rendu.erreur} Tu peux relancer le montage.</Notice>{/if}
{#if rendu?.film && onview}
  {const film = $derived(rendu.film)}
  <section aria-label="Dernier montage" class={card}>
    <DernierMP4 {film} projet={rendu.projet}>
      <Button onclick={() => onview('/films/' + film.jeton, true)}><Play size={16} aria-hidden="true" />Regarder le film</Button>
    </DernierMP4>
  </section>
{/if}
{#if production.montageError && d3}
  <Notice tone="danger" title="Copie interrompue">
    <p>{production.montageError}</p>
    <p>Une fois le problème réglé, relance « Copier les images et vidéos ».</p>
  </Notice>
{/if}
