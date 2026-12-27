<script lang="ts">
import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
import { type Project, production } from '@/lib/production.svelte';
import ARegler from './ARegler.svelte';
import FilmSteps from './FilmSteps.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';
import { PANNEAU_PROJETS } from './ProjectBar.svelte';
import ProjectThumb from './ProjectThumb.svelte';

// Bandeau du haut : le titre, l’activité et les étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  projet,
  onprojets,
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
  /** Projet ouvert : son titre devient le sélecteur qui ouvre le panneau Projets */
  projet?: Project;
  onprojets?: (bouton: HTMLButtonElement) => void;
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
    <h1 {title} tabindex="-1" class="min-w-24 flex-1 text-base font-semibold text-fg {projet ? '' : 'truncate'}">
      {#if projet}
        <button type="button" popovertarget={PANNEAU_PROJETS} aria-describedby="changerProjet" onclick={(e) => onprojets?.(e.currentTarget)}
          class="press -ml-1 flex h-8 max-w-full w-fit items-center gap-2 rounded-control border border-border-subtle bg-card pr-2 pl-1 hover:bg-card-hover">
          <ProjectThumb project={projet} preview={projet.key === `pkg:${production.pkg?.id}` ? production.vignette : undefined} size="sm" />
          <span class="truncate">{title}</span>
          <ChevronsUpDown size={14} class="shrink-0 text-fg-muted" aria-hidden="true" />
        </button>
      {:else}{title}{/if}
    </h1>
    <!-- Hors du titre, dont il allongerait le nom lu. -->
    {#if projet}<span id="changerProjet" class="sr-only">Changer de projet</span>{/if}
    {#if step !== undefined}
      <div class="min-w-0">
        <FilmSteps current={step} {reached} {counts} {onreview} />
      </div>
    {/if}
    {#if onaregler}<ARegler count={aRegler} onopen={onaregler} />{/if}
  </div>
</header>
