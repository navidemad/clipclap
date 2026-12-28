<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import { draft } from '@/lib/draft.svelte';
import { lignes, type SerieStudio } from '@/lib/lignesProjets.svelte';
import { type Project, production } from '@/lib/production.svelte';
import { GROUPS, groupProjects, matchesProject, projectStage } from '@/lib/refs';
import EmptyProjects from './EmptyProjects.svelte';
import ProjectCard, { type ActionProjet } from './ProjectCard.svelte';
import SerieLigne from './SerieLigne.svelte';
import { fieldInline } from './ui';
import Button from './ui/Button.svelte';

// Page Projets (DESIGN.md, « Page Projets ») : une ligne par série, puis les films seuls, ceux à reprendre d’abord.
let {
  onnew,
  onopen,
  onrename,
  onordre,
  onaction,
}: {
  onnew: () => void;
  onopen: (key: string) => void;
  onrename: (serie: SerieStudio) => void;
  onordre: (serie: SerieStudio) => void;
  onaction: (project: Project, action: ActionProjet) => void;
} = $props();

// La recherche n'apparaît que lorsque la liste ne tient plus d'un regard.
const searchable = $derived(lignes.visibles.length >= 8);
let query = $state('');
const q = $derived(searchable ? query.trim() : '');
const series = $derived(lignes.series.filter((s) => [s.nom, ...s.episodes.map((e) => e.p.title)].some((t) => matchesProject(t, q))));
const groups = $derived(
  groupProjects(
    lignes.seuls.filter((r) => matchesProject(r.p.title, q)),
    (r) => projectStage(r.status).group,
  ),
);
</script>

<nav aria-label="Projets" class="grid grid-cols-1 gap-sections pb-6">
  <div class="flex items-center justify-between gap-bloc">
    {#if searchable}
      <input type="search" class="{fieldInline} w-96" placeholder="Chercher un projet ou une série" aria-label="Chercher un projet" bind:value={query} />
    {:else}
      <p class="text-sm text-fg-muted">{lignes.visibles.length ? 'Tes films et tes séries, sur cet ordinateur.' : ''}</p>
    {/if}
    <Button variant="halo" disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours pour créer un projet.' : undefined} onclick={onnew}>
      <Plus size={18} aria-hidden="true" />Nouveau projet
    </Button>
  </div>
  {#each series as serie (serie.cle)}
    <SerieLigne {serie} {onopen} {onaction} onrename={() => onrename(serie)} onordre={() => onordre(serie)} />
  {/each}
  {#each groups as g (g.id)}
    <section class="grid gap-3" aria-labelledby="groupe-{g.id}">
      <h2 id="groupe-{g.id}" class="flex items-baseline gap-2 text-lg font-semibold">{g.label}<span aria-hidden="true" class="text-sm font-normal text-fg-muted tabular-nums">{g.rows.length}</span></h2>
      <ul class="flex flex-wrap gap-cartes">
        {#each g.rows as r (r.p.key)}
          <ProjectCard project={r.p} number={lignes.numbers.get(r.p.key)} status={r.status} preview={r.loaded ? production.vignette : undefined}
            busy={lignes.occupe(r)} brouillon={lignes.adaptation(r.p)} seul={!lignes.series.length && lignes.reliables.length < 2} onopen={() => onopen(r.p.key)} onaction={(action) => onaction(r.p, action)} />
        {/each}
      </ul>
    </section>
  {/each}
  {#if !series.length && !groups.length}
    {#if q}
      <p class="text-sm text-fg-muted">Aucun projet ne correspond à « {q} ». Vérifie l’orthographe ou efface la recherche.</p>
    {:else}
      <div class="max-w-lg"><EmptyProjects /></div>
    {/if}
  {/if}
</nav>
