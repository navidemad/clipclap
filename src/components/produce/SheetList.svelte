<script lang="ts">
import { type Job, production, projects } from '@/lib/production.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import { fieldInline, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Planches des personnages : en tête de Produire tant qu'il en manque, sous le film ensuite.
let {
  chars,
  reuse,
  late,
  onview,
}: {
  chars: Job[] /** Proposer de copier les planches d'un autre film */;
  reuse: boolean;
  late: boolean;
  onview: (src: string, video: boolean) => void;
} = $props();
let source = $state('');
const previous = $derived(projects.list.filter((item) => item.key.startsWith('pkg:') && item.key !== `pkg:${production.pkg?.id}`));
</script>

{#if chars.length}
  <section aria-labelledby="tChars" class="grid gap-3">
    <div class={sectionHead}>
      <h2 id="tChars" class="text-lg font-semibold">Personnages</h2>
      <p class="text-sm text-fg-muted">Chaque film garde ses propres planches.</p>
    </div>
    {#if reuse}
      <details>
        <summary class="w-fit cursor-pointer text-sm font-semibold text-link">Réutiliser les planches d’un autre film</summary>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <label class="text-sm">Copier les planches manquantes depuis
            <select class="{fieldInline} max-w-80" bind:value={source}>
              <option value="">Choisis un film</option>
              {#each previous as item (item.key)}
                <option value={item.key.slice(4)}>{item.title} · {item.origin}</option>
              {/each}
              <option value="legacy">Anciennes planches partagées</option>
            </select>
          </label>
          {#if source && !production.running}
            <Button size="sm" onclick={() => production.copySheets(source)}>Copier les planches de même nom</Button>
          {/if}
        </div>
      </details>
    {/if}
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {#each chars as j (j.id)}
        <article id="job-{j.id}" class="bg-card border border-border-subtle rounded-card p-4 flex gap-4 items-start">
          <Thumb job={j} {onview} />
          <div class="min-w-0 flex-1 flex flex-col gap-2.5 [overflow-wrap:anywhere]">
            <h3 class="font-semibold">{j.name}</h3>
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
