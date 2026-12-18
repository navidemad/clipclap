<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { etapeCounts, etapeOf, etapes, ongletOf } from '@/lib/filmSteps';

// Les cinq étapes du film (DESIGN.md, « Étapes du film »). `current` et `reached` comptent les onglets :
// un clic ouvre le dernier onglet atteint de l’étape.
let {
  current,
  reached = current,
  counts = {},
  onreview,
}: { current: number; reached?: number; counts?: Record<number, string>; onreview: (index: number) => void } = $props();

const now = $derived(etapeOf(current));
const totals = $derived(etapeCounts(counts));
const step = 'grid w-full gap-1 pt-1 text-left';
const label = 'flex items-center gap-1 px-1 whitespace-nowrap';
const line = 'block h-[3px] rounded-full';
</script>

<ol aria-label="Étapes du film" class="flex items-end gap-1 text-xs">
  {#each etapes as { name, from, to }, e (name)}
    <li aria-current={e === now ? 'step' : undefined} class="flex min-w-0 flex-auto">
      {#if e !== now && from <= reached}
        <button type="button" class="{step} rounded-t-control text-fg-muted hover:text-fg" onclick={() => onreview(ongletOf(e, reached))}>
          <span class={label}>
            {#if to < reached}<Check size={13} class="shrink-0 text-success" aria-hidden="true" />
            <span class="sr-only">Revoir l’étape terminée</span>{:else}<span class="sr-only">Aller à l’étape</span>{/if}
            <span class="tabular-nums">{e + 1}</span> {name}
            {#if totals[e]}<span class="tabular-nums text-fg-subtle">{totals[e]}</span>{/if}
          </span>
          <span class="{line} bg-accent" aria-hidden="true"></span>
        </button>
      {:else}
        <span class="{step} {e === now ? 'font-semibold text-fg' : 'cursor-default text-fg-subtle'}">
          <span class={label}><span class="tabular-nums">{e + 1}</span> {name}
            {#if totals[e]}<span class="font-normal tabular-nums text-fg-subtle">{totals[e]}</span>{/if}</span>
          <span class="{line} {e === now ? 'bg-drama' : 'bg-border-strong'}" aria-hidden="true"></span>
        </span>
      {/if}
    </li>
  {/each}
</ol>
