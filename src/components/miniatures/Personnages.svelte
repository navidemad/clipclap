<script lang="ts">
import UserRound from '@lucide/svelte/icons/user-round';
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { PLANCHES_MAX } from '@/lib/thumbnail';
import { hint } from '../ui';

// Les personnages de l’affiche, choisis sur leur planche.
let { atelier, planches }: { atelier: AtelierFilm; planches: { out: string; name?: string; url?: string }[] } = $props();
</script>

<fieldset class="grid gap-2">
  <legend class="pb-2 text-xs font-semibold">Personnages à montrer</legend>
  <div class="grid grid-cols-4 gap-controle">
    {#each planches as p (p.out)}
      {const complet = $derived(atelier.refs.length >= PLANCHES_MAX && !atelier.refs.includes(p.out))}
      <label class="grid content-start gap-1 text-xs" title={complet ? `${PLANCHES_MAX} personnages au plus` : undefined}>
        <span class="relative block aspect-[3/4] overflow-hidden rounded-md bg-sunk {atelier.refs.includes(p.out) ? 'ring-2 ring-link' : 'opacity-60'}">
          {#if p.url}<img src={p.url} alt="" class="size-full object-cover object-top" />{:else}<span class="grid size-full place-items-center text-fg-muted"><UserRound size={24} aria-hidden="true" /></span>{/if}
          <input type="checkbox" class="absolute top-1 left-1 size-5 accent-link" aria-label={p.name} bind:group={atelier.refs} value={p.out} disabled={complet} />
        </span>
        <span class="truncate text-center">{p.name}</span>
      </label>
    {/each}
  </div>
  <p class={hint}>ClipClap joint jusqu’à {PLANCHES_MAX} planches à la demande.</p>
</fieldset>
