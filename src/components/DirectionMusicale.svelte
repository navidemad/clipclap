<script lang="ts">
import { ambiances, composer, partition } from '@/lib/partition';
import { production } from '@/lib/production.svelte';
import { field, hint } from './ui';
import Button from './ui/Button.svelte';

let { choisir }: { choisir: (file: File) => Promise<void> } = $props();
let ambiance = $state(0);
let scene = $state<number>();
const plan = $derived(partition(production.timeline, scene));
</script>

<details>
  <summary class="cursor-pointer font-semibold text-link">Composer une musique pour le film</summary>
  <div class="mt-2 grid gap-2">
    {#if plan}
      <div class="grid grid-cols-2 gap-2">
        <label class="grid gap-1">Ambiance
          <select class={field} bind:value={ambiance}>
            {#each ambiances as style,i (style.nom)}<option value={i}>{style.nom} · {style.bpm} BPM</option>{/each}
          </select>
        </label>
        <label class="grid min-w-0 gap-1">Moment fort
          <select class="{field} min-w-0" value={plan.cible} onchange={e=>scene=Number(e.currentTarget.value)}>
            {#each production.timeline as s (s.n)}<option value={s.n}>{s.n} · {s.title}</option>{/each}
          </select>
        </label>
      </div>
      <p class={hint}>{plan.sommet ? `Montée progressive, pause puis reprise à ${+plan.sommet.toFixed(2)} s.` : 'Départ marqué dès la première scène.'} La musique s’adoucit vers la fin. Si tu modifies les durées, compose à nouveau la piste.</p>
      <Button size="sm" class="justify-self-start" onclick={()=>plan && choisir(composer(plan,ambiances[ambiance]))}>Composer la piste · {+plan.duree.toFixed(2)} s</Button>
    {:else}
      <p class={hint}>Pour composer ici, utilise un film de cinq minutes maximum avec une durée pour chaque scène.</p>
    {/if}
  </div>
</details>
