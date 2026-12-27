<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import { draft } from '@/lib/draft.svelte';
import { type LigneProjet, lignes } from '@/lib/lignesProjets.svelte';
import { type Project, production } from '@/lib/production.svelte';
import { GROUPS, groupProjects, matchesProject, projectStage } from '@/lib/refs';
import EmptyProjects from './EmptyProjects.svelte';
import ProjectCard, { type ActionProjet } from './ProjectCard.svelte';
import SerieCard from './SerieCard.svelte';
import { fieldInline } from './ui';
import Button from './ui/Button.svelte';

// Page Projets (DESIGN.md, « Page Projets ») : les films à reprendre d’abord, une seule carte par série.
let {
  onnew,
  onopen,
  onserie,
  onaction,
}: {
  onnew: () => void;
  onopen: (key: string) => void;
  onserie: (nom: string) => void;
  onaction: (project: Project, action: ActionProjet) => void;
} = $props();

type Carte = { id: string; titres: string[]; at: number; statuts: string[]; ligne?: LigneProjet; serie?: (typeof lignes.series)[number] };
const cartes = $derived.by((): Carte[] => {
  const enSerie = new Set(lignes.series.flatMap((s) => s.episodes.map((e) => e.p.key)));
  const seuls = lignes.visibles.filter((r) => !enSerie.has(r.p.key));
  return [
    ...seuls.map((r) => ({ id: r.p.key, titres: [r.p.title], at: r.p.at, statuts: [r.status], ligne: r })),
    ...lignes.series.map((s) => ({
      id: `serie:${s.cle}`,
      titres: [s.nom, ...s.episodes.map((e) => e.p.title)],
      at: Math.max(...s.episodes.map((e) => e.p.at)),
      statuts: s.episodes.map((e) => e.status),
      serie: s,
    })),
  ].sort((a, b) => b.at - a.at);
});
/** Une série se range avec son épisode le plus pressé. */
function groupe(c: Carte) {
  const presents = c.statuts.map((s) => projectStage(s).group);
  return (GROUPS.find(([id]) => presents.includes(id)) ?? GROUPS[0])[0];
}
// La recherche n'apparaît que lorsque la liste ne tient plus d'un regard.
const searchable = $derived(lignes.visibles.length >= 8);
let query = $state('');
const q = $derived(searchable ? query.trim() : '');
const groups = $derived(
  groupProjects(
    cartes.filter((c) => c.titres.some((t) => matchesProject(t, q))),
    groupe,
  ),
);
</script>

<nav aria-label="Projets" class="grid gap-sections pb-6">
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
  {#each groups as g (g.id)}
    <section class="grid gap-3" aria-labelledby="groupe-{g.id}">
      <h2 id="groupe-{g.id}" class="flex items-baseline gap-2 text-lg font-semibold">{g.label}<span aria-hidden="true" class="text-sm font-normal text-fg-muted tabular-nums">{g.rows.length}</span></h2>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(400px,1fr))] gap-cartes">
        {#each g.rows as { id, ligne, serie } (id)}
          {#if serie}
            <SerieCard {serie} onopen={() => onserie(serie.nom)} />
          {:else if ligne}
            {const p = $derived(ligne.p)}
            <ProjectCard project={p} number={lignes.numbers.get(p.key)} status={ligne.status} preview={ligne.loaded ? production.vignette : undefined}
              busy={lignes.occupe(ligne)} brouillon={lignes.adaptation(p)} onopen={() => onopen(p.key)} onaction={(action) => onaction(p, action)} />
          {/if}
        {/each}
      </ul>
    </section>
  {:else}
    {#if q}
      <p class="text-sm text-fg-muted">Aucun projet ne correspond à « {q} ». Vérifie l’orthographe ou efface la recherche.</p>
    {:else}
      <div class="max-w-lg"><EmptyProjects /></div>
    {/if}
  {/each}
</nav>
