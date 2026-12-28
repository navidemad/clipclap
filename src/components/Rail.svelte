<script module lang="ts">
import type { SettingsSection } from './SettingsNav.svelte';

/** Page affichée. `serie` montre les épisodes d’une série, ouverte depuis Projets. */
export type View = 'create' | 'prod' | 'projects' | 'serie' | 'radar' | 'miniatures' | 'tiktok' | 'accounts' | 'help' | SettingsSection;
</script>

<script lang="ts">
import Bug from '@lucide/svelte/icons/bug';
import ChartLine from '@lucide/svelte/icons/chart-line';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import ImageIcon from '@lucide/svelte/icons/image';
import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
import Plus from '@lucide/svelte/icons/plus';
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import Users from '@lucide/svelte/icons/users';
import { fromAction } from 'svelte/attachments';
import type { Besoin } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { draft } from '@/lib/draft.svelte';
import { lignes } from '@/lib/lignesProjets.svelte';
import { miseAJour } from '@/lib/miseAJour.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { rail } from '@/lib/rail.svelte';
import { projectStage } from '@/lib/refs';
import { siteName } from '@/lib/tabs';
import AppVersion from './AppVersion.svelte';
import Brand from './Brand.svelte';
import RailFilms from './RailFilms.svelte';
import { tooltip } from './tooltip';
import { pastille } from './ui';
import Button from './ui/Button.svelte';

// Rail global (DESIGN.md, « Rail ») : ce qui ne dépend pas du film ouvert. La page ouverte y est allumée : le bandeau ne parle que du film.
let {
  view,
  current,
  onnav,
  onnew,
  onopen,
}: {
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
const reglages = $derived(!['create', 'prod', 'projects', 'serie', 'radar', 'miniatures', 'tiktok', 'accounts', 'help'].includes(view));
const projets = $derived(view === 'projects' || view === 'serie');
const todo = $derived(lignes.visibles.filter((r) => projectStage(r.status).group === 'todo').length);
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
  <div class="relative">
    <Button size={taille} variant="ghost" aria-current={projets ? 'page' : undefined} aria-describedby={todo ? 'aFaire' : undefined}
      title={todo ? `${todo} projet${todo > 1 ? 's attendent' : ' attend'} une action de ta part` : undefined} onclick={() => (preparation.bloque && !lignes.visibles.length ? onnew() : onnav('projects'))}>
      <FolderOpen size={icone} aria-hidden="true" />Projets
    </Button>
    {#if todo}
      <span id="aFaire" class="sr-only">À toi de jouer · {todo}</span>
      <span aria-hidden="true" class="pointer-events-none absolute {rail.reduit ? 'top-0 right-1' : 'top-2 right-3'} {pastille} bg-warning-soft text-warning tabular-nums">{todo > 99 ? '99+' : todo}</span>
    {/if}
  </div>
  <div {@attach fromAction(tooltip, () => 'Radar TikTok')} data-tip-right>
    <Button variant="ghost" size={taille} aria-label="Radar TikTok" aria-current={view === 'radar' ? 'page' : undefined} onclick={() => onnav('radar')}>
      <RadarIcon size={icone} aria-hidden="true" />Radar
    </Button>
  </div>
  <!-- Un outil à part : il sert aussi à un film monté ailleurs, sans projet ouvert. -->
  <div {@attach fromAction(tooltip, () => 'Studio de miniatures')} data-tip-right>
    <Button variant="ghost" size={taille} aria-label="Studio de miniatures" aria-current={view === 'miniatures' ? 'page' : undefined}
      disabled={preparation.bloque && draft.busy} title={preparation.bloque && draft.busy ? 'Attends la fin de la tâche en cours pour préparer tes comptes.' : undefined}
      onclick={() => (preparation.bloque ? onnew() : onnav('miniatures'))}>
      <ImageIcon size={icone} aria-hidden="true" />Miniatures
    </Button>
  </div>
  <div {@attach fromAction(tooltip, () => 'Abonnés et vues de ton compte')} data-tip-right>
    <Button variant="ghost" size={taille} aria-current={view === 'tiktok' ? 'page' : undefined} onclick={() => onnav('tiktok')}>
      <ChartLine size={icone} aria-hidden="true" />Mon TikTok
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
  <Button variant="ghost" size={taille} aria-current={view === 'help' ? 'page' : undefined} onclick={() => onnav('help')}>
    <Bug size={icone} aria-hidden="true" />Debug
  </Button>
  {#if miseAJour.etat}
    <AppVersion etat={miseAJour.etat} echec={miseAJour.echec} reduit={rail.reduit} onverifier={() => miseAJour.verifier()} oninstaller={() => miseAJour.installer()} />
  {/if}
</nav>
