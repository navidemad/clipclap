<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import Pencil from '@lucide/svelte/icons/pencil';
import { barre } from '@/lib/barreEtape.svelte';
import { backupLabel } from '@/lib/delivery';
import { etapeOf, etapes, type Onglet } from '@/lib/filmSteps';
import ARegler from './ARegler.svelte';
import FilmSteps from './FilmSteps.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';
import Onglets from './Onglets.svelte';
import Button from './ui/Button.svelte';

// Bandeau du haut, visible quand la page défile (DESIGN.md, section 5). Trois lignes, de plus en plus claires : le film et
// ses commandes, ses cinq étapes, puis les parties de l’étape ouverte et, au bout, les actions de l’écran.
// Ailleurs, la barre latérale montre déjà la page : seul le titre lu par un lecteur d’écran reste.
// Sa hauteur, publiée en `--bandeau` sur le contenu, place les blocs collants et les ancres sous lui.
let {
  title,
  film = false,
  onrename,
  nomFixe,
  ondossier,
  onsauver,
  sauvegarde = false,
  occupe = false,
  step,
  reached,
  counts,
  onglets = [],
  onreview,
  ononglet,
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
  /** Crée le fichier `.studio` du film. */
  onsauver?: () => void;
  /** Une sauvegarde est en cours. */
  sauvegarde?: boolean;
  /** Une production tourne : la sauvegarde attend qu’elle finisse. */
  occupe?: boolean;
  step?: number;
  counts?: Record<number, string>;
  reached?: number;
  /** Parties de l’étape ouverte. */
  onglets?: Onglet[];
  onreview: (index: number) => void;
  ononglet?: (cle: Onglet['cle']) => void;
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

<header bind:offsetHeight={height} class="sticky top-0 z-30 {vide ? '' : 'border-b border-border-subtle bg-sunk'}">
  {#if loading}<LoadingSkeleton part="header" />{/if}
  <div class={vide || loading ? 'sr-only' : 'flex h-11 items-center gap-2 px-page'}>
    <h1 title={film ? title : undefined} tabindex="-1" class="min-w-24 truncate text-base font-semibold text-fg">{title}</h1>
    {#if onrename}
      <Button size="sm" variant="ghost" class="shrink-0" aria-label="Renommer ce projet" disabled={!!nomFixe} title={nomFixe || 'Renommer ce projet'} onclick={onrename}><Pencil size={14} aria-hidden="true" />Renommer</Button>
    {/if}
    {#if ondossier}
      <Button size="sm" class="shrink-0" aria-label="Accéder au dossier du film" title="Accéder au dossier du film" onclick={ondossier}><FolderOpen size={16} aria-hidden="true" />Accéder au dossier</Button>
    {/if}
    {#if onsauver}
      <Button size="sm" class="shrink-0" loading={sauvegarde} disabled={occupe} title={occupe ? 'Attends la fin de la production pour sauvegarder.' : 'Crée un fichier .studio pour reprendre ce film sur un autre ordinateur'} onclick={onsauver}>{#if !sauvegarde}<Archive size={16} aria-hidden="true" />{/if}{backupLabel}</Button>
    {/if}
    {#if onaregler}<ARegler count={aRegler} onopen={onaregler} />{/if}
  </div>
  {#if step !== undefined}
    <div class="flex h-11 items-center border-t border-border-subtle bg-card px-page">
      <FilmSteps current={step} {reached} {counts} {onreview} />
    </div>
    <div class="flex min-h-11 flex-wrap items-center gap-x-4 border-t border-border-subtle bg-partie px-page">
      <Onglets etape={etapes[etapeOf(step)].name} {onglets} onaller={(cle) => ononglet?.(cle)} />
      <!-- StepHead y range les actions de l’écran : au bout, elles ne décalent aucune partie. -->
      <div bind:this={barre.lieu} class="ml-auto"></div>
    </div>
  {/if}
</header>
