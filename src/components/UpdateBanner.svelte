<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import { tick } from 'svelte';
import { annonceMiseAJour, miseAJour } from '@/lib/miseAJour.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Bandeau en tête de page quand une nouvelle version attend : il mène à la carte Version des Réglages.
// `message` ne sert qu'au Kit UI ; dans le Studio, l'état de la mise à jour le donne.
let { message }: { message?: string } = $props();
const texte = $derived(message ?? annonceMiseAJour(miseAJour.etat));
async function ouvrir() {
  window.dispatchEvent(new CustomEvent('studio:nav', { detail: 'settings' }));
  await tick();
  document.getElementById('version')?.scrollIntoView({ block: 'start' });
}
</script>

{#if texte}
  <Notice tone="info">
    <p>{texte}</p>
    {#snippet aside()}
      <Button size="sm" onclick={ouvrir}>Voir la mise à jour<ArrowRight size={16} aria-hidden="true" /></Button>
    {/snippet}
  </Notice>
{/if}
