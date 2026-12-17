<script lang="ts">
import type { Snippet } from 'svelte';
import FilmSteps from './FilmSteps.svelte';

// Bandeau du haut : le titre, l’activité et les étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  step,
  reached,
  onreview,
  height = $bindable(0),
  actions,
  navigation,
}: {
  title: string;
  step?: number;
  reached?: number;
  onreview: (index: number) => void;
  height?: number;
  actions?: Snippet;
  navigation?: Snippet;
} = $props();

$effect(() => {
  document.documentElement.style.scrollPaddingTop = `${height + 16}px`;
  return () => document.documentElement.style.removeProperty('scroll-padding-top');
});
</script>

<header bind:offsetHeight={height} class="sticky top-0 z-30 bg-app px-10 pt-3 {step === undefined ? 'border-b border-border-subtle pb-3' : ''}">
  <div class="mx-auto grid max-w-[1180px] gap-2">
    <div class="flex items-center gap-3">
      {@render navigation?.()}
      <h1 {title} tabindex="-1" class="min-w-0 flex-1 text-2xl font-semibold tracking-tight text-fg [overflow-wrap:anywhere]">{title}</h1>
      {@render actions?.()}
    </div>
    {#if step !== undefined}<FilmSteps current={step} {reached} {onreview} />{/if}
  </div>
</header>
