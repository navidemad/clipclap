<script lang="ts">
import type { Snippet } from 'svelte';
import FilmSteps from './FilmSteps.svelte';

// Bandeau du haut : le titre, l’activité et les étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  step,
  onreview,
  height = $bindable(0),
  actions,
}: { title: string; step?: number; onreview: (index: number) => void; height?: number; actions?: Snippet } = $props();

$effect(() => {
  document.documentElement.style.scrollPaddingTop = `${height + 16}px`;
  return () => document.documentElement.style.removeProperty('scroll-padding-top');
});
</script>

<header bind:offsetHeight={height} class="sticky top-0 z-30 bg-app px-10 pt-6 {step === undefined ? 'border-b border-border-subtle pb-5' : ''}">
  <div class="mx-auto grid max-w-[1180px] gap-4">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 {title} tabindex="-1" class="min-w-0 grow text-2xl font-semibold tracking-tight text-fg [overflow-wrap:anywhere]">{title}</h1>
      {@render actions?.()}
    </div>
    {#if step !== undefined}<FilmSteps current={step} {onreview} />{/if}
  </div>
</header>
