<script lang="ts">
import { type Job, production, projects } from '@/lib/production.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import { fieldInline, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Planches des personnages : en tête de Produire tant qu'il en manque, sous le film ensuite.
let {
  chars,
  images = false,
  reuse,
  late,
  onview,
}: {
  images?: boolean;
  chars: Job[] /** Proposer de copier les planches d'un autre film */;
  reuse: boolean;
  late: boolean;
  onview: (src: string, video: boolean) => void;
} = $props();
let source = $state('');
const missing = $derived(new Set(chars.filter((j) => !production.ready[j.out]).map((j) => j.out)));
const previous = $derived(
  projects.list.filter((item) => item.key !== `pkg:${production.pkg?.id}` && item.sheets?.some((key) => missing.has(key))),
);
const legacy = $derived(projects.sharedSheets.some((key) => missing.has(key)));
const available = $derived(source === 'legacy' ? legacy : previous.some((item) => item.key === 'pkg:' + source));
</script>

{#if chars.length}
  <section aria-labelledby="tChars" class="grid gap-3">
    <div class={sectionHead}>
      <h2 id="tChars" tabindex="-1" class="text-lg font-semibold">{images?'Images du film':'Personnages'}</h2>
      {#if !images}<p class="text-sm text-fg-muted">Chaque film garde ses propres planches.</p>{/if}
    </div>
    {#if reuse && missing.size && !previous.length && !legacy}
      <p class="text-sm text-fg-muted">Tu pourras réutiliser ces planches dans tes prochains films si les personnages gardent le même nom.</p>
    {:else if reuse && missing.size}
      <details>
        <summary class="w-fit cursor-pointer text-sm font-semibold text-link">Réutiliser les planches d’un autre film</summary>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <label class="text-sm">Copier les planches manquantes depuis
            <select class="{fieldInline} max-w-80" bind:value={source}>
              <option value="">Choisis un film</option>
              {#each previous as item (item.key)}
                <option value={item.key.slice(4)}>{item.title} · {item.origin}</option>
              {/each}
              {#if legacy}<option value="legacy">Anciennes planches partagées</option>{/if}
            </select>
          </label>
          {#if available && !production.running}
            <Button size="sm" onclick={() => production.copySheets(source)}>Copier les planches de même nom</Button>
          {/if}
        </div>
      </details>
    {/if}
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {#each chars as j (j.id)}
        <article id="job-{j.id}" class="bg-card border border-border-subtle rounded-card p-3 flex gap-3 items-start [&>button]:w-24 [&>button]:shrink-0">
          <Thumb job={j} {onview} />
          <div class="min-w-0 flex-1 flex flex-col gap-2.5 [overflow-wrap:anywhere]">
            <h3 class="font-semibold">{images ? j.label : j.name}</h3>
            {#if !production.ready[j.out] && j.description}
              <p class="line-clamp-2 text-xs text-fg-muted" title={j.description}>{j.description}</p>
            {/if}
            <JobActions awaitingResult={late} job={j} />
          </div>
        </article>
      {/each}
    </div>
  </section>
{/if}
