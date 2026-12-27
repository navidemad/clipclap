<script lang="ts">
import type { SerieStudio } from '@/lib/lignesProjets.svelte';
import { production } from '@/lib/production.svelte';
import { GROUPS, prochaineAction, projectStage } from '@/lib/refs';
import ProjectIcon from './ProjectIcon.svelte';
import ProjectThumb from './ProjectThumb.svelte';
import { carteListe } from './ui';

// Une série sur la page Projets : ses épisodes s’ouvrent sur leur propre page.
let { serie, onopen }: { serie: SerieStudio; onopen: () => void } = $props();
const rang = (status: string) => GROUPS.findIndex(([id]) => id === projectStage(status).group);
/** L’épisode qui attend un geste passe devant celui qui tourne, puis devant les terminés. */
const suivant = $derived([...serie.episodes].sort((a, b) => rang(a.status) - rang(b.status))[0]);
const publies = $derived(serie.episodes.filter((e) => e.p.publie).length);
const etat = $derived(projectStage(suivant.status));
const fini = $derived(etat.group === 'done');
const texte = $derived(prochaineAction(suivant.status, !!suivant.p.publie));
</script>

<li class="{carteListe} grid content-start">
  <button type="button" data-serie onclick={onopen} class="flex min-w-0 gap-bloc rounded-control text-left hover:text-link">
    <span class="flex shrink-0" aria-hidden="true">
      {#each serie.episodes.slice(0, 3) as { p, loaded }, i (p.key)}
        <span class={i < Math.min(serie.episodes.length, 3) - 1 ? 'w-8' : ''}><ProjectThumb project={p} preview={loaded ? production.vignette : undefined} size="xl" /></span>
      {/each}
    </span>
    <span class="grid min-w-0 flex-1 content-start gap-1">
      <span class="text-xs font-semibold text-fg-muted">Série · {serie.episodes.length} épisodes</span>
      <span class="line-clamp-2 text-base font-semibold [overflow-wrap:anywhere]">{serie.nom}</span>
      <span class="flex items-center gap-1 text-sm text-fg-muted">
        <ProjectIcon tone={etat.tone} />{#if fini}Épisodes terminés{:else}Épisode {suivant.p.serie?.episode ?? 1} · {suivant.status.replace(/^Package /, 'Scénario ').split(' · ')[0]}{/if}
      </span>
      {#if !fini && texte}<span class="mt-1 text-sm text-fg">{texte}</span>{/if}
      {#if publies}<span class="text-xs text-fg-muted">{publies} publié{publies > 1 ? 's' : ''} sur TikTok</span>{/if}
    </span>
  </button>
</li>
