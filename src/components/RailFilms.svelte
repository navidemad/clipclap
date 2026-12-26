<script lang="ts">
import { lignes } from '@/lib/lignesProjets.svelte';
import { production } from '@/lib/production.svelte';
import { placesDuRail, rail } from '@/lib/rail.svelte';
import { filmsDuRail, projectStage } from '@/lib/refs';
import RailFilm from './RailFilm.svelte';

// Les films récents du rail (DESIGN.md, « Rail ») : une production se suit depuis le Radar ou les Réglages.
// Le panneau Projets garde la liste complète et les actions.
let { current, onopen }: { current: string; onopen: (key: string) => void } = $props();
let libre = $state(0);
const films = $derived(
  filmsDuRail(
    lignes.rows,
    (r) => projectStage(r.status).tone,
    (r) => r.p.key === current,
    placesDuRail(libre, rail.reduit),
  ).map((r) => {
    const number = lignes.numbers.get(r.p.key);
    const complet = (r.status === r.avancement ? r.status : `${r.status} · ${r.avancement.split(' · ').slice(1).join(' · ')}`).replace(
      /^Package /,
      'Scénario ',
    );
    return {
      ...r,
      tone: projectStage(r.status).tone,
      count: projectStage(r.avancement).count,
      etat: complet.split(' · ')[0],
      detail: `${r.p.title}${number ? ` · ${number}` : ''} · ${complet.replace(/ · $/, '')}`,
    };
  }),
);
</script>

<div bind:clientHeight={libre} class="min-h-0 w-full grow basis-0 overflow-hidden">
  {#if films.length}
    {#if !rail.reduit}
      <h2 class="mt-2 border-t border-border-subtle px-3 pt-3 text-xs font-medium text-fg-muted">Films récents</h2>
    {/if}
    <ul aria-label="Films récents" class="grid {rail.reduit ? 'justify-items-center border-t border-border-subtle' : 'grid-cols-1'}">
      {#each films as { p, loaded, tone, count, etat, detail } (p.key)}
        <RailFilm project={p} preview={loaded ? production.vignette : undefined} {tone} {count} {etat} {detail} reduit={rail.reduit} active={p.key === current} onopen={() => onopen(p.key)} />
      {/each}
    </ul>
  {/if}
</div>
