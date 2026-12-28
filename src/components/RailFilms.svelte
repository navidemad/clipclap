<script lang="ts">
import { ecranDe, etatAdaptation } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { lignes } from '@/lib/lignesProjets.svelte';
import { production } from '@/lib/production.svelte';
import { placesDuRail, rail } from '@/lib/rail.svelte';
import { projectStage, sectionsDuRail } from '@/lib/refs';
import RailFilm from './RailFilm.svelte';
import RailIntitule from './RailIntitule.svelte';

// Les films récents du rail (DESIGN.md, « Films récents ») : une production se suit depuis le Radar ou les Réglages.
// La page Projets garde la liste complète et les actions.
let { current, onopen }: { current: string; onopen: (key: string) => void } = $props();
let libre = $state(0);
const sections = $derived(
  sectionsDuRail(lignes.rows, current, (n) => placesDuRail(libre, rail.reduit, n)).map(({ label, rows }) => ({
    label,
    films: rows.map((r) => {
      const number = lignes.numbers.get(r.p.key);
      const complet = (r.status === r.avancement ? r.status : `${r.status} · ${r.avancement.split(' · ').slice(1).join(' · ')}`).replace(
        /^Package /,
        'Scénario ',
      );
      // Une adaptation nomme la même étape que son en-tête (`repere`).
      const etape = r.p.key.startsWith('draft:')
        ? etatAdaptation(complet, r.p.key === `draft:${draft.d.id}` ? ecranDe(draft.d, !!draft.live) : undefined)
        : undefined;
      return {
        ...r,
        tone: projectStage(r.status).tone,
        count: projectStage(r.avancement).count,
        etat: etape ?? complet.split(' · ')[0],
        detail: `${r.p.title}${number ? ` · ${number}` : ''} · ${etape ?? complet.replace(/ · $/, '')}`,
      };
    }),
  })),
);
</script>

<div bind:clientHeight={libre} class="min-h-0 w-full grow basis-0 overflow-hidden">
  {#each sections as { label, films } (label)}
    <RailIntitule {label} reduit={rail.reduit} />
    <ul aria-label={label} class="grid {rail.reduit ? 'justify-items-center' : 'grid-cols-1'}">
      {#each films as { p, loaded, tone, count, etat, detail } (p.key)}
        <RailFilm project={p} preview={loaded ? production.vignette : undefined} {tone} {count} {etat} {detail} reduit={rail.reduit} active={p.key === current} onopen={() => onopen(p.key)} />
      {/each}
    </ul>
  {/each}
</div>
