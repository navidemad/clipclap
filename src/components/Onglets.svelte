<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { etapeOf, etapes, ongletOuvert, stages } from '@/lib/filmSteps';
import { onglet, segmentGroup } from './ui';

// Onglets de l’étape en cours (DESIGN.md, « Onglets d’étape ») : les anciennes étapes, chacune avec son écran.
// Ils sont en tête du contenu pour rester présents sur les écrans de relecture, qui n’ont pas d’en-tête d’étape.
let {
  current,
  reached = current,
  counts = {},
  onreview,
}: { current: number; reached?: number; counts?: Record<number, string>; onreview: (index: number) => void } = $props();

const etape = $derived(etapes[etapeOf(current)]);
const onglets = $derived(stages.slice(etape.from, etape.to + 1).map((name, k) => ({ name, i: etape.from + k })));
// L’onglet ouvert garde sa coche : la retirer décalerait les suivants à chaque clic.
const fini = (name: string, i: number) => i < reached && name !== 'Miniature';
</script>

{#if onglets.length > 1}
  <nav aria-label="Onglets : {etape.name}" class="{segmentGroup} self-start justify-self-start">
    {#each onglets as { name, i } (name)}
      {#if i === current || !ongletOuvert(i, reached)}
        <span class="{onglet} {!ongletOuvert(i, reached) ? 'cursor-default text-fg-subtle' : ''}" aria-current={i === current ? 'step' : undefined}>
          {#if fini(name, i)}<Check size={13} class="shrink-0 text-success" aria-hidden="true" /><span class="sr-only">Onglet terminé</span>{/if}
          {name}{#if counts[i]}<span class="font-normal tabular-nums text-fg-subtle">{counts[i]}</span>{/if}
        </span>
      {:else}
        <button type="button" class={onglet} onclick={() => onreview(i)}>
          {#if fini(name, i)}<Check size={13} class="shrink-0 text-success" aria-hidden="true" /><span class="sr-only">Revoir l’onglet terminé</span>{/if}
          {name}{#if counts[i]}<span class="font-normal tabular-nums text-fg-subtle">{counts[i]}</span>{/if}
        </button>
      {/if}
    {/each}
  </nav>
{/if}
