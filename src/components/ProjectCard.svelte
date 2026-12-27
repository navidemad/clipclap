<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Pencil from '@lucide/svelte/icons/pencil';
import { NOM_FIXE, type Project } from '@/lib/production.svelte';
import { prochaineAction, projectStage } from '@/lib/refs';
import ProjectIcon from './ProjectIcon.svelte';
import ProjectThumb from './ProjectThumb.svelte';
import { carteListe } from './ui';
import ActionMenu from './ui/ActionMenu.svelte';
import Button from './ui/Button.svelte';

export type ActionProjet = 'rename' | 'delete' | 'variant' | 'episode' | 'draft' | 'publier' | 'depublier';
// Un projet de la page Projets ou un épisode de sa série : l’image, l’état, le prochain geste et le coût.
let {
  project,
  number,
  status,
  preview,
  busy,
  episode,
  brouillon,
  onopen,
  onaction,
}: {
  project: Project;
  /** Distingue deux projets de même titre */
  number?: number;
  status: string;
  preview?: string | null;
  busy?: boolean;
  /** Sur la page d’une série : le numéro de l’épisode, et la variante au premier plan */
  episode?: number;
  /** L’adaptation d’origine existe encore : elle se rouvre depuis le menu */
  brouillon?: boolean;
  onopen: () => void;
  onaction: (action: ActionProjet) => void;
} = $props();

const label = $derived(project.title + (number ? ` · ${number}` : ''));
const displayStatus = $derived(status.replace(/^Package /, 'Scénario '));
const stage = $derived(projectStage(status));
const suite = $derived(prochaineAction(status, !!project.publie));
const fini = $derived(status === 'Film prêt' || status === 'Montage préparé');
const attente = $derived(busy ? 'Attends la fin de la tâche en cours.' : undefined);
const [faites, total] = $derived((stage.count ?? '').split('/').map(Number));
const item = 'rounded-control px-4 py-2 text-left text-sm hover:bg-card-hover disabled:cursor-not-allowed disabled:text-disabled-fg';
</script>

{#snippet choix(action: ActionProjet, texte: string, danger = false)}
  <button type="button" role="menuitem" class="{item} {danger ? 'text-danger' : ''}" disabled={busy} title={attente} onclick={() => onaction(action)}>{texte}</button>
{/snippet}

<li class="{carteListe} grid content-start gap-3">
  <div class="flex items-start gap-3">
    <button type="button" data-project onclick={onopen} title="{label} · {project.origin}" class="flex min-w-0 flex-1 gap-bloc rounded-control text-left hover:text-link">
      <ProjectThumb {project} {preview} size="xl" />
      <span class="grid min-w-0 flex-1 content-start gap-1">
        {#if episode}<span class="text-xs font-semibold text-fg-muted">Épisode {episode}</span>{/if}
        <span class="line-clamp-2 text-base font-semibold [overflow-wrap:anywhere]">{project.title}{#if number}<span class="tabular-nums"> · {number}</span>{/if}</span>
        <span class="flex items-center gap-1 text-sm text-fg-muted">
          <ProjectIcon tone={stage.tone} /><span class="truncate">{displayStatus.split(' · ')[0]}</span>
          {#if stage.count}<span class="tabular-nums">· {stage.count} vidéos</span>{/if}
        </span>
        {#if total && faites < total}
          <span class="block h-1 max-w-48 overflow-hidden rounded-full bg-border-strong" aria-hidden="true"><span class="block h-full bg-info" style:width="{(100 * faites) / total}%"></span></span>
        {/if}
        {#if suite}<span class="mt-1 text-sm text-fg">{suite}</span>{/if}
        {#if project.cout}<span class="text-xs text-fg-muted tabular-nums">Coût · {project.cout}</span>{/if}
      </span>
    </button>
    <div class="flex shrink-0 items-center gap-1">
      <Button size="sm" variant="ghost" aria-label="Renommer {label}" disabled={busy || !!project.publie} title={project.publie ? NOM_FIXE.film : (attente ?? 'Renommer')} onclick={() => onaction('rename')}>
        <Pencil size={16} aria-hidden="true" />
      </Button>
      <ActionMenu {label}>
        {#if !episode}{@render choix('variant', 'Créer une variante')}{/if}
        {#if project.key.startsWith('pkg:')}{@render choix('episode', 'Créer l’épisode suivant')}{/if}
        {#if brouillon}{@render choix('draft', 'Rouvrir l’adaptation')}{/if}
        {@render choix('delete', 'Supprimer', true)}
      </ActionMenu>
    </div>
  </div>
  {#if fini || project.publie || episode}
    <div class="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
      {#if project.publie}
        <span class="mr-auto flex items-center gap-1 text-sm"><Check size={16} class="text-success" aria-hidden="true" />Publié sur TikTok le {new Date(project.publie).toLocaleDateString('fr-FR')}</span>
        <Button size="sm" variant="ghost" disabled={busy} title={attente} onclick={() => onaction('depublier')}>Ce n’est pas publié</Button>
      {:else if fini}
        <Button size="sm" disabled={busy} title={attente} onclick={() => onaction('publier')}>Je l’ai publié sur TikTok</Button>
      {/if}
      {#if episode}<Button size="sm" disabled={busy} title={attente} onclick={() => onaction('variant')}>Créer une variante</Button>{/if}
    </div>
  {/if}
</li>
