<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import type { Snippet } from 'svelte';
import { avancee, deplacementMolette } from '@/lib/bande';
import { repereBande } from '@/lib/visuels';
import Button from './ui/Button.svelte';

// De grandes images sur une seule ligne : la molette, les flèches du clavier et les deux boutons la font défiler.
// Le repère dit lesquelles sont à l’écran : sans lui, on validait des images jamais vues.
let {
  label,
  precision = '',
  entete,
  children,
}: { label: string /** Suite du repère : « miniature comprise ». */; precision?: string; entete: Snippet; children: Snippet } = $props();
const id = $props.id();
let bande = $state<HTMLElement>();
let rangee = $state<HTMLElement>();
let place = $state(0);
let visible = $state(0);
let contenu = $state(0);
const debut = $derived(place <= 1);
const fin = $derived(place + visible >= contenu - 1);
const suite = $derived(precision && `, ${precision}`);
const nombre = $derived(contenu ? (rangee?.childElementCount ?? 0) : 0);
const repere = $derived.by(() => {
  if (!rangee || contenu <= visible + 1) return '';
  const images = [...rangee.children] as HTMLElement[];
  const origine = images[0].offsetLeft;
  const bords = images.map((el) => ({ debut: el.offsetLeft - origine, fin: el.offsetLeft - origine + el.offsetWidth }));
  return repereBande(place, visible, bords) + suite;
});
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
    <div class="flex items-center gap-controle">
      <!-- Le plus long repère garde sa place : les boutons ne bougent pas pendant le défilement. -->
      <div class="grid text-right text-sm text-fg-muted tabular-nums *:col-start-1 *:row-start-1">
        <p {id}>{repere}</p>
        <span class="invisible" aria-hidden="true">Images {nombre} à {nombre} sur {nombre}{suite}</span>
      </div>
      <Button size="sm" disabled={debut} title={debut ? 'Début des images' : undefined} onclick={() => avancer(-1)}><ChevronLeft size={16} aria-hidden="true" />Précédentes</Button>
      <Button size="sm" disabled={fin} title={fin ? 'Fin des images' : undefined} onclick={() => avancer(1)}>Suivantes<ChevronRight size={16} aria-hidden="true" /></Button>
    </div>
  {/if}
</div>
<!-- Le clavier fait défiler la bande avant de choisir une image. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={bande} bind:clientWidth={visible} {@attach molette} onscroll={() => (place = bande?.scrollLeft ?? 0)}
  class="-mx-1 overflow-x-auto p-1 pb-3" role="group" tabindex="0" aria-label={label} aria-describedby={repere ? id : undefined}>
  <div bind:this={rangee} bind:offsetWidth={contenu} class="flex w-max items-start gap-bloc">{@render children()}</div>
</div>
