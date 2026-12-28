<script lang="ts">
import type { Turn } from '@/lib/draft.svelte';
import { passageModifie, repliquesModifiees } from '@/lib/repliquesModifiees';
import { sceneCount } from '@/lib/text';

let { tours }: { tours: Turn[] } = $props();
const ecarts = $derived(repliquesModifiees(tours));
</script>

{#snippet comparaison(texte: string, autre: string)}
  {const zone = $derived(passageModifie(texte, autre))}
  <div class="whitespace-pre-wrap">{zone.avant}{#if zone.changement}<mark class="bg-transparent text-warning underline">{zone.changement}</mark>{/if}{zone.apres}</div>
{/snippet}

{#if ecarts.length}
  <details open={ecarts.length <= 3} class="mb-4 rounded-card border border-border-strong bg-raised px-4 py-3">
    <summary class="cursor-pointer font-semibold text-link">Répliques modifiées · {sceneCount(ecarts.length)}</summary>
    <div class="mt-2 grid gap-2 text-sm">
      {#each ecarts as ecart (ecart.n)}
        <div class="grid grid-cols-[auto_1fr_1fr] items-start gap-4 border-t border-border-subtle pt-2">
          <strong>Scène {ecart.n}</strong>
          <div class="min-w-0 text-fg-muted">
            <div class="mb-1 text-xs">Avant</div>
            {@render comparaison(ecart.avant, ecart.apres)}
          </div>
          <div class="min-w-0">
            <div class="mb-1 text-xs font-semibold">Maintenant</div>
            {@render comparaison(ecart.apres, ecart.avant)}
          </div>
        </div>
      {/each}
    </div>
  </details>
  <div class="mb-2 text-sm text-fg-muted">Relis aussi la réponse complète avant de valider.</div>
{/if}
