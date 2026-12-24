<script lang="ts">
import { lignes } from '@/lib/lignesProjets.svelte';
import { production } from '@/lib/production.svelte';
import { filmsDuRail, projectStage } from '@/lib/refs';
import RailFilm from './RailFilm.svelte';

// Les films récents du rail (DESIGN.md, « Rail ») : une production se suit depuis le Radar ou les Réglages.
// Le panneau Projets garde la liste complète et les actions.
let { current, onopen }: { current: string; onopen: (key: string) => void } = $props();
// Autant de films entiers que la hauteur libre en contient : les commandes du bas ne défilent jamais.
// Un `RailFilm` : 124 px et 8 px d’écart.
const HAUTEUR = 132;
const MAX = 5;
let libre = $state(0);
const films = $derived(
  filmsDuRail(
    lignes.rows,
    (r) => projectStage(r.status).tone,
    (r) => r.p.key === current,
    Math.min(MAX, Math.floor((libre - 1) / HAUTEUR)),
  ).map((r) => {
    const number = lignes.numbers.get(r.p.key);
    const etat = r.status === r.avancement ? r.status : `${r.status} · ${r.avancement.split(' · ').slice(1).join(' · ')}`;
    return {
      ...r,
      tone: projectStage(r.status).tone,
      count: projectStage(r.avancement).count,
      detail: `${r.p.title}${number ? ` · ${number}` : ''} · ${etat.replace(/^Package /, 'Scénario ').replace(/ · $/, '')}`,
    };
  }),
);
</script>

<div bind:clientHeight={libre} class="min-h-0 w-full grow basis-0 overflow-hidden">
  {#if films.length}
    <ul aria-label="Films récents" class="grid justify-items-center border-t border-border-subtle">
      {#each films as { p, loaded, tone, count, detail } (p.key)}
        <RailFilm project={p} preview={loaded ? production.vignette : undefined} {tone} {count} {detail} active={p.key === current} onopen={() => onopen(p.key)} />
      {/each}
    </ul>
  {/if}
</div>
