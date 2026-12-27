<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import ImageIcon from '@lucide/svelte/icons/image';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
import Plus from '@lucide/svelte/icons/plus';
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import Users from '@lucide/svelte/icons/users';
import type { Snippet } from 'svelte';
import { fromAction } from 'svelte/attachments';
import type { Besoin } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { draft } from '@/lib/draft.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { rail } from '@/lib/rail.svelte';
import { siteName } from '@/lib/tabs';
import Brand from './Brand.svelte';
import type { View } from './ProjectBar.svelte';
import RailFilms from './RailFilms.svelte';
import ThumbnailEditor from './ThumbnailEditor.svelte';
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
let atelier = $state<ThumbnailEditor>();
const reglages = $derived(!['create', 'prod', 'radar', 'accounts', 'help'].includes(view));
const taille = $derived(rail.reduit ? 'rail' : 'ligne');
const icone = $derived(rail.reduit ? 22 : 18);
const Bascule = $derived(rail.reduit ? PanelLeftOpen : PanelLeftClose);
const bascule = $derived(rail.reduit ? 'Agrandir la barre latérale' : 'Réduire la barre latérale');
</script>

<nav aria-label="Navigation principale" class="sticky top-0 z-40 flex h-dvh shrink-0 flex-col overflow-y-auto border-r border-border-subtle bg-sunk py-3 {rail.reduit ? 'w-24 items-center gap-2' : 'w-60 gap-1 px-3'}">
  <div class="flex items-center {rail.reduit ? 'flex-col gap-2' : 'mb-3 justify-between pl-2'}">
    <Brand size={rail.reduit ? 32 : 28} stacked={rail.reduit} />
    <Button variant="ghost" size="sm" aria-label={bascule} title={bascule} onclick={() => rail.basculer()}><Bascule size={18} aria-hidden="true" /></Button>
  </div>
  <div class={rail.reduit ? '' : 'mb-2'}>
    <Button variant={rail.reduit ? 'ghost' : 'secondary'} size={taille} disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours pour créer un projet.' : 'Nouveau projet'}
      aria-label="Nouveau projet" aria-current={view === 'create' && !current ? 'page' : undefined} onclick={onnew}>
      <Plus size={icone} aria-hidden="true" />{rail.reduit ? 'Nouveau' : 'Nouveau projet'}
    </Button>
  </div>
  {@render children()}
  <div {@attach fromAction(tooltip, () => 'Radar TikTok')} data-tip-right>
    <Button variant="ghost" size={taille} aria-label="Radar TikTok" aria-current={view === 'radar' ? 'page' : undefined} onclick={() => onnav('radar')}>
      <RadarIcon size={icone} aria-hidden="true" />Radar
    </Button>
  </div>
  <!-- Un outil à part : il sert aussi à un film monté ailleurs, sans projet ouvert. -->
  <div {@attach fromAction(tooltip, () => 'Atelier de miniatures')} data-tip-right>
    <Button variant="ghost" size={taille} disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours pour ouvrir l’atelier.' : undefined}
      aria-label="Atelier de miniatures" aria-haspopup="dialog" onclick={() => atelier?.open()}>
      <ImageIcon size={icone} aria-hidden="true" />Miniatures
    </Button>
  </div>
  <RailFilms {current} {onopen} />
  <div {@attach fromAction(tooltip, () => (desktop.disponible ? etatComptes : 'Comptes'))} data-tip-right class="relative {rail.reduit ? '' : 'mt-2 border-t border-border-subtle pt-2'}">
    <Button variant="ghost" size={taille} aria-current={view === 'accounts' ? 'page' : undefined}
      aria-describedby={desktop.disponible ? 'etatComptes' : undefined} onclick={() => onnav('accounts')}>
      <Users size={icone} aria-hidden="true" />Comptes
    </Button>
    {#if desktop.disponible}
      <span id="etatComptes" class="sr-only">{etatComptes}</span>
      <!-- Un nombre resterait lu comme celui de Projets, qui compte des films à reprendre. -->
      <span aria-hidden="true" class="pointer-events-none absolute flex items-center gap-1 text-xs {rail.reduit ? 'top-1 right-3' : 'right-3 bottom-3'}">
        {#if preparation.aRegler.length}
          <TriangleAlert size={rail.reduit ? 16 : 14} class="text-danger" />{#if !rail.reduit}<span class="text-danger">À relier</span>{/if}
        {:else if !preparation.comptes.length}
          <CircleCheck size={rail.reduit ? 16 : 14} class="text-success" />{#if !rail.reduit}<span class="text-fg-muted">Prêts</span>{/if}
        {/if}
      </span>
    {/if}
  </div>
  <Button variant="ghost" size={taille} aria-current={reglages ? 'page' : undefined} onclick={() => onnav('writing')}>
    <Settings size={icone} aria-hidden="true" />Réglages
  </Button>
  <Button variant="ghost" size={taille} aria-label="Aide et journal" aria-current={view === 'help' ? 'page' : undefined} onclick={() => onnav('help')}>
    <LifeBuoy size={icone} aria-hidden="true" />Aide
  </Button>
</nav>
<ThumbnailEditor bind:this={atelier} />
