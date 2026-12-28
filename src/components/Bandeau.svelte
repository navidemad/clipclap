<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import Pencil from '@lucide/svelte/icons/pencil';
import ARegler from './ARegler.svelte';
import FilmSteps from './FilmSteps.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';
import Button from './ui/Button.svelte';

// Bandeau du haut : le film ouvert, ses commandes et ses étapes restent visibles quand la page défile (DESIGN.md, section 5).
// Ailleurs, la barre latérale montre déjà la page : seul le titre lu par un lecteur d’écran reste.
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  film = false,
  onrename,
  nomFixe,
  ondossier,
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
  /** Un film ou une adaptation est ouvert : son nom s’affiche. */
  film?: boolean;
  onrename?: () => void;
  /** Pourquoi le nom ne change plus */
  nomFixe?: string;
  ondossier?: () => void;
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

const vide = $derived(!film && step === undefined && !loading);

$effect(() => {
  document.documentElement.style.scrollPaddingTop = `${height + 16}px`;
  return () => document.documentElement.style.removeProperty('scroll-padding-top');
});
</script>

<header bind:offsetHeight={height} class="@container sticky top-0 z-30 bg-app {vide ? '' : 'border-b border-border-subtle px-page pt-2 pb-2'}">
  <!-- Une ligne : le film et ses commandes, puis ses cinq étapes et le badge à régler. -->
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    {#if loading}<LoadingSkeleton part="header" />{/if}
    <div class="flex min-w-0 flex-1 items-center gap-1">
      <h1 title={film ? title : undefined} tabindex="-1" class="{film ? 'min-w-24 truncate' : 'sr-only'} text-base font-semibold text-fg">{title}</h1>
      {#if onrename}
        <Button size="sm" variant="ghost" aria-label="Renommer ce projet" disabled={!!nomFixe} title={nomFixe || 'Renommer ce projet'} onclick={onrename}><Pencil size={16} aria-hidden="true" /></Button>
      {/if}
      {#if ondossier}
        <Button size="sm" class="shrink-0" aria-label="Accéder au dossier du film" title="Accéder au dossier du film" onclick={ondossier}><FolderOpen size={16} aria-hidden="true" />Accéder au dossier</Button>
      {/if}
    </div>
    {#if step !== undefined}
      <div class="min-w-0">
        <FilmSteps current={step} {reached} {counts} {onreview} />
      </div>
    {/if}
    {#if onaregler}<ARegler count={aRegler} onopen={onaregler} />{/if}
  </div>
</header>
