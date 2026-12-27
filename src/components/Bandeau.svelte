<script lang="ts">
import ARegler from './ARegler.svelte';
import FilmSteps from './FilmSteps.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';

// Bandeau du haut : le titre, l’activité et les étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  step,
  reached,
  counts,
  onreview,
  height = $bindable(0),
  loading,
  aRegler = 0,
  onaregler,
}: {
  title: string;
  step?: number;
  counts?: Record<number, string>;
  reached?: number;
  onreview: (index: number) => void;
  height?: number;
  loading: boolean;
  /** Tâches du film ouvert qui attendent un geste : le badge reste visible à toutes les étapes. */
  aRegler?: number;
  onaregler?: () => void;
} = $props();

$effect(() => {
  document.documentElement.style.scrollPaddingTop = `${height + 16}px`;
  return () => document.documentElement.style.removeProperty('scroll-padding-top');
});
</script>

<header bind:offsetHeight={height} class="@container sticky top-0 z-30 border-b border-border-subtle bg-app px-page pt-2 pb-2">
  <!-- Une ligne : le titre, puis les cinq étapes du film et le badge à régler. -->
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    {#if loading}<LoadingSkeleton part="header" />{/if}
    <h1 {title} tabindex="-1" class="min-w-24 flex-1 truncate text-base font-semibold text-fg">{title}</h1>
    {#if step !== undefined}
      <div class="min-w-0">
        <FilmSteps current={step} {reached} {counts} {onreview} />
      </div>
    {/if}
    {#if onaregler}<ARegler count={aRegler} onopen={onaregler} />{/if}
  </div>
</header>
