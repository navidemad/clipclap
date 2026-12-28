<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { hint } from '../ui';
import Switch from '../ui/Switch.svelte';

// Ce que les épisodes publiés apprennent à celui-ci. Le créateur le lit avant l'IA, et peut l'écarter.
let { locked, writer, onchange }: { locked: boolean; writer: string; onchange: () => void } = $props();
const retours = $derived(draft.retours);
function regler(actif: boolean) {
  if (actif) delete draft.d.sansRetours;
  else draft.d.sansRetours = true;
  onchange();
}
</script>

<!-- Une fois la demande partie, un nouveau relevé montrerait des chiffres que l’IA n’a pas reçus. -->
{#if retours.length && !draft.d.turns.length}
  <div class="grid gap-bloc border-t border-border-subtle pt-bloc text-sm">
    <Switch label="Tenir compte de tes chiffres TikTok" description="{writer} reçoit les résultats et les pistes ci-dessous avec ton idée. Ton idée passe toujours avant." disabled={locked}
      checked={!draft.d.sansRetours} onchange={regler} />
    {#if !draft.d.sansRetours}
      {#each retours as r (r)}
        <div class="grid gap-1">
          <p class="font-semibold">Épisode {r.episode}</p>
          <ul class="grid list-disc gap-1 pl-5 tabular-nums">
            {#each r.mesures as mesure (mesure)}<li>{mesure}</li>{/each}
          </ul>
          {#if r.garder.length}<p><span class="font-semibold">À garder.</span> {r.garder.join(' ')}</p>{/if}
          {#if r.essayer.length}<p><span class="font-semibold">À essayer.</span> {r.essayer.join(' ')}</p>{/if}
        </div>
      {/each}
      <p class={hint}>Comparé à tes autres vidéos récentes. Ce sont des pistes, pas des causes prouvées.</p>
    {/if}
  </div>
{/if}
