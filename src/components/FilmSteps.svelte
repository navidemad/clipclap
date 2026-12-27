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
// Le repère et la graisse sont les mêmes dans tous les états : changer d’étape ne décale pas ses voisines.
const step = 'flex min-h-8 items-center gap-1.5 rounded-control border px-2 font-semibold whitespace-nowrap';
const mark = 'grid size-5 shrink-0 place-items-center rounded-full tabular-nums';
</script>

{#snippet contenu(e: number, name: string, done: boolean)}
  {#if done}
    <span class="{mark} bg-raised text-success"><Check size={13} strokeWidth={3} aria-hidden="true" /><span class="sr-only">{e + 1}</span></span>
  {:else}
    <span class="{mark} {e === now ? 'bg-accent text-on-accent' : 'bg-raised'}">{e + 1}</span>
  {/if}
  {name}
  {#if totals[e]}<span class="font-normal tabular-nums {e === now ? 'text-fg-muted' : 'text-fg-subtle'}">{totals[e]}</span>{/if}
{/snippet}

<ol aria-label="Étapes du film" class="flex items-center text-xs">
  {#each etapes as { name, from, to }, e (name)}
    {const done = $derived(to < reached)}
    <li aria-current={e === now ? 'step' : undefined} class="flex items-center">
      {#if e}<span class="mx-1 h-0.5 w-3 rounded-full {from <= reached ? 'bg-accent' : 'bg-border-strong'}" aria-hidden="true"></span>{/if}
      {#if e !== now && from <= reached}
        <button type="button" class="{step} border-transparent text-fg-muted hover:bg-card-hover hover:text-fg" onclick={() => onreview(ongletOf(e, reached))}>
          <span class="sr-only">{done ? 'Revoir l’étape terminée' : 'Aller à l’étape'}</span>
          {@render contenu(e, name, done)}
        </button>
      {:else}
        <span class="{step} {e === now ? 'border-border-strong bg-card-hover text-fg' : 'cursor-default border-transparent text-fg-subtle'}">
          {#if done}<span class="sr-only">Étape terminée</span>{/if}
          {@render contenu(e, name, done)}
        </span>
      {/if}
    </li>
  {/each}
</ol>
