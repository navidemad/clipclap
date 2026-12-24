<script lang="ts">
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
  detail,
  active,
  onopen,
}: {
  project: Project;
  preview?: string | null;
  tone: ProjectStage['tone'];
  count?: string;
  /** Titre entier et état en mots : l’infobulle et le nom lu par un lecteur d’écran */
  detail: string;
  active: boolean;
  onopen: () => void;
} = $props();
</script>

<li class="pt-2" use:tooltip={detail} data-tip-right>
  <button type="button" data-film aria-label="Ouvrir {detail}" aria-current={active ? 'true' : undefined} onclick={onopen}
    class="press grid h-31 w-20 content-center justify-items-center gap-0.5 rounded-control border px-1 text-xs {active ? 'border-accent/25 bg-accent/12 text-fg' : 'border-transparent text-fg-muted hover:bg-fg/6 hover:text-fg'}">
    <ProjectThumb {project} {preview} large />
    <span class="w-full truncate text-center">{project.title}</span>
    <span class="flex items-center gap-1 tabular-nums"><ProjectIcon {tone} />{count}</span>
  </button>
</li>
