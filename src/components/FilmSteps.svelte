<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { stages as labels, phaseDone, phaseOf, phases } from '@/lib/filmSteps';

let {
  current,
  reached = current,
  counts = {},
  onreview,
}: { current: number; reached?: number; counts?: Record<number, string>; onreview: (index: number) => void } = $props();

// Bandeau large : une seule phase dépliée, les autres résumées par leur nom et leur compte (DESIGN.md, section 4).
// Changer d’étape revient à la phase en cours.
let shown = $derived(phaseOf(current));
const step = 'grid w-full gap-1 pt-1 text-left';
const label = 'flex items-center gap-1 px-1 whitespace-nowrap';
const line = 'block h-[3px] rounded-full';
</script>

<ol aria-label="Étapes du film" class="flex items-end gap-1 text-xs">
  {#each labels as name, i (name)}
    {@const p = phaseOf(i)}
    {@const phase = phases[p]}
    {@const head = i === phase.from}
    {@const folded = p !== shown}
    {@const done = phaseDone(p, reached)}
    <li aria-current={i === current ? 'step' : undefined}
      class="flex min-w-0 flex-auto items-start gap-1 {head && i ? 'ml-3' : ''} {folded ? (head ? '@min-[1360px]:flex-none' : '@min-[1360px]:hidden') : ''}">
      {#if head}
        {#if folded}
          <button type="button" data-phase aria-expanded="false" class="{step} hidden rounded-t-control text-fg-muted hover:text-fg @min-[1360px]:grid" onclick={() => (shown = p)}>
            <span class={label}><span class="sr-only">Voir les étapes :</span>{phase.name}
              <!-- Repliée par un détour dans une autre phase, la phase en cours garde le nom de son étape. -->
              {#if p === phaseOf(current)}<span class="font-semibold text-fg">· {current + 1} {labels[current]}</span>{/if}
              <span class="tabular-nums text-fg-subtle">{done}/{phase.to - phase.from + 1}</span></span>
            <span class="{line} {done > phase.to - phase.from ? 'bg-accent' : p === phaseOf(current) ? 'bg-drama' : 'bg-border-strong'}" aria-hidden="true"></span>
          </button>
        {:else}
          <span class="hidden pt-1 pr-1 font-semibold text-fg-subtle @min-[1360px]:block">{phase.name}</span>
        {/if}
      {/if}
      <div class="min-w-0 flex-1 {folded ? '@min-[1360px]:hidden' : ''}">
        {#if i !== current && i <= reached}
          <button type="button" class="{step} rounded-t-control text-fg-muted hover:text-fg" onclick={() => onreview(i)}>
            <span class={label}>
              {#if i < reached}<Check size={13} class="shrink-0 text-success" aria-hidden="true" />
              <span class="sr-only">Revoir l’étape terminée</span>{:else}<span class="sr-only">Aller à l’étape</span>{/if}
              <span class="tabular-nums">{i+1}</span> {name}
              {#if counts[i]}<span class="tabular-nums text-fg-subtle">{counts[i]}</span>{/if}
            </span>
            <span class="{line} bg-accent" aria-hidden="true"></span>
          </button>
        {:else}
          <span class="{step} {i === current ? 'font-semibold text-fg' : 'cursor-default text-fg-subtle'}">
            <span class={label}><span class="tabular-nums">{i+1}</span> {name}
              {#if counts[i]}<span class="font-normal tabular-nums text-fg-subtle">{counts[i]}</span>{/if}</span>
            <span class="{line} {i === current ? 'bg-drama' : 'bg-border-strong'}" aria-hidden="true"></span>
          </span>
        {/if}
      </div>
    </li>
  {/each}
</ol>
