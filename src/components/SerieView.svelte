<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Pencil from '@lucide/svelte/icons/pencil';
import { draft } from '@/lib/draft.svelte';
import { lignes, type SerieStudio } from '@/lib/lignesProjets.svelte';
import { NOM_FIXE, type Project, production } from '@/lib/production.svelte';
import ProjectCard, { type ActionProjet } from './ProjectCard.svelte';
import Button from './ui/Button.svelte';

// Page d’une série (DESIGN.md, « Page d’une série ») : ses épisodes dans l’ordre et le geste pour la poursuivre.
let {
  serie,
  onback,
  onopen,
  onrename,
  onaction,
}: {
  /** Absente quand il ne reste plus deux épisodes. */
  serie?: SerieStudio;
  onback: () => void;
  onopen: (key: string) => void;
  onrename: (serie: SerieStudio) => void;
  onaction: (project: Project, action: ActionProjet) => void;
} = $props();
const occupee = $derived(serie?.episodes.some((e) => lignes.occupe(e)));
const publiee = $derived(serie?.episodes.some((e) => e.p.publie));
const dernier = $derived(serie?.episodes.at(-1));
/** Une suite déjà commencée se reprend : en créer une autre donnerait deux fois le même numéro. */
const commence = $derived(dernier?.p.key.startsWith('draft:') ? dernier : undefined);
const numero = $derived(dernier?.p.serie?.episode ?? 1);
</script>

<nav aria-label="Série{serie ? ` ${serie.nom}` : ''}" class="grid gap-sections pb-6">
  <div class="grid justify-items-start gap-3">
    <Button size="sm" variant="ghost" onclick={onback}><ArrowLeft size={16} aria-hidden="true" />Tous les projets</Button>
    {#if serie && dernier}
      <div class="flex w-full flex-wrap items-center gap-3 border-b border-border-subtle pb-bloc">
        <div class="grid min-w-64 flex-1 gap-1">
          <p class="text-xs text-fg-muted">Série · {serie.episodes.length} épisodes</p>
          <div class="flex items-center gap-1">
            <h2 class="text-xl font-semibold [overflow-wrap:anywhere]">{serie.nom}</h2>
            {#if !publiee}
              <Button size="sm" variant="ghost" aria-label="Renommer la série" disabled={occupee} title={occupee ? 'Attends la fin de la tâche en cours.' : 'Renommer la série'} onclick={() => onrename(serie)}>
                <Pencil size={16} aria-hidden="true" />
              </Button>
            {/if}
          </div>
          {#if publiee}<p class="text-sm text-fg-muted">{NOM_FIXE.serie}</p>{/if}
        </div>
        {#if commence}
          <Button variant="primary" onclick={() => onopen(commence.p.key)}>Reprendre l’épisode {numero}</Button>
        {:else}
          <Button variant="primary" disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours.' : undefined} onclick={() => onaction(dernier.p, 'episode')}>Créer l’épisode suivant</Button>
        {/if}
      </div>
    {/if}
  </div>
  {#if serie}
    <ol class="grid grid-cols-[repeat(auto-fill,minmax(400px,1fr))] gap-cartes">
      {#each serie.episodes as e (e.p.key)}
        <ProjectCard project={e.p} number={lignes.numbers.get(e.p.key)} status={e.status} episode={e.p.serie?.episode ?? 1} preview={e.loaded ? production.vignette : undefined}
          busy={lignes.occupe(e)} brouillon={lignes.adaptation(e.p)} onopen={() => onopen(e.p.key)} onaction={(action) => onaction(e.p, action)} />
      {/each}
    </ol>
  {:else}
    <p class="text-sm text-fg-muted">Cette série n’a plus qu’un épisode. Retrouve-le dans tes projets.</p>
  {/if}
</nav>
