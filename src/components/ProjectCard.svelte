<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Check from '@lucide/svelte/icons/check';
import FilePen from '@lucide/svelte/icons/file-pen';
import Link from '@lucide/svelte/icons/link';
import ListPlus from '@lucide/svelte/icons/list-plus';
import Pencil from '@lucide/svelte/icons/pencil';
import Play from '@lucide/svelte/icons/play';
import Send from '@lucide/svelte/icons/send';
import Trash from '@lucide/svelte/icons/trash-2';
import Undo from '@lucide/svelte/icons/undo-2';
import Unlink from '@lucide/svelte/icons/unlink';
import { NOM_FIXE, type Project } from '@/lib/production.svelte';
import { prochaineAction, projectStage } from '@/lib/refs';
import ProjectIcon from './ProjectIcon.svelte';
import ProjectThumb from './ProjectThumb.svelte';
import { carteListe } from './ui';
import Button from './ui/Button.svelte';

export type ActionProjet = 'rename' | 'delete' | 'episode' | 'relier' | 'separer' | 'draft' | 'publier' | 'depublier';
// Un film seul ou un épisode de sa série : l’image bord à bord, l’état, le prochain geste et le coût, puis ses actions.
let {
  project,
  number,
  status,
  preview,
  busy,
  episode,
  brouillon,
  seul,
  onopen,
  onaction,
}: {
  project: Project;
  /** Distingue deux projets de même titre */
  number?: number;
  status: string;
  preview?: string | null;
  busy?: boolean;
  /** Dans une série : le numéro de l’épisode */
  episode?: number;
  /** L’adaptation d’origine existe encore : elle se rouvre d’ici */
  brouillon?: boolean;
  /** Aucune autre vidéo à qui relier ce film */
  seul?: boolean;
  onopen: () => void;
  onaction: (action: ActionProjet) => void;
} = $props();

const label = $derived(project.title + (number ? ` · ${number}` : ''));
const displayStatus = $derived(status.replace(/^Package /, 'Scénario '));
const stage = $derived(projectStage(status));
const suite = $derived(prochaineAction(status, !!project.publie));
const fini = $derived(status === 'Film prêt' || status === 'Montage préparé');
/** Même destination que l’image : rien ne disait qu’elle s’ouvre d’un clic. */
const pret = $derived(status === 'Film prêt');
const ouvrir = $derived(pret ? 'Regarder le film' : 'Continuer');
/** Le dégradé désigne les films qui attendent un geste : sur une page pleine, ceux qui tournent ou sont publiés s’effacent. */
const attendu = $derived(!project.publie && stage.group !== 'run');
const film = $derived(project.key.startsWith('pkg:'));
const attente = $derived(busy ? 'Attends la fin de la tâche en cours.' : undefined);
const [faites, total] = $derived((stage.count ?? '').split('/').map(Number));
</script>

{#snippet geste(action: ActionProjet, texte: string, Icone: typeof Link, empeche = '')}
  <Button size="sm" variant={action === 'delete' ? 'danger' : 'secondary'} align="start" fullWidth aria-label={action === 'rename' ? `Renommer ${label}` : `${texte} · ${label}`}
    disabled={busy || !!empeche} title={empeche || attente} onclick={() => onaction(action)}><Icone size={16} aria-hidden="true" />{texte}</Button>
{/snippet}

<li class="{carteListe} flex w-70 shrink-0 flex-col gap-bloc">
  <button type="button" data-project onclick={onopen} title="{label} · {project.origin}" class="-mx-bloc -mt-bloc grid content-start gap-bloc rounded-card text-left hover:text-link">
    <ProjectThumb {project} {preview} size="carte" />
    <span class="grid min-w-0 gap-1 px-bloc pb-1">
      {#if episode}<span class="text-xs font-semibold text-fg-muted">Épisode {episode}</span>{/if}
      <span class="line-clamp-3 text-base font-semibold [overflow-wrap:anywhere]">{project.title}{#if number}<span class="tabular-nums"> · {number}</span>{/if}</span>
      <span class="flex items-center gap-1 text-sm text-fg-muted">
        <ProjectIcon tone={stage.tone} /><span class="truncate">{displayStatus.split(' · ')[0]}</span>
      </span>
      {#if stage.count}<span class="text-xs text-fg-muted tabular-nums">{stage.count} vidéos</span>{/if}
      {#if total && faites < total}
        <span class="block h-1 overflow-hidden rounded-full bg-border-strong" aria-hidden="true"><span class="block h-full bg-info" style:width="{(100 * faites) / total}%"></span></span>
      {/if}
      {#if suite}<span class="text-xs text-fg">{suite}</span>{/if}
      {#if project.cout}<span class="text-xs text-fg-muted tabular-nums">Coût · {project.cout}</span>{/if}
    </span>
  </button>
  <!-- Au bas de la carte : dans une rangée, les boutons de deux voisines s’alignent même si leurs textes diffèrent. -->
  <div class="mt-auto grid gap-controle border-t border-border-subtle pt-3">
    <Button size="sm" variant={attendu ? 'primary' : 'secondary'} fullWidth aria-label="{ouvrir} · {label}" onclick={onopen}>{#if pret}<Play size={16} aria-hidden="true" />{:else}<ArrowRight size={16} aria-hidden="true" />{/if}{ouvrir}</Button>
    {#if project.publie}
      <p class="flex items-center gap-2 text-xs"><Check size={16} class="shrink-0 text-success" aria-hidden="true" />Publié sur TikTok le {new Date(project.publie).toLocaleDateString('fr-FR')}</p>
      <Button size="sm" align="start" fullWidth disabled={busy} title={attente} onclick={() => onaction('depublier')}><Undo size={16} aria-hidden="true" />Ce n’est pas publié</Button>
    {:else if fini}
      <Button size="sm" align="start" fullWidth disabled={busy} title={attente} onclick={() => onaction('publier')}><Send size={16} aria-hidden="true" />Je l’ai publié sur TikTok</Button>
    {/if}
    {#if film && !episode}
      {@render geste('episode', 'Créer l’épisode suivant', ListPlus)}
      {@render geste('relier', 'Relier à une autre vidéo', Link, seul ? 'Il faut une deuxième vidéo pour former une série.' : '')}
    {/if}
    {#if brouillon}{@render geste('draft', 'Rouvrir l’adaptation', FilePen)}{/if}
    {#if film && episode}{@render geste('separer', 'Retirer de la série', Unlink)}{/if}
    <div class="grid grid-cols-2 gap-controle">
      {@render geste('rename', 'Renommer', Pencil, project.publie ? NOM_FIXE.film : '')}
      {@render geste('delete', 'Supprimer', Trash)}
    </div>
  </div>
</li>
