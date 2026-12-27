<script lang="ts">
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import type { Project } from '@/lib/production.svelte';
import { projectStage } from '@/lib/refs';
import ProjectIcon from './ProjectIcon.svelte';
import ProjectThumb from './ProjectThumb.svelte';

let {
  project,
  number,
  active,
  status,
  preview,
  busy,
  onopen,
  onaction,
}: {
  project: Project;
  number?: number;
  active: boolean;
  status: string;
  preview?: string | null;
  busy?: boolean;
  onopen: () => void;
  onaction: (action: 'rename' | 'delete' | 'variant' | 'episode') => void;
} = $props();

const label = $derived(project.title + (number ? ` · ${number}` : ''));
const displayStatus = $derived(status.replace(/^Package /, 'Scénario '));
const short = $derived(displayStatus.split(' · ')[0]);
const stage = $derived(projectStage(status));
let trigger: HTMLButtonElement;
let menu: HTMLElement;
const menuId = $props.id();

function place(button: HTMLButtonElement) {
  const box = button.getBoundingClientRect();
  menu.style.left = `${box.right + 4}px`;
  menu.style.top = `${Math.min(box.top, window.innerHeight - 190)}px`;
}
</script>

<div class="group flex items-center rounded-control border {active ? 'bg-accent/12 border-accent/25 text-fg' : 'border-transparent hover:bg-card-hover'}">
  <button type="button" data-project onclick={onopen} aria-current={active ? 'page' : undefined}
    title="{label} · {project.origin} · {displayStatus}{project.cout ? ` · Coût : ${project.cout}` : ''}" class="flex min-w-0 flex-1 items-center gap-2 rounded-control py-1 pl-1 text-left">
    <ProjectThumb {project} {preview} />
    <span class="min-w-0 flex-1">
      <span class="flex gap-1 text-sm font-medium text-fg">
        <span class="truncate">{project.title}</span>
        {#if number}<span class="shrink-0 tabular-nums">· {number}</span>{/if}
      </span>
      <span class="flex items-center gap-1 text-xs text-fg-muted">
        <ProjectIcon tone={stage.tone} /><span class="truncate">{short}</span>
        <span class="ml-auto flex shrink-0 gap-2 pl-1 tabular-nums">
          {#if project.cout}<span><span class="sr-only">Coût : </span>{project.cout}</span>{/if}
          {#if stage.count}<span>{stage.count}</span>{/if}
        </span>
      </span>
    </span>
  </button>
  <button type="button" aria-label="Actions pour {label}" disabled={busy} title={busy ? 'Attends la fin de la tâche en cours.' : 'Actions du projet'}
    class="grid size-8 shrink-0 place-items-center rounded-control text-fg-muted project-actions group-hover:opacity-100 group-has-[:popover-open]:opacity-100 hover:text-fg focus:opacity-100"
    bind:this={trigger} popovertarget={menuId} onclick={(e) => place(e.currentTarget)}>
    <Ellipsis size={18} aria-hidden="true" />
  </button>
  <div bind:this={menu} id={menuId} popover="auto" class="floating-menu origin-top-left fixed inset-auto m-0 rounded-control border border-border-strong bg-card p-1 text-fg shadow-lg">
    <div class="grid">
      <button type="button" class="rounded-control px-4 py-2 text-left text-sm hover:bg-card-hover"
        onclick={() => {menu.hidePopover(); onaction('variant')}}>Créer une variante</button>
      {#if project.key.startsWith('pkg:')}
        <button type="button" class="rounded-control px-4 py-2 text-left text-sm hover:bg-card-hover"
          onclick={() => {menu.hidePopover(); onaction('episode')}}>Créer l’épisode suivant</button>
      {/if}
      {#each ['rename', 'delete'] as action (action)}
        <button type="button" class="rounded-control px-4 py-2 text-left text-sm hover:bg-card-hover {action === 'delete' ? 'text-danger' : ''}"
          onclick={() => {menu.hidePopover(); trigger.focus(); onaction(action === 'delete' ? 'delete' : 'rename')}}>{action === 'delete' ? 'Supprimer' : 'Renommer'}</button>
      {/each}
    </div>
  </div>
</div>
