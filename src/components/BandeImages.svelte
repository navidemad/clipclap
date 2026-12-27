<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import type { Snippet } from 'svelte';
import { avancee, deplacementMolette } from '@/lib/bande';
import Button from './ui/Button.svelte';

// De grandes images sur une seule ligne : la molette, les flèches du clavier et les deux boutons la font défiler.
let { label, entete, children }: { label: string; entete: Snippet; children: Snippet } = $props();
let bande = $state<HTMLElement>();
let place = $state(0);
let visible = $state(0);
let contenu = $state(0);
const debut = $derived(place <= 1);
const fin = $derived(place + visible >= contenu - 1);
function avancer(sens: -1 | 1) {
  bande?.scrollTo({
    left: avancee(place, visible, sens),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}
// Écouteur posé à la main : celui de Svelte est passif et laisserait la page défiler en même temps que la bande.
function molette(noeud: HTMLElement) {
  const suivre = (e: WheelEvent) => {
    const pas = deplacementMolette(e, noeud);
    if (!pas) return;
    e.preventDefault();
    noeud.scrollLeft += pas;
  };
  noeud.addEventListener('wheel', suivre, { passive: false });
  return () => noeud.removeEventListener('wheel', suivre);
}
</script>

<div class="flex flex-wrap items-center justify-between gap-controle">
  {@render entete()}
  {#if contenu > visible + 1}
    <div class="flex gap-controle">
      <Button size="sm" disabled={debut} title={debut ? 'Début des images' : undefined} onclick={() => avancer(-1)}><ChevronLeft size={16} aria-hidden="true" />Précédentes</Button>
      <Button size="sm" disabled={fin} title={fin ? 'Fin des images' : undefined} onclick={() => avancer(1)}>Suivantes<ChevronRight size={16} aria-hidden="true" /></Button>
    </div>
  {/if}
</div>
<!-- Le clavier fait défiler la bande avant de choisir une image. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={bande} bind:clientWidth={visible} {@attach molette} onscroll={() => (place = bande?.scrollLeft ?? 0)}
  class="-mx-1 overflow-x-auto p-1 pb-3" role="group" tabindex="0" aria-label={label}>
  <div bind:offsetWidth={contenu} class="flex w-max items-start gap-bloc">{@render children()}</div>
</div>
