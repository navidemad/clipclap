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
// Largeur réservée, « 12/12 » compris : ouvrir ou terminer une étape ne décale jamais ses voisines.
const step = 'flex h-8 w-39 items-center gap-1 rounded-control border px-2 font-semibold whitespace-nowrap';
const mark = 'grid size-5 shrink-0 place-items-center rounded-full tabular-nums';
</script>

{#snippet contenu(e: number, name: string, done: boolean)}
  <span class="{mark} {e === now ? 'bg-accent text-on-accent' : done ? 'bg-success-strong text-fg' : 'bg-raised'}">{e + 1}</span>
  <span class="ml-1">{name}</span>
  <!-- La coche prend la place du compteur. L’étape ouverte laisse le sien à ses onglets, juste dessous. -->
  {#if done}<Check size={14} strokeWidth={3} class="shrink-0 text-success" aria-hidden="true" />
  {:else if totals[e] && e !== now}<span class="font-normal tabular-nums text-fg-subtle">{totals[e]}</span>{/if}
{/snippet}

<ol aria-label="Étapes du film" class="-ml-2 flex items-center gap-1 text-xs">
  {#each etapes as { name, from, to }, e (name)}
    {const done = $derived(to < reached)}
    <li aria-current={e === now ? 'step' : undefined}>
      {#if e !== now && from <= reached}
        <button type="button" class="{step} border-transparent text-fg-muted hover:bg-card-hover hover:text-fg" onclick={() => onreview(ongletOf(e, reached))}>
          <span class="sr-only">{done ? 'Revoir l’étape terminée' : 'Aller à l’étape'}</span>
          {@render contenu(e, name, done)}
        </button>
      {:else}
        <span class="{step} {e === now ? 'border-border-strong bg-partie text-fg' : 'cursor-default border-transparent text-fg-subtle'}">
          {#if done}<span class="sr-only">Étape terminée</span>{/if}
          {@render contenu(e, name, done)}
        </span>
      {/if}
    </li>
  {/each}
</ol>
