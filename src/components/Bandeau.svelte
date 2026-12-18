<script lang="ts">
import type { Snippet } from 'svelte';
import ARegler from './ARegler.svelte';
import FilmSteps from './FilmSteps.svelte';

// Bandeau du haut : le titre, l’activité et les étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  step,
  reached,
  counts,
  onreview,
  height = $bindable(0),
  actions,
  navigation,
  aRegler = 0,
  onaregler,
}: {
  /** Sans navigation (ouverture, échec) : le bandeau porte lui-même le titre. */
  title?: string;
  step?: number;
  counts?: Record<number, string>;
  reached?: number;
  onreview: (index: number) => void;
  height?: number;
  actions?: Snippet;
  navigation?: Snippet;
  /** Tâches du film ouvert qui attendent un geste : le badge reste visible à toutes les étapes. */
  aRegler?: number;
  onaregler?: () => void;
} = $props();

$effect(() => {
  document.documentElement.style.scrollPaddingTop = `${height + 16}px`;
  return () => document.documentElement.style.removeProperty('scroll-padding-top');
});
</script>

<header bind:offsetHeight={height} class="@container sticky top-0 z-30 border-b border-border-subtle bg-app px-5 pt-2 pb-2">
  <!-- Fenêtre large : une seule ligne. Sinon les étapes passent sous la navigation. -->
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    {@render navigation?.()}
    {#if title}<h1 {title} tabindex="-1" class="min-w-24 flex-1 truncate text-base font-semibold text-fg">{title}</h1>{/if}
    {#if step !== undefined}
      <div class="order-last min-w-0 basis-full @min-[1360px]:order-none @min-[1360px]:basis-auto">
        <FilmSteps current={step} {reached} {counts} {onreview} />
      </div>
    {/if}
    {#if onaregler}<ARegler count={aRegler} onopen={onaregler} />{/if}
    {@render actions?.()}
  </div>
</header>
