<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import Plus from '@lucide/svelte/icons/plus';
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import Users from '@lucide/svelte/icons/users';
import type { Snippet } from 'svelte';
import type { Besoin } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { draft } from '@/lib/draft.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { siteName } from '@/lib/tabs';
import Brand from './Brand.svelte';
import type { View } from './ProjectBar.svelte';
import RailFilms from './RailFilms.svelte';
import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

// Rail global (DESIGN.md, « Rail ») : ce qui ne dépend pas du film ouvert. Le bandeau ne parle plus que du film.
let {
  view,
  current,
  onnav,
  onnew,
  onopen,
  children,
}: {
  children: Snippet;
  view: View;
  /** Clé du projet affiché, vide hors d’un film */
  current: string;
  onnav: (v: View) => void;
  onnew: () => void;
  onopen: (key: string) => void;
} = $props();
const liste = (comptes: Besoin[]) => comptes.map(({ site }) => siteName(site)).join(', ');
const etatComptes = $derived(
  preparation.aRegler.length
    ? `À relier : ${liste(preparation.aRegler)}`
    : preparation.comptes.length
      ? `À vérifier : ${liste(preparation.comptes)}`
      : 'Comptes prêts',
);
const reglages = $derived(view === 'writing' || view === 'media' || view === 'files');
</script>

<nav aria-label="Navigation principale" class="sticky top-0 z-40 flex h-dvh w-24 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-border-subtle bg-sunk py-3">
  <div class="mb-2"><Brand size={32} stacked /></div>
  <Button variant="ghost" size="rail" disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours pour créer un projet.' : 'Nouveau projet'}
    aria-current={view === 'create' && !current ? 'page' : undefined} onclick={onnew}>
    <Plus size={22} aria-hidden="true" />Nouveau
  </Button>
  {@render children()}
  <div use:tooltip={'Radar TikTok'} data-tip-right>
    <Button variant="ghost" size="rail" aria-label="Radar TikTok" aria-current={view === 'radar' ? 'page' : undefined} onclick={() => onnav('radar')}>
      <RadarIcon size={22} aria-hidden="true" />Radar
    </Button>
  </div>
  <RailFilms {current} {onopen} />
  <div use:tooltip={desktop.disponible ? etatComptes : 'Comptes'} data-tip-right class="relative">
    <Button variant="ghost" size="rail" aria-current={view === 'accounts' ? 'page' : undefined}
      aria-describedby={desktop.disponible ? 'etatComptes' : undefined} onclick={() => onnav('accounts')}>
      <Users size={22} aria-hidden="true" />Comptes
    </Button>
    {#if desktop.disponible}
      <span id="etatComptes" class="sr-only">{etatComptes}</span>
      <!-- Un nombre resterait lu comme celui de Projets, qui compte des films à reprendre. -->
      {#if preparation.aRegler.length}
        <TriangleAlert size={16} class="pointer-events-none absolute top-1 right-3 text-danger" aria-hidden="true" />
      {:else if !preparation.comptes.length}
        <CircleCheck size={16} class="pointer-events-none absolute top-1 right-3 text-success" aria-hidden="true" />
      {/if}
    {/if}
  </div>
  <Button variant="ghost" size="rail" aria-current={reglages ? 'page' : undefined} onclick={() => onnav('writing')}>
    <Settings size={22} aria-hidden="true" />Réglages
  </Button>
  <Button variant="ghost" size="rail" aria-label="Aide et journal" aria-current={view === 'help' ? 'page' : undefined} onclick={() => onnav('help')}>
    <LifeBuoy size={22} aria-hidden="true" />Aide
  </Button>
</nav>
