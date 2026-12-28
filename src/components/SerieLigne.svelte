<script lang="ts">
import ListOrdered from '@lucide/svelte/icons/list-ordered';
import Pencil from '@lucide/svelte/icons/pencil';
import Plus from '@lucide/svelte/icons/plus';
import SquarePen from '@lucide/svelte/icons/square-pen';
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { lignes, type SerieStudio } from '@/lib/lignesProjets.svelte';
import { NOM_FIXE, type Project, production } from '@/lib/production.svelte';
import ProjectCard, { type ActionProjet } from './ProjectCard.svelte';
import Button from './ui/Button.svelte';

// Une série de la page Projets, sur sa ligne : ses épisodes dans l’ordre, puis la place du suivant.
let {
  serie,
  onopen,
  onrename,
  onordre,
  onaction,
}: {
  serie: SerieStudio;
  onopen: (key: string) => void;
  onrename: () => void;
  onordre: () => void;
  onaction: (project: Project, action: ActionProjet) => void;
} = $props();
const attente = 'Attends la fin de la tâche en cours.';
const occupee = $derived(serie.episodes.some((e) => lignes.occupe(e)));
const publiee = $derived(serie.episodes.some((e) => e.p.publie));
const dernier = $derived(serie.episodes[serie.episodes.length - 1]);
/** Une suite déjà commencée se reprend : en créer une autre donnerait deux fois le même numéro. */
const commence = $derived(dernier.p.key.startsWith('draft:'));
const numero = $derived(dernier.p.serie?.episode ?? 1);
const id = $props.id();
/** Une longue série s’ouvre sur ses derniers épisodes, ceux qui se travaillent. */
const surLaFin = (el: HTMLElement) => {
  void serie.episodes.length;
  void tick().then(() => {
    el.scrollLeft = el.scrollWidth;
  });
};
</script>

<section class="grid grid-cols-1 gap-3" aria-labelledby={id} data-serie>
  <div class="flex items-center gap-controle">
    <h2 {id} class="min-w-0 truncate text-lg font-semibold" title={serie.nom}>{serie.nom}</h2>
    <span class="text-sm whitespace-nowrap text-fg-muted tabular-nums">Série · {serie.episodes.length} épisodes</span>
    <Button size="sm" variant="ghost" aria-label="Renommer la série {serie.nom}" disabled={occupee || publiee} title={publiee ? NOM_FIXE.serie : occupee ? attente : 'Renommer la série'} onclick={onrename}>
      <Pencil size={16} aria-hidden="true" />
    </Button>
    <Button size="sm" variant="ghost" aria-label="Changer l’ordre · {serie.nom}" disabled={occupee} title={occupee ? attente : undefined} onclick={onordre}>
      <ListOrdered size={16} aria-hidden="true" />Changer l’ordre
    </Button>
  </div>
  <div class="flex gap-cartes">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" class="-m-1 min-w-0 overflow-x-auto p-1" tabindex="0" aria-label="Épisodes de {serie.nom}" {@attach surLaFin}>
      <ol class="flex h-full w-max gap-cartes">
      {#each serie.episodes as e (e.p.key)}
        <ProjectCard project={e.p} number={lignes.numbers.get(e.p.key)} status={e.status} episode={e.p.serie?.episode ?? 1} preview={e.loaded ? production.vignette : undefined}
          busy={lignes.occupe(e)} brouillon={lignes.adaptation(e.p)} onopen={() => onopen(e.p.key)} onaction={(action) => onaction(e.p, action)} />
      {/each}
      </ol>
    </div>
    <div class="grid w-70 shrink-0 place-items-center rounded-card border border-dashed border-border-strong p-cartes">
      {#if commence}
        <Button disabled={draft.busy} title={draft.busy ? attente : undefined} onclick={() => onopen(dernier.p.key)}><SquarePen size={16} aria-hidden="true" />Reprendre l’épisode {numero}</Button>
      {:else}
        <Button disabled={draft.busy} title={draft.busy ? attente : undefined} onclick={() => onaction(dernier.p, 'episode')}><Plus size={16} aria-hidden="true" />Créer l’épisode suivant</Button>
      {/if}
    </div>
  </div>
</section>
