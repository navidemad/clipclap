<script lang="ts">
import { fromAction } from 'svelte/attachments';
import type { Project } from '@/lib/production.svelte';
import type { ProjectStage } from '@/lib/refs';
import ProjectIcon from './ProjectIcon.svelte';
import ProjectThumb from './ProjectThumb.svelte';
import { tooltip } from './tooltip';

let {
  project,
  preview,
  tone,
  count,
  etat,
  detail,
  active,
  reduit = false,
  onopen,
}: {
  project: Project;
  preview?: string | null;
  tone: ProjectStage['tone'];
  count?: string;
  /** État en un mot, écrit sur la barre large */
  etat: string;
  /** Titre entier et état en mots : l’infobulle et le nom lu par un lecteur d’écran */
  detail: string;
  active: boolean;
  reduit?: boolean;
  onopen: () => void;
} = $props();
const part = $derived.by(() => {
  const [faites, total] = (count ?? '').split('/').map(Number);
  return tone === 'run' && total ? (100 * faites) / total : undefined;
});
const couleur = $derived({ bad: 'text-danger', warn: 'text-warning', run: 'text-info', ok: 'text-fg-muted', wait: 'text-fg-muted' }[tone]);
const fond = $derived(active ? 'border-accent/25 bg-accent/12 text-fg' : 'border-transparent text-fg-muted hover:bg-fg/6 hover:text-fg');
</script>

<li class={reduit ? 'pt-2' : 'pt-1'} {@attach fromAction(tooltip, () => detail)} data-tip-right>
  {#if reduit}
    <button type="button" data-film aria-label="Ouvrir {detail}" aria-current={active ? 'true' : undefined} onclick={onopen}
      class="press grid h-31 w-20 content-center justify-items-center gap-0.5 rounded-control border px-1 text-xs {fond}">
      <ProjectThumb {project} {preview} size="lg" />
      <span class="w-full truncate text-center">{project.title}</span>
      <span class="flex items-center gap-1 tabular-nums"><ProjectIcon {tone} />{count}</span>
    </button>
  {:else}
    <button type="button" data-film aria-label="Ouvrir {detail}" aria-current={active ? 'true' : undefined} onclick={onopen}
      class="press flex h-15 w-full items-center gap-3 rounded-control border pr-3 pl-2 text-left {fond}">
      <ProjectThumb {project} {preview} />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium">{project.title}</span>
        <span class="flex items-center gap-1.5 text-xs">
          <ProjectIcon {tone} /><span class="truncate {couleur}">{etat}</span>
          {#if count}<span class="ml-auto shrink-0 text-fg-muted tabular-nums">{count}</span>{/if}
        </span>
        {#if part !== undefined}
          <span class="mt-0.5 block h-0.5 overflow-hidden rounded-full bg-border-strong" aria-hidden="true"><span class="block h-full bg-info" style:width="{part}%"></span></span>
        {/if}
      </span>
    </button>
  {/if}
</li>
